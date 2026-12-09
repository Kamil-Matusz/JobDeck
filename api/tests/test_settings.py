import secrets

import pytest
from cryptography.fernet import Fernet
from pydantic import ValidationError

from app.settings import Settings

STRONG_SECRET = secrets.token_urlsafe(48)


def make_settings(**values: object) -> Settings:
    return Settings(_env_file=None, **values)


def test_secure_settings_accept_strong_secrets():
    settings = make_settings(
        cookie_secure=True, session_secret=STRONG_SECRET, fernet_key=Fernet.generate_key().decode()
    )
    assert settings.session_secret == STRONG_SECRET


@pytest.mark.parametrize("secret", ["dev-only-change-me", "change-me", "short"])
def test_secure_settings_reject_weak_session_secret(secret: str):
    with pytest.raises(ValidationError, match="SESSION_SECRET"):
        make_settings(
            cookie_secure=True, session_secret=secret, fernet_key=Fernet.generate_key().decode()
        )


@pytest.mark.parametrize("key", ["", "change-me"])
def test_secure_settings_reject_invalid_fernet_key(key: str):
    with pytest.raises(ValidationError, match="FERNET_KEY"):
        make_settings(cookie_secure=True, session_secret=STRONG_SECRET, fernet_key=key)


def test_insecure_dev_settings_allow_defaults():
    settings = make_settings(cookie_secure=False, session_secret="change-me", fernet_key="")
    assert settings.session_secret == "change-me"
