from typing import Any, Protocol

from google.auth.exceptions import RefreshError
from google.oauth2.credentials import Credentials
from googleapiclient.discovery import build
from googleapiclient.errors import HttpError
from googleapiclient.http import MediaInMemoryUpload
from pydantic import BaseModel

DRIVE_SCOPE = "https://www.googleapis.com/auth/drive.file"
FOLDER_MIME = "application/vnd.google-apps.folder"
TOKEN_URI = "https://oauth2.googleapis.com/token"
SCOPE_ERROR_REASONS = {"insufficientPermissions", "ACCESS_TOKEN_SCOPE_INSUFFICIENT"}


class DriveFile(BaseModel):
    id: str
    name: str
    web_view_link: str


class DriveAuthError(Exception):
    pass


class DriveClient(Protocol):
    def ensure_folder_path(self, path: str) -> str: ...

    def upload_pdf(self, folder_id: str, name: str, data: bytes) -> DriveFile: ...

    def trash_file(self, file_id: str) -> None: ...

    def restore_file(self, file_id: str) -> None: ...


def sanitize_filename(name: str) -> str:
    name = name.replace("/", "-").replace("\\", "-").strip()
    if not name.lower().endswith(".pdf"):
        name += ".pdf"
    return name


def _is_auth_error(e: HttpError) -> bool:
    if e.resp.status == 401:
        return True
    if e.resp.status != 403 or not isinstance(e.error_details, list):
        return False
    return any(
        isinstance(d, dict) and d.get("reason") in SCOPE_ERROR_REASONS for d in e.error_details
    )


def _execute(request: Any) -> dict:
    try:
        return request.execute()
    except RefreshError as e:
        raise DriveAuthError from e
    except HttpError as e:
        if _is_auth_error(e):
            raise DriveAuthError from e
        raise


def _quote(value: str) -> str:
    return value.replace("\\", "\\\\").replace("'", "\\'")


class GoogleDriveClient(DriveClient):
    def __init__(self, service: Any):
        self._service = service

    @classmethod
    def from_refresh_token(
        cls, refresh_token: str, client_id: str, client_secret: str
    ) -> "GoogleDriveClient":
        credentials = Credentials(
            token=None,
            refresh_token=refresh_token,
            token_uri=TOKEN_URI,
            client_id=client_id,
            client_secret=client_secret,
            scopes=[DRIVE_SCOPE],
        )
        return cls(build("drive", "v3", credentials=credentials, cache_discovery=False))

    def ensure_folder_path(self, path: str) -> str:
        parent_id = "root"
        for name in path.strip("/").split("/"):
            parent_id = self._find_folder(name, parent_id) or self._create_folder(name, parent_id)
        return parent_id

    def upload_pdf(self, folder_id: str, name: str, data: bytes) -> DriveFile:
        result = _execute(
            self._service.files().create(
                body={"name": name, "parents": [folder_id]},
                media_body=MediaInMemoryUpload(data, mimetype="application/pdf"),
                fields="id,name,webViewLink",
            )
        )
        return DriveFile(id=result["id"], name=result["name"], web_view_link=result["webViewLink"])

    def trash_file(self, file_id: str) -> None:
        request = self._service.files().update(fileId=file_id, body={"trashed": True})
        try:
            _execute(request)
        except HttpError as e:
            if e.resp.status != 404:
                raise

    def restore_file(self, file_id: str) -> None:
        _execute(self._service.files().update(fileId=file_id, body={"trashed": False}))

    def _find_folder(self, name: str, parent_id: str) -> str | None:
        query = (
            f"name = '{_quote(name)}' and '{parent_id}' in parents "
            f"and mimeType = '{FOLDER_MIME}' and trashed = false"
        )
        result = _execute(self._service.files().list(q=query, fields="files(id)", pageSize=1))
        files = result.get("files", [])
        return files[0]["id"] if files else None

    def _create_folder(self, name: str, parent_id: str) -> str:
        body = {"name": name, "mimeType": FOLDER_MIME, "parents": [parent_id]}
        return _execute(self._service.files().create(body=body, fields="id"))["id"]
