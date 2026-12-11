"""Task comments. Access goes through get_task_for_user, so users comment only on tasks they can see."""
from fastapi import APIRouter, Depends, status
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.database import get_db
from app.deps import PageParams, get_current_user, get_task_for_user, paginate
from app.models import Comment, User
from app.routers.tasks import log_activity
from app.schemas import CommentIn, CommentOut, Page

router = APIRouter(prefix="/tasks", tags=["comments"])


@router.get("/{task_id}/comments", response_model=Page[CommentOut])
def list_comments(task_id: int, params: PageParams = Depends(), user: User = Depends(get_current_user),
                  db: Session = Depends(get_db)):
    get_task_for_user(task_id, user, db)
    stmt = (select(Comment).where(Comment.task_id == task_id).options(selectinload(Comment.user))
            .order_by(Comment.created_at.asc(), Comment.id.asc()))
    return paginate(db, stmt, params)


@router.post("/{task_id}/comments", response_model=CommentOut, status_code=status.HTTP_201_CREATED)
def add_comment(task_id: int, data: CommentIn, user: User = Depends(get_current_user),
                db: Session = Depends(get_db)):
    task = get_task_for_user(task_id, user, db)
    comment = Comment(task_id=task.id, user_id=user.id, body=data.body)
    db.add(comment)
    log_activity(db, task, user, "commented", None, data.body[:120])
    db.commit()
    db.refresh(comment)
    return db.scalars(select(Comment).where(Comment.id == comment.id)
                      .options(selectinload(Comment.user))).one()
