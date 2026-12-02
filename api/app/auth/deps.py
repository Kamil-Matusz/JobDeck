from fastapi import HTTPException, Request

from app.settings import get_settings


def is_allowed(email: str) -> bool:
    allowed = get_settings().allowed_email.strip().lower()
    return bool(allowed) and email.strip().lower() == allowed


def require_user(request: Request) -> str:
    email = request.session.get("email")
    if not email or not is_allowed(email):
        raise HTTPException(401, "not_authenticated")
    return email
