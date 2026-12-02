from datetime import datetime
from typing import Annotated

from pydantic import BaseModel, HttpUrl, StringConstraints

Name = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)]


class CompanyCreate(BaseModel):
    name: Name
    careers_url: HttpUrl | None = None
    notes: str = ""


class CompanyUpdate(BaseModel):
    name: Name = None
    careers_url: HttpUrl | None = None
    notes: str = None


class CompanyRead(BaseModel):
    id: int
    name: str
    careers_url: str | None
    notes: str
    created_at: datetime
    offers_count: int
