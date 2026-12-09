from fastapi import APIRouter, HTTPException, Request, Response
from fastapi.responses import JSONResponse
from sqlmodel import Session, col, or_, select

from app.db import SessionDep
from app.documents import DriveDep, document_read, undo_on_failure
from app.models import (
    FINISHED_STATUSES,
    Company,
    Document,
    Offer,
    OfferStatus,
    StatusChange,
    utcnow,
)
from app.schemas import (
    ArchiveResult,
    CvUpdate,
    OfferCreate,
    OfferDetail,
    OfferExists,
    OfferRead,
    OfferUpdate,
    StatusChangeRead,
    StatusUpdate,
)

router = APIRouter(prefix="/offers", tags=["offers"])

OFFER_EXISTS = {409: {"model": OfferExists}}


class OfferExistsError(Exception):
    def __init__(self, offer_id: int):
        self.offer_id = offer_id


def offer_exists_handler(request: Request, exc: OfferExistsError) -> JSONResponse:
    return JSONResponse(
        status_code=409, content=OfferExists(existing_offer_id=exc.offer_id).model_dump()
    )


def _get_or_404(session: Session, offer_id: int) -> Offer:
    offer = session.get(Offer, offer_id)
    if offer is None:
        raise HTTPException(404, "offer_not_found")
    return offer


def _ensure_company(session: Session, company_id: int) -> None:
    if session.get(Company, company_id) is None:
        raise HTTPException(404, "company_not_found")


def _ensure_url_free(session: Session, url: str, offer_id: int | None = None) -> None:
    existing = session.exec(select(Offer.id).where(Offer.url == url, Offer.id != offer_id)).first()
    if existing is not None:
        raise OfferExistsError(existing)


def _read(session: Session, offer: Offer) -> OfferRead:
    company = session.get(Company, offer.company_id)
    return OfferRead(**offer.model_dump(), company_name=company.name)


def _detail(session: Session, offer: Offer) -> OfferDetail:
    history = session.exec(
        select(StatusChange)
        .where(StatusChange.offer_id == offer.id)
        .order_by(StatusChange.changed_at, StatusChange.id)
    ).all()
    document = session.get(Document, offer.cv_document_id) if offer.cv_document_id else None
    return OfferDetail(
        **_read(session, offer).model_dump(),
        history=[StatusChangeRead(**h.model_dump()) for h in history],
        cv=document_read(session, document) if document else None,
    )


def _save(session: Session, offer: Offer) -> OfferRead:
    session.add(offer)
    session.commit()
    session.refresh(offer)
    return _read(session, offer)


@router.get("")
def list_offers(
    session: SessionDep,
    status: OfferStatus | None = None,
    company_id: int | None = None,
    q: str | None = None,
    include_archived: bool = False,
) -> list[OfferRead]:
    query = select(Offer, Company.name).join(Company)
    if not include_archived:
        query = query.where(col(Offer.archived_at).is_(None))
    if status is not None:
        query = query.where(Offer.status == status)
    if company_id is not None:
        query = query.where(Offer.company_id == company_id)
    if q:
        query = query.where(
            or_(
                col(Offer.title).icontains(q, autoescape=True),
                col(Company.name).icontains(q, autoescape=True),
            )
        )
    rows = session.exec(query.order_by(col(Offer.updated_at).desc(), col(Offer.id).desc()))
    return [OfferRead(**o.model_dump(), company_name=name) for o, name in rows]


@router.post("", status_code=201, responses=OFFER_EXISTS)
def create_offer(data: OfferCreate, session: SessionDep) -> OfferRead:
    _ensure_company(session, data.company_id)
    _ensure_url_free(session, data.url)
    offer = Offer(**data.model_dump())
    session.add(offer)
    session.flush()
    session.add(StatusChange(offer_id=offer.id, to_status=offer.status))
    return _save(session, offer)


