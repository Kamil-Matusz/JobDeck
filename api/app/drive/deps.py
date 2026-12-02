from cryptography.fernet import InvalidToken

from app.auth.crypto import decrypt
from app.db import SessionDep
from app.drive.client import DriveAuthError, DriveClient, GoogleDriveClient
from app.models import GoogleCredential
from app.settings import get_settings


def get_drive_client(session: SessionDep) -> DriveClient:
    credential = session.get(GoogleCredential, 1)
    if credential is None:
        raise DriveAuthError
    try:
        refresh_token = decrypt(credential.refresh_token)
    except InvalidToken as e:
        raise DriveAuthError from e
    settings = get_settings()
    return GoogleDriveClient.from_refresh_token(
        refresh_token, settings.google_client_id, settings.google_client_secret
    )
