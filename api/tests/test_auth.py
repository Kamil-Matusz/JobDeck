from unittest.mock import AsyncMock
from urllib.parse import parse_qs, urlparse

import pytest
from authlib.integrations.starlette_client import OAuthError
from sqlmodel import select

from app.auth.crypto import decrypt
from app.auth.router import oauth
from app.models import GoogleCredential
from tests.conftest import ALLOWED_EMAIL

FULL_SCOPE = "openid email https://www.googleapis.com/auth/drive.file"


def google_callback(
    client, monkeypatch, email, refresh_token="rt-123", verified=True, scope=FULL_SCOPE
):
    token = {"userinfo": {"email": email, "email_verified": verified}, "scope": scope}
    if refresh_token:
        token["refresh_token"] = refresh_token
    monkeypatch.setattr(oauth.google, "authorize_access_token", AsyncMock(return_value=token))
    return client.get("/api/auth/callback", follow_redirects=False)


def credentials(session):
    return session.exec(select(GoogleCredential)).all()


def test_health_is_public(client):
    assert client.get("/api/health").status_code == 200


@pytest.mark.parametrize("path", ["/api/offers", "/api/companies", "/api/auth/me"])
def test_protected_routes_401_without_session(client, path):
    r = client.get(path)
    assert r.status_code == 401
    assert r.json()["detail"] == "not_authenticated"


def test_login_redirects_to_google_with_drive_file_scope(client, monkeypatch):
    metadata = {"authorization_endpoint": "https://accounts.google.com/o/oauth2/v2/auth"}
    monkeypatch.setattr(oauth.google, "load_server_metadata", AsyncMock(return_value=metadata))
    r = client.get("/api/auth/login", follow_redirects=False)
    assert r.status_code == 302
    url = urlparse(r.headers["location"])
    assert url.netloc == "accounts.google.com"
    query = {k: v[0] for k, v in parse_qs(url.query).items()}
    assert query["scope"] == "openid email profile https://www.googleapis.com/auth/drive.file"
    assert query["access_type"] == "offline"
    assert query["prompt"] == "consent"
    assert query["redirect_uri"] == "http://localhost:5173/api/auth/callback"


def test_callback_rejects_other_email(client, session, monkeypatch):
    r = google_callback(client, monkeypatch, "obcy@gmail.com")
    assert r.status_code == 403
    assert r.json()["detail"] == "email_not_allowed"
    assert credentials(session) == []
    assert client.get("/api/auth/me").status_code == 401


def test_callback_rejects_unverified_email(client, session, monkeypatch):
    r = google_callback(client, monkeypatch, ALLOWED_EMAIL, verified=False)
    assert r.status_code == 403
    assert credentials(session) == []


def test_callback_accepts_allowed_email_and_stores_encrypted_token(client, session, monkeypatch):
    r = google_callback(client, monkeypatch, ALLOWED_EMAIL)
    assert r.status_code == 302
    assert r.headers["location"] == "/"
    assert client.get("/api/auth/me").json() == {"email": ALLOWED_EMAIL}
    assert client.get("/api/offers").status_code == 200
    [cred] = credentials(session)
    assert cred.id == 1
    assert cred.email == ALLOWED_EMAIL
    assert cred.refresh_token != "rt-123"
    assert decrypt(cred.refresh_token) == "rt-123"


def test_allowed_email_is_case_insensitive(client, monkeypatch):
    assert google_callback(client, monkeypatch, "JA@Example.com").status_code == 302


def test_login_without_refresh_token_keeps_stored_one(client, session, monkeypatch):
    google_callback(client, monkeypatch, ALLOWED_EMAIL, refresh_token="rt-1")
    google_callback(client, monkeypatch, ALLOWED_EMAIL, refresh_token=None)
    session.expire_all()
    [cred] = credentials(session)
    assert decrypt(cred.refresh_token) == "rt-1"


def test_login_without_drive_scope_does_not_store_token(client, session, monkeypatch):
    r = google_callback(client, monkeypatch, ALLOWED_EMAIL, scope="openid email")
    assert r.status_code == 302
    assert client.get("/api/auth/me").json() == {"email": ALLOWED_EMAIL}
    assert credentials(session) == []


def test_oauth_error_400(client, monkeypatch):
    monkeypatch.setattr(
        oauth.google, "authorize_access_token", AsyncMock(side_effect=OAuthError("access_denied"))
    )
    r = client.get("/api/auth/callback", follow_redirects=False)
    assert r.status_code == 400
    assert r.json()["detail"] == "oauth_failed"


def test_logout_clears_session(client, monkeypatch):
    google_callback(client, monkeypatch, ALLOWED_EMAIL)
    assert client.post("/api/auth/logout").status_code == 204
    assert client.get("/api/auth/me").status_code == 401
