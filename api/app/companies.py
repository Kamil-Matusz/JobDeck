from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Response
from pydantic import BaseModel
from sqlalchemy.exc import IntegrityError
from sqlmodel import Session, func, select

from app.db import get_session
from app.models import Company, Offer
from app.schemas import CompanyCreate, CompanyRead, CompanyUpdate

router = APIRouter(prefix="/companies", tags=["companies"])

SessionDep = Annotated[Session, Depends(get_session)]


def _to_db(data: BaseModel, **kwargs) -> dict:
    values = data.model_dump(**kwargs)
    if values.get("careers_url") is not None:
        values["careers_url"] = str(values["careers_url"])
    return values


def _offers_count(session: Session, company_id: int) -> int:
    return session.exec(select(func.count()).where(Offer.company_id == company_id)).one()


def _read(session: Session, company: Company) -> CompanyRead:
    return CompanyRead(**company.model_dump(), offers_count=_offers_count(session, company.id))


def _get_or_404(session: Session, company_id: int) -> Company:
    company = session.get(Company, company_id)
    if company is None:
        raise HTTPException(404, "company_not_found")
    return company


def _commit_or_409(session: Session) -> None:
    try:
        session.commit()
    except IntegrityError:
        session.rollback()
        raise HTTPException(409, "company_exists") from None


@router.get("")
def list_companies(session: SessionDep) -> list[CompanyRead]:
    rows = session.exec(
        select(Company, func.count(Offer.id))
        .outerjoin(Offer)
        .group_by(Company.id)
        .order_by(func.lower(Company.name))
    ).all()
    return [CompanyRead(**c.model_dump(), offers_count=n) for c, n in rows]


@router.post("", status_code=201)
def create_company(data: CompanyCreate, session: SessionDep) -> CompanyRead:
    company = Company(**_to_db(data))
    session.add(company)
    _commit_or_409(session)
    session.refresh(company)
    return _read(session, company)


@router.patch("/{company_id}")
def update_company(company_id: int, data: CompanyUpdate, session: SessionDep) -> CompanyRead:
    company = _get_or_404(session, company_id)
    company.sqlmodel_update(_to_db(data, exclude_unset=True))
    session.add(company)
    _commit_or_409(session)
    session.refresh(company)
    return _read(session, company)


@router.delete("/{company_id}", status_code=204)
def delete_company(company_id: int, session: SessionDep) -> Response:
    company = _get_or_404(session, company_id)
    if _offers_count(session, company_id):
        raise HTTPException(409, "company_has_offers")
    session.delete(company)
    session.commit()
    return Response(status_code=204)
