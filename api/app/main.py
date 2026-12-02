from fastapi import APIRouter, Depends, FastAPI
from starlette.middleware.sessions import SessionMiddleware

from app import companies, documents, offers
from app.auth import router as auth
from app.auth.deps import require_user
from app.drive.client import DriveAuthError
from app.settings import get_settings


def create_app() -> FastAPI:
    settings = get_settings()
    app = FastAPI(
        title="JobDeck API",
        docs_url="/api/docs",
        openapi_url="/api/openapi.json",
    )
    app.add_middleware(
        SessionMiddleware,
        secret_key=settings.session_secret,
        same_site="lax",
        https_only=settings.cookie_secure,
    )

    api = APIRouter(prefix="/api")

    @api.get("/health", tags=["meta"])
    def health() -> dict[str, str]:
        return {"status": "ok"}

    protected = [Depends(require_user)]
    api.include_router(auth.router)
    api.include_router(companies.router, dependencies=protected)
    api.include_router(offers.router, dependencies=protected)
    api.include_router(documents.router, dependencies=protected)
    app.include_router(api)
    app.add_exception_handler(offers.OfferExistsError, offers.offer_exists_handler)
    app.add_exception_handler(DriveAuthError, documents.drive_auth_handler)
    return app


app = create_app()
