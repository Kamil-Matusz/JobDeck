from datetime import datetime
from typing import Annotated, Literal

from pydantic import AfterValidator, BaseModel, HttpUrl, PlainSerializer, StringConstraints

from app.models import OfferStatus, WorkMode

RequiredStr = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)]
HttpUrlStr = Annotated[HttpUrl, AfterValidator(str), PlainSerializer(str)]


class CompanyCreate(BaseModel):
    name: RequiredStr
    careers_url: HttpUrlStr | None = None
    notes: str = ""


class CompanyUpdate(BaseModel):
    name: RequiredStr = None
    careers_url: HttpUrlStr | None = None
    notes: str = None


class CompanyRead(BaseModel):
    id: int
    name: str
    careers_url: str | None
    notes: str
    last_checked_at: datetime | None
    created_at: datetime
    offers_count: int


class OfferCreate(BaseModel):
    company_id: int
    title: RequiredStr
    url: HttpUrlStr
    salary_text: str | None = None
    work_mode: WorkMode | None = None
    source: str | None = None
    notes: str = ""


class OfferUpdate(BaseModel):
    company_id: int = None
    title: RequiredStr = None
    url: HttpUrlStr = None
    salary_text: str | None = None
    work_mode: WorkMode | None = None
    source: str | None = None
    notes: str = None


class OfferRead(BaseModel):
    id: int
    company_id: int
    company_name: str
    title: str
    url: str
    salary_text: str | None
    work_mode: WorkMode | None
    source: str | None
    status: OfferStatus
    applied_at: datetime | None
    notes: str
    archived_at: datetime | None
    cv_document_id: int | None
    created_at: datetime
    updated_at: datetime


class StatusUpdate(BaseModel):
    status: OfferStatus


class StatusChangeRead(BaseModel):
    from_status: OfferStatus | None
    to_status: OfferStatus
    changed_at: datetime


class DocumentRead(BaseModel):
    id: int
    name: str
    web_view_link: str
    created_at: datetime
    offers_count: int


class CvUpdate(BaseModel):
    document_id: int | None


class OfferDetail(OfferRead):
    history: list[StatusChangeRead]
    cv: DocumentRead | None


class OfferExists(BaseModel):
    detail: Literal["offer_exists"] = "offer_exists"
    existing_offer_id: int


class ArchiveResult(BaseModel):
    archived: int