@router.post("/archive-finished")
def archive_finished(session: SessionDep) -> ArchiveResult:
    offers = session.exec(
        select(Offer).where(
            col(Offer.status).in_(FINISHED_STATUSES), col(Offer.archived_at).is_(None)
        )
    ).all()
    now = utcnow()
    for offer in offers:
        offer.archived_at = now
        session.add(offer)
    session.commit()
    return ArchiveResult(archived=len(offers))


@router.get("/{offer_id}")
def get_offer(offer_id: int, session: SessionDep) -> OfferDetail:
    return _detail(session, _get_or_404(session, offer_id))


@router.patch("/{offer_id}", responses=OFFER_EXISTS)
def update_offer(offer_id: int, data: OfferUpdate, session: SessionDep) -> OfferRead:
    offer = _get_or_404(session, offer_id)
    values = data.model_dump(exclude_unset=True)
    if "company_id" in values:
        _ensure_company(session, values["company_id"])
    if "url" in values:
        _ensure_url_free(session, values["url"], offer_id)
    offer.sqlmodel_update(values)
    return _save(session, offer)


@router.patch("/{offer_id}/status")
def change_status(offer_id: int, data: StatusUpdate, session: SessionDep) -> OfferRead:
    offer = _get_or_404(session, offer_id)
    if offer.status == data.status:
        return _read(session, offer)
    session.add(StatusChange(offer_id=offer.id, from_status=offer.status, to_status=data.status))
    if data.status == OfferStatus.applied and offer.applied_at is None:
        offer.applied_at = utcnow()
    if data.status not in FINISHED_STATUSES:
        offer.archived_at = None
    offer.status = data.status
    return _save(session, offer)


def _get_finished_or_409(session: Session, offer_id: int) -> Offer:
    offer = _get_or_404(session, offer_id)
    if offer.status not in FINISHED_STATUSES:
        raise HTTPException(409, "offer_not_finished")
    return offer


def _archive(session: Session, offer: Offer) -> OfferRead:
    if offer.archived_at is None:
        offer.archived_at = utcnow()
    return _save(session, offer)


@router.post("/{offer_id}/archive")
def archive_offer(offer_id: int, session: SessionDep) -> OfferRead:
    return _archive(session, _get_finished_or_409(session, offer_id))


@router.post("/{offer_id}/archive-and-trash-cv")
def archive_offer_and_trash_cv(offer_id: int, session: SessionDep, drive: DriveDep) -> OfferRead:
    offer = _get_finished_or_409(session, offer_id)
    document = session.get(Document, offer.cv_document_id) if offer.cv_document_id else None
    if document is None:
        return _archive(session, offer)
    if document_read(session, document).offers_count > 1:
        raise HTTPException(409, "document_in_use")
    file_id = document.drive_file_id
    drive.trash_file(file_id)
    with undo_on_failure(lambda: drive.restore_file(file_id)):
        offer.cv_document_id = None
        session.add(offer)
        session.flush()
        session.delete(document)
        return _archive(session, offer)


@router.post("/{offer_id}/unarchive")
def unarchive_offer(offer_id: int, session: SessionDep) -> OfferRead:
    offer = _get_or_404(session, offer_id)
    offer.archived_at = None
    return _save(session, offer)


@router.put("/{offer_id}/cv")
def set_offer_cv(offer_id: int, data: CvUpdate, session: SessionDep) -> OfferDetail:
    offer = _get_or_404(session, offer_id)
    if data.document_id is not None and session.get(Document, data.document_id) is None:
        raise HTTPException(404, "document_not_found")
    offer.cv_document_id = data.document_id
    session.add(offer)
    session.commit()
    session.refresh(offer)
    return _detail(session, offer)


@router.delete("/{offer_id}", status_code=204)
def delete_offer(offer_id: int, session: SessionDep) -> Response:
    session.delete(_get_or_404(session, offer_id))
    session.commit()
    return Response(status_code=204)
