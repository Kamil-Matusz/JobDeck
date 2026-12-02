from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str = "postgresql+psycopg://jobdeck:jobdeck@localhost:5433/jobdeck"
    session_secret: str = "dev-only-change-me"
    fernet_key: str = ""
    cookie_secure: bool = True
    google_client_id: str = ""
    google_client_secret: str = ""
    allowed_email: str = ""
    public_base_url: str = "http://localhost:5173"


@lru_cache
def get_settings() -> Settings:
    return Settings()
