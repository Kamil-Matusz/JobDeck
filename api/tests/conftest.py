from collections.abc import Iterator
from dataclasses import dataclass, field

import pytest
from cryptography.fernet import Fernet
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import Engine, text
from sqlmodel import Session, SQLModel, create_engine
from testcontainers.community.postgres import PostgresContainer

import app.models  # noqa: F401
from app.auth.deps import require_user
from app.db import get_session
from app.drive.client import DriveFile
from app.drive.deps import get_drive_client
from app.main import create_app
from app.settings import Settings, get_settings

ALLOWED_EMAIL = "ja@example.com"


@pytest.fixture(autouse=True)
def settings(monkeypatch: pytest.MonkeyPatch) -> Iterator[Settings]:
    monkeypatch.setenv("ALLOWED_EMAIL", ALLOWED_EMAIL)
    monkeypatch.setenv("FERNET_KEY", Fernet.generate_key().decode())
    monkeypatch.setenv("COOKIE_SECURE", "false")
    monkeypatch.setenv("PUBLIC_BASE_URL", "http://localhost:5173")
    get_settings.cache_clear()
    yield get_settings()
    get_settings.cache_clear()


@pytest.fixture(scope="session")
def engine() -> Iterator[Engine]:
    with PostgresContainer("postgres:16", driver="psycopg") as pg:
        engine = create_engine(pg.get_connection_url())
        SQLModel.metadata.create_all(engine)
        yield engine
        engine.dispose()


@pytest.fixture
def session(engine: Engine) -> Iterator[Session]:
    tables = ", ".join(t.name for t in SQLModel.metadata.sorted_tables)
    if tables:
        with engine.begin() as conn:
            conn.execute(text(f"TRUNCATE {tables} RESTART IDENTITY CASCADE"))
    with Session(engine) as session:
        yield session


@pytest.fixture
def api_app(session: Session) -> FastAPI:
    app = create_app()
    app.dependency_overrides[get_session] = lambda: session
    return app


@pytest.fixture
def client(api_app: FastAPI) -> Iterator[TestClient]:
    with TestClient(api_app) as c:
        yield c


@pytest.fixture
def auth_client(api_app: FastAPI) -> Iterator[TestClient]:
    api_app.dependency_overrides[require_user] = lambda: ALLOWED_EMAIL
    with TestClient(api_app) as c:
        yield c


@dataclass
class Upload:
    folder_path: str
    name: str
    data: bytes


@dataclass
class FakeDriveClient:
    uploads: list[Upload] = field(default_factory=list)
    trashed: list[str] = field(default_factory=list)
    restored: list[str] = field(default_factory=list)
    error: Exception | None = None

    def ensure_folder_path(self, path: str) -> str:
        if self.error:
            raise self.error
        return path

    def upload_pdf(self, folder_id: str, name: str, data: bytes) -> DriveFile:
        if self.error:
            raise self.error
        self.uploads.append(Upload(folder_path=folder_id, name=name, data=data))
        n = len(self.uploads)
        return DriveFile(id=f"file-{n}", name=name, web_view_link=f"https://drive/{n}")

    def trash_file(self, file_id: str) -> None:
        if self.error:
            raise self.error
        self.trashed.append(file_id)

    def restore_file(self, file_id: str) -> None:
        if self.error:
            raise self.error
        self.restored.append(file_id)


@pytest.fixture
def fake_drive(api_app: FastAPI) -> FakeDriveClient:
    drive = FakeDriveClient()
    api_app.dependency_overrides[get_drive_client] = lambda: drive
    return drive
