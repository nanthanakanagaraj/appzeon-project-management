"""Tasks: CRUD, status changes, assignment. All lookups go through get_task_for_user."""
from datetime import date
from typing import Literal, Optional

from fastapi import APIRouter, Depends, Query, Response, status
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.database import get_db
from app.deps import PageParams, get_current_user, get_project_for_user, get_task_for_user, paginate, require_roles, task_scope
from app.exceptions import AppException, bad_request, forbidden
from app.models import ActivityLog, Project, Role, Task, TaskPriority, TaskStatus, User, project_members
from app.schemas import AssignIn, Page, StatusIn, TaskCreate, TaskOut, TaskUpdate

router = APIRouter(prefix="/tasks", tags=["tasks"])

TASK_OPTS = (selectinload(Task.assignee), selectinload(Task.project))
DEVELOPER_STATUSES = {TaskStatus.pending, TaskStatus.in_progress, TaskStatus.in_review}
manager_roles = require_roles(Role.admin, Role.pm)


def log_activity(db: Session, task: Task, user: User, action: str,
                 old: Optional[str] = None, new: Optional[str] = None) -> None:
    db.add(ActivityLog(task=task, user_id=user.id, action=action,
                       old_value=old[:255] if old else old, new_value=new[:255] if new else new))


def validate_assignee(db: Session, project_id: int, assignee_id: int) -> User:
    assignee = db.get(User, assignee_id)
    is_member = db.scalar(select(project_members.c.user_id).where(
        project_members.c.project_id == project_id, project_members.c.user_id == assignee_id))
    if assignee is None or not assignee.is_active or assignee.role != Role.developer or is_member is None:
        raise bad_request("Assignee must be an active developer who is a member of this project",
                          "invalid_assignee")
    return assignee


def apply_status(db: Session, task: Task, user: User, new_status: TaskStatus) -> None:
    if user.role == Role.developer:
        if new_status not in DEVELOPER_STATUSES:
            raise forbidden("Developers cannot mark tasks as completed; submit for review instead")
        if task.status == TaskStatus.completed:
            raise forbidden("Completed tasks can only be reopened by a project manager")
    if new_status != task.status:
        old = task.status
        task.status = new_status
        log_activity(db, task, user, "status_changed", old.value, new_status.value)


def apply_assignee(db: Session, task: Task, user: User, assignee_id: Optional[int]) -> None:
    if assignee_id == task.assignee_id:
        return
    old_name = task.assignee.name if task.assignee else None
    if assignee_id is None:
        task.assignee = None
        new_name = None
    else:
        new = validate_assignee(db, task.project_id, assignee_id)
        task.assignee = new
        new_name = new.name
    log_activity(db, task, user, "assigned", old_name or "Unassigned", new_name or "Unassigned")


def reload(db: Session, task_id: int, user: User) -> Task:
    db.expire_all()
    return get_task_for_user(task_id, user, db, TASK_OPTS)


@router.get("", response_model=Page[TaskOut])
def list_tasks(
    q: Optional[str] = Query(None, max_length=100, description="Search by title"),
    status_filter: Optional[TaskStatus] = Query(None, alias="status"),
    priority: Optional[TaskPriority] = None,
    project_id: Optional[int] = None,
    assignee_id: Optional[int] = None,
    overdue: Optional[bool] = Query(None, description="true = only overdue tasks"),
    sort: Literal["due_date", "-due_date", "created_at", "-created_at"] = "-created_at",
    params: PageParams = Depends(),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    stmt = select(Task).where(*task_scope(user)).options(*TASK_OPTS)
    if q:
        stmt = stmt.where(Task.title.ilike(f"%{q}%"))
    if status_filter:
        stmt = stmt.where(Task.status == status_filter)
    if priority:
        stmt = stmt.where(Task.priority == priority)
    if project_id is not None:
        stmt = stmt.where(Task.project_id == project_id)
    if assignee_id is not None:
        stmt = stmt.where(Task.assignee_id == assignee_id)
    if overdue is True:
        stmt = stmt.where(Task.due_date < date.today(), Task.status != TaskStatus.completed)
    elif overdue is False:
        stmt = stmt.where((Task.due_date >= date.today()) | (Task.status == TaskStatus.completed))
    order = {
        "due_date": (Task.due_date.asc(), Task.id.asc()),
        "-due_date": (Task.due_date.desc(), Task.id.desc()),
        "created_at": (Task.created_at.asc(), Task.id.asc()),
        "-created_at": (Task.created_at.desc(), Task.id.desc()),
    }[sort]
    return paginate(db, stmt.order_by(*order), params)


@router.post("", response_model=TaskOut, status_code=status.HTTP_201_CREATED)
def create_task(data: TaskCreate, user: User = Depends(manager_roles), db: Session = Depends(get_db)):
    project = get_project_for_user(data.project_id, user, db)  # PM: only own projects
    task = Task(title=data.title, description=data.description, project_id=project.id,
                priority=data.priority, status=TaskStatus.pending,
                start_date=data.start_date, due_date=data.due_date)
    db.add(task)
    log_activity(db, task, user, "created", None, task.title)
    if data.assignee_id is not None:
        assignee = validate_assignee(db, project.id, data.assignee_id)
        task.assignee = assignee
        log_activity(db, task, user, "assigned", "Unassigned", assignee.name)
    db.commit()
    return reload(db, task.id, user)


@router.get("/{task_id}", response_model=TaskOut)
def get_task(task_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return get_task_for_user(task_id, user, db, TASK_OPTS)


@router.put("/{task_id}", response_model=TaskOut)
def update_task(task_id: int, data: TaskUpdate, user: User = Depends(manager_roles),
                db: Session = Depends(get_db)):
    task = get_task_for_user(task_id, user, db, TASK_OPTS)
    changes = data.model_dump(exclude_unset=True)
    changed_fields = []
    for field in ("title", "description", "priority", "start_date", "due_date"):
        if field in changes and (changes[field] is not None or field in ("description", "start_date")):
            value = changes[field]
            if field == "title":
                value = value.strip()
            if getattr(task, field) != value:
                setattr(task, field, value)
                changed_fields.append(field)
    if task.start_date and task.due_date < task.start_date:
        raise AppException(422, "due_date must be on or after start_date", "validation_error")
    if changed_fields:
        log_activity(db, task, user, "updated", None, ", ".join(changed_fields))
    if changes.get("status") is not None:
        apply_status(db, task, user, changes["status"])
    if "assignee_id" in changes:
        apply_assignee(db, task, user, changes["assignee_id"])
    db.commit()
    return reload(db, task.id, user)


@router.patch("/{task_id}/status", response_model=TaskOut)
def change_status(task_id: int, data: StatusIn, user: User = Depends(get_current_user),
                  db: Session = Depends(get_db)):
    task = get_task_for_user(task_id, user, db, TASK_OPTS)
    apply_status(db, task, user, data.status)
    db.commit()
    return reload(db, task.id, user)


@router.patch("/{task_id}/assign", response_model=TaskOut)
def assign_task(task_id: int, data: AssignIn, user: User = Depends(manager_roles),
                db: Session = Depends(get_db)):
    task = get_task_for_user(task_id, user, db, TASK_OPTS)
    apply_assignee(db, task, user, data.assignee_id)
    db.commit()
    return reload(db, task.id, user)


@router.delete("/{task_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_task(task_id: int, user: User = Depends(manager_roles), db: Session = Depends(get_db)):
    task = get_task_for_user(task_id, user, db)
    db.delete(task)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
