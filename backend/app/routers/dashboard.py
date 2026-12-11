"""Dashboard analytics. Every number is computed from the database with aggregate queries."""
from datetime import date

from fastapi import APIRouter, Depends
from sqlalchemy import and_, case, func, select
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import get_current_user, project_scope, task_scope
from app.models import Project, Role, Task, TaskPriority, TaskStatus, User
from app.schemas import CountItem, DashboardStats, ProjectProgress

router = APIRouter(prefix="/dashboard", tags=["dashboard"])


def _rate(done: int, total: int) -> float:
    return round(done * 100.0 / total, 1) if total else 0.0


@router.get("/stats", response_model=DashboardStats)
def stats(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    today = date.today()
    t_scope = task_scope(user)

    # 1) All task counters in ONE query.
    status_cols = [func.count(case((Task.status == s, 1))) for s in TaskStatus]
    priority_cols = [func.count(case((Task.priority == p, 1))) for p in TaskPriority]
    overdue_col = func.count(case((and_(Task.due_date < today, Task.status != TaskStatus.completed), 1)))
    row = db.execute(select(func.count(Task.id), overdue_col, *status_cols, *priority_cols).where(*t_scope)).one()
    total_tasks, overdue = row[0], row[1]
    status_counts = dict(zip(TaskStatus, row[2:2 + len(TaskStatus)]))
    priority_counts = dict(zip(TaskPriority, row[2 + len(TaskStatus):]))

    # 2) Project count in ONE query.
    total_projects = db.scalar(select(func.count(Project.id)).where(*project_scope(user))) or 0

    # 3) Per-project progress in ONE grouped query (tasks counted within the user's scope).
    join_cond = Task.project_id == Project.id
    if user.role == Role.developer:
        join_cond = and_(join_cond, Task.assignee_id == user.id)
    progress_rows = db.execute(
        select(Project.id, Project.name, func.count(Task.id),
               func.count(case((Task.status == TaskStatus.completed, 1))))
        .outerjoin(Task, join_cond).where(*project_scope(user))
        .group_by(Project.id, Project.name).order_by(Project.name).limit(12)
    ).all()

    completed = status_counts[TaskStatus.completed]
    result = DashboardStats(
        role=user.role,
        total_projects=total_projects,
        total_tasks=total_tasks,
        pending=status_counts[TaskStatus.pending],
        in_progress=status_counts[TaskStatus.in_progress],
        in_review=status_counts[TaskStatus.in_review],
        completed=completed,
        overdue=overdue,
        completion_rate=_rate(completed, total_tasks),
        tasks_by_status=[CountItem(label=s.value, count=c) for s, c in status_counts.items()],
        tasks_by_priority=[CountItem(label=p.value, count=c) for p, c in priority_counts.items()],
        project_progress=[ProjectProgress(id=pid, name=name, total=t, completed=d, completion_rate=_rate(d, t))
                          for pid, name, t, d in progress_rows],
    )

    # 4) Admin-only: users by role in ONE grouped query.
    if user.role == Role.admin:
        role_rows = dict(db.execute(select(User.role, func.count(User.id))
                                    .where(User.is_active.is_(True)).group_by(User.role)).all())
        result.users_by_role = [CountItem(label=r.value, count=role_rows.get(r, 0)) for r in Role]
        result.total_users = sum(role_rows.values())
    return result
