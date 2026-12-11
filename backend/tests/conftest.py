"""Test setup: in-memory SQLite (StaticPool), get_db override, fresh tables per test."""
import os

# Must be set before the app is imported so settings/engine use SQLite, never the real database.
os.environ["DATABASE_URL"] = "sqlite://"
os.environ["JWT_SECRET"] = "test-secret-key"

from datetime import date, timedelta  # noqa: E402

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from sqlalchemy import create_engine  # noqa: E402
from sqlalchemy.orm import sessionmaker  # noqa: E402
from sqlalchemy.pool import StaticPool  # noqa: E402

from app.database import Base, get_db  # noqa: E402
from app.main import app  # noqa: E402
from app.models import Project, ProjectStatus, Role, User  # noqa: E402
from app.security import create_access_token, hash_password  # noqa: E402

test_engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
TestingSession = sessionmaker(bind=test_engine, autoflush=False, expire_on_commit=False)

PASSWORD = "Secret@123"
_HASH = hash_password(PASSWORD)  # hash once; bcrypt is slow on purpose


def override_get_db():
    db = TestingSession()
    try:
        yield db
    finally:
        db.close()


@pytest.fixture()
def db():
    Base.metadata.drop_all(bind=test_engine)
    Base.metadata.create_all(bind=test_engine)
    session = TestingSession()
    yield session
    session.close()


@pytest.fixture()
def client(db):
    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as c:
        yield c
    app.dependency_overrides.clear()


def make_user(db, name, email, role):
    user = User(name=name, email=email, hashed_password=_HASH, role=role)
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


def auth(user):
    return {"Authorization": f"Bearer {create_access_token(user.id, user.role.value)}"}


@pytest.fixture()
def admin(db):
    return make_user(db, "Admin", "admin@test.com", Role.admin)


@pytest.fixture()
def pm(db):
    return make_user(db, "PM One", "pm1@test.com", Role.pm)


@pytest.fixture()
def pm2(db):
    return make_user(db, "PM Two", "pm2@test.com", Role.pm)


@pytest.fixture()
def dev(db):
    return make_user(db, "Dev One", "dev1@test.com", Role.developer)


@pytest.fixture()
def dev2(db):
    return make_user(db, "Dev Two", "dev2@test.com", Role.developer)


@pytest.fixture()
def project(db, pm, dev, dev2):
    """Project managed by pm; dev is a member, dev2 is NOT."""
    p = Project(name="Alpha", status=ProjectStatus.active, start_date=date.today() - timedelta(days=10),
                end_date=date.today() + timedelta(days=30), manager_id=pm.id)
    p.members = [dev]
    db.add(p)
    db.commit()
    db.refresh(p)
    return p


def due(days: int) -> str:
    return (date.today() + timedelta(days=days)).isoformat()


@pytest.fixture()
def create_task(client, pm, project):
    def _create(title="Build login page", assignee_id=None, due_days=7, priority="medium", headers=None):
        body = {"title": title, "project_id": project.id, "priority": priority, "due_date": due(due_days)}
        if assignee_id is not None:
            body["assignee_id"] = assignee_id
        return client.post("/api/tasks", json=body, headers=headers or auth(pm))
    return _create
