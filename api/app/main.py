from fastapi import APIRouter, FastAPI
from starlette.middleware.sessions import SessionMiddleware

from app import companies, offers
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

    api.include_router(companies.router)
    api.include_router(offers.router)
    app.include_router(api)
    app.add_exception_handler(offers.OfferExistsError, offers.offer_exists_handler)
    return app


app = create_app()
