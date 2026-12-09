from unittest.mock import MagicMock

import httplib2
import pytest
from cryptography.fernet import Fernet
from google.auth.exceptions import RefreshError
from googleapiclient.errors import HttpError
from sqlmodel import Session

from app.drive.client import (
    DriveAuthError,
    DriveFile,
    GoogleDriveClient,
    sanitize_filename,
)
from app.drive.deps import get_drive_client
from app.models import GoogleCredential


def test_sanitize_filename_keeps_polish_and_replaces_slash():
    assert sanitize_filename("CV Łódź/Backend") == "CV Łódź-Backend.pdf"
    assert sanitize_filename("cv.pdf") == "cv.pdf"
    assert sanitize_filename("  a\\b.PDF ") == "a-b.PDF"


def test_ensure_folder_path_reuses_existing():
    service = MagicMock()
    files = service.files.return_value
    files.list.return_value.execute.side_effect = [
        {"files": [{"id": "A"}]},
        {"files": [{"id": "B"}]},
    ]

    assert GoogleDriveClient(service).ensure_folder_path("JobDeck/CV") == "B"
    files.create.assert_not_called()
    second_query = files.list.call_args_list[1].kwargs["q"]
    assert "name = 'CV'" in second_query
    assert "'A' in parents" in second_query


def test_ensure_folder_path_creates_missing():
    service = MagicMock()
    files = service.files.return_value
    files.list.return_value.execute.return_value = {"files": []}
    files.create.return_value.execute.side_effect = [{"id": "A"}, {"id": "B"}]

    assert GoogleDriveClient(service).ensure_folder_path("JobDeck/CV") == "B"
    assert files.create.call_count == 2
    second_body = files.create.call_args_list[1].kwargs["body"]
    assert second_body["name"] == "CV"
    assert second_body["parents"] == ["A"]
    assert second_body["mimeType"] == "application/vnd.google-apps.folder"


def test_upload_pdf_returns_drive_file():
    service = MagicMock()
    files = service.files.return_value
    files.create.return_value.execute.return_value = {
        "id": "F",
        "name": "cv.pdf",
        "webViewLink": "https://drive/x",
    }

    result = GoogleDriveClient(service).upload_pdf("B", "cv.pdf", b"%PDF-1.4")

    assert result == DriveFile(id="F", name="cv.pdf", web_view_link="https://drive/x")
    kwargs = files.create.call_args.kwargs
    assert kwargs["fields"] == "id,name,webViewLink"
    assert kwargs["body"] == {"name": "cv.pdf", "parents": ["B"]}
    assert kwargs["media_body"].mimetype() == "application/pdf"


SCOPE_ERROR_DETAILS = (
    b'{"error": {"code": 403, "message": "Request had insufficient authentication scopes.",'
    b' "details": [{"@type": "type.googleapis.com/google.rpc.ErrorInfo",'
    b' "reason": "ACCESS_TOKEN_SCOPE_INSUFFICIENT"}]}}'
)
SCOPE_ERROR_ERRORS = (
    b'{"error": {"code": 403, "message": "Insufficient Permission",'
    b' "errors": [{"reason": "insufficientPermissions"}]}}'
)
RATE_LIMIT_ERROR = (
    b'{"error": {"code": 403, "message": "Rate limit",'
    b' "errors": [{"reason": "userRateLimitExceeded"}]}}'
)


@pytest.mark.parametrize(
    "error",
    [
        RefreshError("invalid_grant"),
        HttpError(httplib2.Response({"status": 401}), b""),
        HttpError(httplib2.Response({"status": 403}), SCOPE_ERROR_DETAILS),
        HttpError(httplib2.Response({"status": 403}), SCOPE_ERROR_ERRORS),
    ],
)
def test_refresh_error_becomes_drive_auth_error(error):
    service = MagicMock()
    service.files.return_value.list.return_value.execute.side_effect = error

    with pytest.raises(DriveAuthError):
        GoogleDriveClient(service).ensure_folder_path("JobDeck/CV")


@pytest.mark.parametrize(
    "error",
    [
        HttpError(httplib2.Response({"status": 500}), b""),
        HttpError(httplib2.Response({"status": 403}), RATE_LIMIT_ERROR),
    ],
)
def test_other_http_error_is_not_auth_error(error):
    service = MagicMock()
    service.files.return_value.list.return_value.execute.side_effect = error

    with pytest.raises(HttpError):
        GoogleDriveClient(service).ensure_folder_path("JobDeck/CV")


def test_get_drive_client_without_credential_raises(session: Session):
    with pytest.raises(DriveAuthError):
        get_drive_client(session)


def test_get_drive_client_with_undecryptable_token_raises(session: Session):
    foreign = Fernet(Fernet.generate_key()).encrypt(b"rt-123").decode()
    session.add(GoogleCredential(email="ja@example.com", refresh_token=foreign))
    session.commit()

    with pytest.raises(DriveAuthError):
        get_drive_client(session)


def test_trash_file_moves_file_to_trash():
    service = MagicMock()
    files = service.files.return_value

    GoogleDriveClient(service).trash_file("F")

    files.update.assert_called_once_with(fileId="F", body={"trashed": True})
    files.update.return_value.execute.assert_called_once()


def test_trash_file_ignores_already_deleted_file():
    service = MagicMock()
    error = HttpError(httplib2.Response({"status": 404}), b"")
    service.files.return_value.update.return_value.execute.side_effect = error

    GoogleDriveClient(service).trash_file("F")


def test_trash_file_auth_error():
    service = MagicMock()
    error = HttpError(httplib2.Response({"status": 401}), b"")
    service.files.return_value.update.return_value.execute.side_effect = error

    with pytest.raises(DriveAuthError):
        GoogleDriveClient(service).trash_file("F")


def test_restore_file_takes_file_out_of_trash():
    service = MagicMock()
    files = service.files.return_value

    GoogleDriveClient(service).restore_file("F")

    files.update.assert_called_once_with(fileId="F", body={"trashed": False})
    files.update.return_value.execute.assert_called_once()
