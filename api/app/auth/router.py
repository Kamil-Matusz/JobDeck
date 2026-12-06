from typing import Annotated

from authlib.integrations.starlette_client import OAuth, OAuthError
from fastapi import APIRouter, Depends, HTTPException, Request, Response
from fastapi.responses import RedirectResponse
from pydantic import BaseModel
from sqlmodel import Session

from app.auth.crypto import encrypt
from app.auth.deps import is_allowed, require_user
from app.db import SessionDep
from app.drive.client import DRIVE_SCOPE
from app.models import GoogleCredential
from app.settings import get_settings

SCOPES = f"openid email profile {DRIVE_SCOPE}"

oauth = OAuth()
oauth.register(
    "google",
    client_id=get_settings().google_client_id,
    client_secret=get_settings().google_client_secret,
    server_metadata_url="https://accounts.google.com/.well-known/openid-configuration",
    client_kwargs={"scope": SCOPES},
)

router = APIRouter(prefix="/auth", tags=["auth"])


class Me(BaseModel):
    email: str


def _store_refresh_token(session: Session, email: str, refresh_token: str) -> None:
    credential = session.get(GoogleCredential, 1) or GoogleCredential(id=1)
    credential.sqlmodel_update({"email": email, "refresh_token": encrypt(refresh_token)})
    session.add(credential)
    session.commit()


@router.get("/login")
async def login(request: Request) -> RedirectResponse:
    redirect_uri = f"{get_settings().public_base_url}/api/auth/callback"
    return await oauth.google.authorize_redirect(
        request, redirect_uri, access_type="offline", prompt="consent"
    )


@router.get("/callback")
async def callback(request: Request, session: SessionDep) -> RedirectResponse:
    try:
        token = await oauth.google.authorize_access_token(request)
    except OAuthError:
        raise HTTPException(400, "oauth_failed") from None

    userinfo = token.get("userinfo") or {}
    email = userinfo.get("email") or ""
    request.session.clear()
    if not userinfo.get("email_verified") or not is_allowed(email):
        raise HTTPException(403, "email_not_allowed")

    request.session["email"] = email
    if token.get("refresh_token") and DRIVE_SCOPE in token.get("scope", "").split():
        _store_refresh_token(session, email, token["refresh_token"])
    return RedirectResponse("/", status_code=302)


@router.get("/me")
def me(email: Annotated[str, Depends(require_user)]) -> Me:
    return Me(email=email)


@router.post("/logout", status_code=204)
def logout(request: Request) -> Response:
    request.session.clear()
    return Response(status_code=204)
