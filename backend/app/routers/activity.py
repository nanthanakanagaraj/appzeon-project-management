"""Activity history: per-task timeline and a scoped recent-activity feed."""
from fastapi import APIRouter, Depends, Query
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.database import get_db
from app.deps import PageParams, get_current_user, get_task_for_user, paginate, task_scope
from app.models import ActivityLog, Role, Task, User
from app.schemas import ActivityOut, Page

router = APIRouter(tags=["activity"])

ACTIVITY_OPTS = (selectinload(ActivityLog.user), selectinload(ActivityLog.task))


@router.get("/tasks/{task_id}/activity", response_model=Page[ActivityOut])
def task_activity(task_id: int, params: PageParams = Depends(), user: User = Depends(get_current_user),
                  db: Session = Depends(get_db)):
    get_task_for_user(task_id, user, db)
    stmt = (select(ActivityLog).where(ActivityLog.task_id == task_id).options(*ACTIVITY_OPTS)
            .order_by(ActivityLog.created_at.desc(), ActivityLog.id.desc()))
    return paginate(db, stmt, params)


@router.get("/activity/recent", response_model=list[ActivityOut])
def recent_activity(limit: int = Query(20, ge=1, le=50), user: User = Depends(get_current_user),
                    db: Session = Depends(get_db)):
    stmt = select(ActivityLog).options(*ACTIVITY_OPTS)
    if user.role != Role.admin:
        stmt = stmt.where(ActivityLog.task_id.in_(select(Task.id).where(*task_scope(user))))
    return db.scalars(stmt.order_by(ActivityLog.created_at.desc(), ActivityLog.id.desc()).limit(limit)).all()
