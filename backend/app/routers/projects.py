"""Projects: CRUD, manager assignment, members. All lookups go through get_project_for_user."""
from typing import Dict, Iterable, List, Optional, Tuple

from fastapi import APIRouter, Depends, Query, Response, status
from sqlalchemy import case, func, select
from sqlalchemy.orm import Session, selectinload

from app.database import get_db
from app.deps import PageParams, get_current_user, get_project_for_user, paginate, project_scope, require_roles
from app.exceptions import AppException, bad_request, forbidden, not_found
from app.models import Project, ProjectStatus, Role, Task, TaskStatus, User
from app.schemas import ManagerIn, MemberIn, Page, ProjectCreate, ProjectOut, ProjectUpdate

router = APIRouter(prefix="/projects", tags=["projects"])

PROJECT_OPTS = (selectinload(Project.manager), selectinload(Project.members))


def task_counts(db: Session, project_ids: Iterable[int]) -> Dict[int, Tuple[int, int]]:
    """One grouped query: {project_id: (total, completed)}."""
    ids = list(project_ids)
    if not ids:
        return {}
    rows = db.execute(
        select(Task.project_id, func.count(Task.id),
               func.count(case((Task.status == TaskStatus.completed, 1))))
        .where(Task.project_id.in_(ids)).group_by(Task.project_id)
    ).all()
    return {pid: (total, done) for pid, total, done in rows}


def to_out(project: Project, counts: Dict[int, Tuple[int, int]]) -> ProjectOut:
    total, done = counts.get(project.id, (0, 0))
    out = ProjectOut.model_validate(project)
    out.task_count, out.completed_task_count = total, done
    return out


def load_user(db: Session, user_id: int, role: Role, label: str) -> User:
    user = db.get(User, user_id)
    if user is None or not user.is_active:
        raise bad_request(f"{label} not found or inactive", "invalid_user")
    if user.role != role:
        raise bad_request(f"{label} must have the '{role.value}' role", "invalid_role")
    return user


def reload(db: Session, project_id: int, user: User) -> ProjectOut:
    db.expire_all()
    project = get_project_for_user(project_id, user, db, PROJECT_OPTS)
    return to_out(project, task_counts(db, [project.id]))


@router.get("", response_model=Page[ProjectOut])
def list_projects(
    q: Optional[str] = Query(None, max_length=100, description="Search by project name"),
    status_filter: Optional[ProjectStatus] = Query(None, alias="status"),
    params: PageParams = Depends(),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    stmt = select(Project).where(*project_scope(user)).options(*PROJECT_OPTS)
    if q:
        stmt = stmt.where(Project.name.ilike(f"%{q}%"))
    if status_filter:
        stmt = stmt.where(Project.status == status_filter)
    page = paginate(db, stmt.order_by(Project.created_at.desc(), Project.id.desc()), params)
    counts = task_counts(db, (p.id for p in page["items"]))
    page["items"] = [to_out(p, counts) for p in page["items"]]
    return page


@router.post("", response_model=ProjectOut, status_code=status.HTTP_201_CREATED)
def create_project(data: ProjectCreate, user: User = Depends(require_roles(Role.admin)),
                   db: Session = Depends(get_db)):
    project = Project(name=data.name, description=data.description, status=data.status,
                      start_date=data.start_date, end_date=data.end_date)
    if data.manager_id is not None:
        project.manager = load_user(db, data.manager_id, Role.pm, "Manager")
    for uid in dict.fromkeys(data.member_ids):
        project.members.append(load_user(db, uid, Role.developer, "Member"))
    db.add(project)
    db.commit()
    return reload(db, project.id, user)


@router.get("/{project_id}", response_model=ProjectOut)
def get_project(project_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    project = get_project_for_user(project_id, user, db, PROJECT_OPTS)
    return to_out(project, task_counts(db, [project.id]))


@router.put("/{project_id}", response_model=ProjectOut)
def update_project(project_id: int, data: ProjectUpdate,
                   user: User = Depends(require_roles(Role.admin, Role.pm)), db: Session = Depends(get_db)):
    project = get_project_for_user(project_id, user, db)
    changes = data.model_dump(exclude_unset=True)
    if user.role == Role.pm and set(changes) - {"status", "description"}:
        raise forbidden("Project managers can only update the status and description of their projects")
    for field, value in changes.items():
        if value is None and field != "description":
            continue
        setattr(project, field, value)
    if project.end_date < project.start_date:
        raise AppException(422, "end_date must be on or after start_date", "validation_error")
    db.commit()
    return reload(db, project.id, user)


@router.delete("/{project_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_project(project_id: int, user: User = Depends(require_roles(Role.admin)),
                   db: Session = Depends(get_db)):
    project = get_project_for_user(project_id, user, db)
    db.delete(project)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.put("/{project_id}/manager", response_model=ProjectOut)
def assign_manager(project_id: int, data: ManagerIn, user: User = Depends(require_roles(Role.admin)),
                   db: Session = Depends(get_db)):
    project = get_project_for_user(project_id, user, db)
    project.manager = load_user(db, data.manager_id, Role.pm, "Manager")
    db.commit()
    return reload(db, project.id, user)


@router.post("/{project_id}/members", response_model=ProjectOut, status_code=status.HTTP_201_CREATED)
def add_member(project_id: int, data: MemberIn, user: User = Depends(require_roles(Role.admin, Role.pm)),
               db: Session = Depends(get_db)):
    project = get_project_for_user(project_id, user, db, (selectinload(Project.members),))
    member = load_user(db, data.user_id, Role.developer, "Member")
    if any(m.id == member.id for m in project.members):
        raise AppException(409, "User is already a member of this project", "already_member")
    project.members.append(member)
    db.commit()
    return reload(db, project.id, user)


@router.delete("/{project_id}/members/{user_id}", response_model=ProjectOut)
def remove_member(project_id: int, user_id: int, user: User = Depends(require_roles(Role.admin, Role.pm)),
                  db: Session = Depends(get_db)):
    project = get_project_for_user(project_id, user, db, (selectinload(Project.members),))
    member = next((m for m in project.members if m.id == user_id), None)
    if member is None:
        raise not_found("Project member")
    project.members.remove(member)
    db.commit()
    return reload(db, project.id, user)
