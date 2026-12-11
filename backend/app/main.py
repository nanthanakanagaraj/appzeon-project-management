"""FastAPI application entry point."""
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app import models  # noqa: F401  (registers tables on Base.metadata)
from app.config import settings
from app.database import Base, engine
from app.exceptions import register_exception_handlers
from app.routers import activity, auth, comments, dashboard, projects, tasks, users

logging.basicConfig(level=logging.INFO)


@asynccontextmanager
async def lifespan(_: FastAPI):
    Base.metadata.create_all(bind=engine)
    yield


app = FastAPI(
    title="APPZEON PM API",
    version="1.0.0",
    description="Project & team management platform API with role-based access control "
                "(admin, pm, developer). Click **Authorize** and paste the access_token from /api/auth/login.",
    docs_url="/docs",
    redoc_url="/redoc",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    # Local development: allow the frontend on localhost/127.0.0.1 with any port.
    allow_origin_regex=r"https?://(localhost|127\.0\.0\.1)(:\d+)?",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

register_exception_handlers(app)

for r in (auth.router, users.router, projects.router, tasks.router, comments.router,
          activity.router, dashboard.router):
    app.include_router(r, prefix="/api")


@app.get("/health", tags=["health"])
def health() -> dict:
    return {"status": "ok"}
