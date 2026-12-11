"""User management (admin), plus developer lookup for admins and PMs."""
from typing import List, Optional

from fastapi import APIRouter, Depends, Query, Response, status
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import PageParams, get_project_for_user, paginate, require_roles
from app.exceptions import AppException, bad_request, not_found
from app.models import Project, Role, User, project_members
from app.routers.auth import email_taken
from app.schemas import Page, UserBrief, UserCreate, UserOut, UserUpdate
from app.security import hash_password

router = APIRouter(prefix="/users", tags=["users"])

admin_only = require_roles(Role.admin)


@router.get("/developers", response_model=List[UserBrief])
def list_developers(
    project_id: Optional[int] = Query(None, description="Only developers who are members of this project"),
    q: Optional[str] = Query(None, max_length=100),
    user: User = Depends(require_roles(Role.admin, Role.pm)),
    db: Session = Depends(get_db),
):
    stmt = select(User).where(User.role == Role.developer, User.is_active.is_(True))
    if project_id is not None:
        get_project_for_user(project_id, user, db)  # scope check (PM only own projects)
        stmt = stmt.join(project_members, project_members.c.user_id == User.id).where(
            project_members.c.project_id == project_id)
    if q:
        stmt = stmt.where(or_(User.name.ilike(f"%{q}%"), User.email.ilike(f"%{q}%")))
    return db.scalars(stmt.order_by(User.name).limit(200)).all()


@router.get("", response_model=Page[UserOut], dependencies=[Depends(admin_only)])
def list_users(
    q: Optional[str] = Query(None, max_length=100, description="Search name or email"),
    role: Optional[Role] = None,
    is_active: Optional[bool] = None,
    params: PageParams = Depends(),
    db: Session = Depends(get_db),
):
    stmt = select(User)
    if q:
        stmt = stmt.where(or_(User.name.ilike(f"%{q}%"), User.email.ilike(f"%{q}%")))
    if role:
        stmt = stmt.where(User.role == role)
    if is_active is not None:
        stmt = stmt.where(User.is_active.is_(is_active))
    return paginate(db, stmt.order_by(User.created_at.desc(), User.id.desc()), params)


@router.post("", response_model=UserOut, status_code=status.HTTP_201_CREATED, dependencies=[Depends(admin_only)])
def create_user(data: UserCreate, db: Session = Depends(get_db)):
    if email_taken(db, data.email):
        raise AppException(409, "Email is already registered", "email_taken")
    user = User(name=data.name, email=data.email.lower(), hashed_password=hash_password(data.password),
                role=data.role)
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


@router.get("/{user_id}", response_model=UserOut, dependencies=[Depends(admin_only)])
def get_user(user_id: int, db: Session = Depends(get_db)):
    user = db.get(User, user_id)
    if user is None:
        raise not_found("User")
    return user


@router.patch("/{user_id}", response_model=UserOut)
def update_user(user_id: int, data: UserUpdate, current: User = Depends(admin_only),
                db: Session = Depends(get_db)):
    user = db.get(User, user_id)
    if user is None:
        raise not_found("User")
    if user.id == current.id and (data.role not in (None, Role.admin) or data.is_active is False):
        raise bad_request("You cannot change your own role or deactivate yourself", "self_modification")
    if data.role is not None and data.role != user.role and user.role == Role.pm:
        manages = db.scalar(select(func.count(Project.id)).where(Project.manager_id == user.id))
        if manages:
            raise bad_request("Reassign this PM's projects before changing their role", "pm_has_projects")
    for field, value in data.model_dump(exclude_unset=True).items():
        if value is not None:
            setattr(user, field, value.strip() if isinstance(value, str) else value)
    db.commit()
    db.refresh(user)
    return user


@router.delete("/{user_id}", status_code=status.HTTP_204_NO_CONTENT)
def deactivate_user(user_id: int, current: User = Depends(admin_only), db: Session = Depends(get_db)):
    """Soft delete: marks the user inactive so their history is kept."""
    user = db.get(User, user_id)
    if user is None:
        raise not_found("User")
    if user.id == current.id:
        raise bad_request("You cannot deactivate yourself", "self_modification")
    user.is_active = False
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
