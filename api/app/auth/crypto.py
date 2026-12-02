from cryptography.fernet import Fernet

from app.settings import get_settings


def _fernet() -> Fernet:
    return Fernet(get_settings().fernet_key)


def encrypt(value: str) -> str:
    return _fernet().encrypt(value.encode()).decode()


def decrypt(value: str) -> str:
    return _fernet().decrypt(value.encode()).decode()
