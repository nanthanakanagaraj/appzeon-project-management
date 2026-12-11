"""Auth dependencies, role checks, object-level scoping and pagination helpers."""
import math
from typing import Iterable, List, Sequence

from fastapi import Depends, Query
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jose import JWTError
from sqlalchemy import Select, func, or_, select
from sqlalchemy.orm import Session

from app.database import get_db
from app.exceptions import AppException, forbidden, not_found
from app.models import Project, Role, Task, User
from app.security import decode_token

bearer_scheme = HTTPBearer(auto_error=False)

_UNAUTH_HEADERS = {"WWW-Authenticate": "Bearer"}


def get_current_user(
    creds: HTTPAuthorizationCredentials = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> User:
    if creds is None or not creds.credentials:
        raise AppException(401, "Not authenticated", "unauthorized", _UNAUTH_HEADERS)
    try:
        payload = decode_token(creds.credentials)
        user_id = int(payload.get("sub"))
    except (JWTError, TypeError, ValueError):
        raise AppException(401, "Invalid or expired token", "unauthorized", _UNAUTH_HEADERS)
    user = db.get(User, user_id)
    if user is None or not user.is_active:
        raise AppException(401, "User not found or inactive", "unauthorized", _UNAUTH_HEADERS)
    return user


def require_roles(*roles: Role):
    allowed = {r.value if isinstance(r, Role) else str(r) for r in roles}

    def checker(user: User = Depends(get_current_user)) -> User:
        if user.role.value not in allowed:
            raise forbidden()
        return user

    return checker


# ---------- Object-level scoping (the core of IDOR protection) ----------
def project_scope(user: User) -> List:
    """WHERE clauses limiting projects to what this user may see."""
    if user.role == Role.admin:
        return []
    if user.role == Role.pm:
        return [Project.manager_id == user.id]
    return [or_(Project.members.any(User.id == user.id), Project.tasks.any(Task.assignee_id == user.id))]


def task_scope(user: User) -> List:
    """WHERE clauses limiting tasks to what this user may see."""
    if user.role == Role.admin:
        return []
    if user.role == Role.pm:
        return [Task.project_id.in_(select(Project.id).where(Project.manager_id == user.id))]
    return [Task.assignee_id == user.id]


def get_project_for_user(project_id: int, user: User, db: Session, options: Iterable = ()) -> Project:
    stmt = select(Project).where(Project.id == project_id, *project_scope(user)).options(*options)
    project = db.scalars(stmt).first()
    if project is None:
        raise not_found("Project")  # 404 also for out-of-scope IDs: nothing leaks
    return project


def get_task_for_user(task_id: int, user: User, db: Session, options: Iterable = ()) -> Task:
    stmt = select(Task).where(Task.id == task_id, *task_scope(user)).options(*options)
    task = db.scalars(stmt).first()
    if task is None:
        raise not_found("Task")
    return task


# ---------- Pagination ----------
class PageParams:
    def __init__(
        self,
        page: int = Query(1, ge=1, description="Page number (1-based)"),
        page_size: int = Query(10, ge=1, le=100, description="Items per page (max 100)"),
    ):
        self.page = page
        self.page_size = page_size


def paginate(db: Session, stmt: Select, params: PageParams) -> dict:
    total = db.scalar(select(func.count()).select_from(stmt.order_by(None).subquery())) or 0
    items: Sequence = db.scalars(
        stmt.offset((params.page - 1) * params.page_size).limit(params.page_size)
    ).all()
    return {
        "items": list(items),
        "total": total,
        "page": params.page,
        "page_size": params.page_size,
        "pages": math.ceil(total / params.page_size) if total else 0,
    }
