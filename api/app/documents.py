from collections.abc import Callable, Iterator
from contextlib import contextmanager
from typing import Annotated

from fastapi import APIRouter, Depends, Form, HTTPException, Request, Response, UploadFile
from fastapi.responses import JSONResponse
from sqlmodel import Session, col, func, select

from app.db import SessionDep
from app.drive.client import DriveAuthError, DriveClient, sanitize_filename
from app.drive.deps import get_drive_client
from app.models import Document, Offer
from app.schemas import DocumentRead

router = APIRouter(prefix="/documents", tags=["documents"])

CV_FOLDER = "JobDeck/CV"
MAX_CV_BYTES = 4 * 1024 * 1024

DriveDep = Annotated[DriveClient, Depends(get_drive_client)]


def drive_auth_handler(request: Request, exc: DriveAuthError) -> JSONResponse:
    return JSONResponse(status_code=401, content={"detail": "google_reauth_required"})


def document_read(session: Session, document: Document) -> DocumentRead:
    count = session.exec(select(func.count()).where(Offer.cv_document_id == document.id)).one()
    return DocumentRead(**document.model_dump(), offers_count=count)


@contextmanager
def undo_on_failure(undo: Callable[[], None]) -> Iterator[None]:
    try:
        yield
    except Exception:
        undo()
        raise


def _read_pdf(file: UploadFile) -> bytes:
    data = file.file.read(MAX_CV_BYTES + 1)
    if file.content_type != "application/pdf" or not data.startswith(b"%PDF"):
        raise HTTPException(415, "pdf_required")
    if len(data) > MAX_CV_BYTES:
        raise HTTPException(413, "file_too_large")
    return data


@router.get("")
def list_documents(session: SessionDep) -> list[DocumentRead]:
    rows = session.exec(
        select(Document, func.count(Offer.id))
        .outerjoin(Offer)
        .group_by(Document.id)
        .order_by(col(Document.created_at).desc(), col(Document.id).desc())
    ).all()
    return [DocumentRead(**d.model_dump(), offers_count=n) for d, n in rows]


@router.post("", status_code=201)
def upload_document(
    file: UploadFile,
    session: SessionDep,
    drive: DriveDep,
    name: Annotated[str | None, Form()] = None,
) -> DocumentRead:
    data = _read_pdf(file)
    filename = sanitize_filename((name or "").strip() or file.filename or "CV")
    folder_id = drive.ensure_folder_path(CV_FOLDER)
    uploaded = drive.upload_pdf(folder_id, filename, data)
    document = Document(
        name=uploaded.name, drive_file_id=uploaded.id, web_view_link=uploaded.web_view_link
    )
    with undo_on_failure(lambda: drive.trash_file(uploaded.id)):
        session.add(document)
        session.commit()
    session.refresh(document)
    return document_read(session, document)


@router.delete("/{document_id}", status_code=204)
def delete_document(document_id: int, session: SessionDep, drive: DriveDep) -> Response:
    document = session.get(Document, document_id)
    if document is None:
        raise HTTPException(404, "document_not_found")
    if document_read(session, document).offers_count:
        raise HTTPException(409, "document_in_use")
    file_id = document.drive_file_id
    drive.trash_file(file_id)
    with undo_on_failure(lambda: drive.restore_file(file_id)):
        session.delete(document)
        session.commit()
    return Response(status_code=204)
