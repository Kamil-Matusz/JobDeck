from datetime import UTC, datetime
from enum import StrEnum
from typing import Any

from sqlalchemy import DateTime
from sqlmodel import Field, SQLModel


def utcnow() -> datetime:
    return datetime.now(UTC)


def created_at_field() -> Any:
    return Field(default_factory=utcnow, sa_type=DateTime(timezone=True))


class OfferStatus(StrEnum):
    saved = "saved"
    applied = "applied"
    hr_interview = "hr_interview"
    tech_interview = "tech_interview"
    offer = "offer"
    rejected = "rejected"
    withdrawn = "withdrawn"


STATUS_ORDER: list[OfferStatus] = list(OfferStatus)
FINISHED_STATUSES: frozenset[OfferStatus] = frozenset({OfferStatus.rejected, OfferStatus.withdrawn})


class WorkMode(StrEnum):
    remote = "remote"
    hybrid = "hybrid"
    onsite = "onsite"


class Company(SQLModel, table=True):
    id: int | None = Field(default=None, primary_key=True)
    name: str = Field(unique=True)
    careers_url: str | None = None
    notes: str = ""
    last_checked_at: datetime | None = Field(default=None, sa_type=DateTime(timezone=True))
    created_at: datetime = created_at_field()


class Document(SQLModel, table=True):
    id: int | None = Field(default=None, primary_key=True)
    name: str
    drive_file_id: str
    web_view_link: str
    created_at: datetime = created_at_field()


class Offer(SQLModel, table=True):
    id: int | None = Field(default=None, primary_key=True)
    company_id: int = Field(foreign_key="company.id", index=True)
    title: str
    url: str = Field(unique=True)
    salary_text: str | None = None
    work_mode: WorkMode | None = None
    source: str | None = None
    status: OfferStatus = Field(default=OfferStatus.saved, index=True)
    applied_at: datetime | None = Field(default=None, sa_type=DateTime(timezone=True))
    notes: str = ""
    archived_at: datetime | None = Field(default=None, sa_type=DateTime(timezone=True))
    cv_document_id: int | None = Field(
        default=None, foreign_key="document.id", ondelete="SET NULL", index=True
    )
    created_at: datetime = created_at_field()
    updated_at: datetime = Field(
        default_factory=utcnow,
        sa_type=DateTime(timezone=True),
        sa_column_kwargs={"onupdate": utcnow},
    )


class StatusChange(SQLModel, table=True):
    __tablename__ = "status_change"

    id: int | None = Field(default=None, primary_key=True)
    offer_id: int = Field(foreign_key="offer.id", ondelete="CASCADE", index=True)
    from_status: OfferStatus | None = None
    to_status: OfferStatus
    changed_at: datetime = created_at_field()


class GoogleCredential(SQLModel, table=True):
    __tablename__ = "google_credential"

    id: int = Field(default=1, primary_key=True)
    email: str
    refresh_token: str
    updated_at: datetime = Field(
        default_factory=utcnow,
        sa_type=DateTime(timezone=True),
        sa_column_kwargs={"onupdate": utcnow},
    )
