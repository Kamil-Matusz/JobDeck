from functools import lru_cache
from typing import Self

from cryptography.fernet import Fernet
from pydantic import model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

MIN_SESSION_SECRET_LENGTH = 32


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore", hide_input_in_errors=True)

    database_url: str = "postgresql+psycopg://jobdeck:jobdeck@localhost:5433/jobdeck"
    session_secret: str = "dev-only-change-me"
    fernet_key: str = ""
    cookie_secure: bool = True
    google_client_id: str = ""
    google_client_secret: str = ""
    allowed_email: str = ""
    public_base_url: str = "http://localhost:5173"

    @model_validator(mode="after")
    def require_real_secrets_when_secure(self) -> Self:
        if not self.cookie_secure:
            return self
        if len(self.session_secret) < MIN_SESSION_SECRET_LENGTH:
            raise ValueError(f"SESSION_SECRET must be at least {MIN_SESSION_SECRET_LENGTH} chars")
        try:
            Fernet(self.fernet_key)
        except ValueError:
            raise ValueError("FERNET_KEY must be a valid Fernet key") from None
        return self


@lru_cache
def get_settings() -> Settings:
    return Settings()
