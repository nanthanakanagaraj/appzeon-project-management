"""Pydantic v2 request/response schemas. Responses never expose hashed_password."""
from datetime import date, datetime
from typing import Generic, List, Optional, TypeVar

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator, model_validator

from app.models import ProjectStatus, Role, TaskPriority, TaskStatus

T = TypeVar("T")


class Page(BaseModel, Generic[T]):
    items: List[T]
    total: int
    page: int
    page_size: int
    pages: int


class ORMModel(BaseModel):
    model_config = ConfigDict(from_attributes=True)


def _strip_required(v: str) -> str:
    v = v.strip()
    if not v:
        raise ValueError("must not be blank")
    return v


# ---------------- Users / Auth ----------------
class UserBrief(ORMModel):
    id: int
    name: str
    email: EmailStr
    role: Role


class UserOut(ORMModel):
    id: int
    name: str
    email: EmailStr
    role: Role
    is_active: bool
    created_at: datetime


class RegisterIn(BaseModel):
    name: str = Field(min_length=2, max_length=100)
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)

    strip_name = field_validator("name")(_strip_required)


class UserCreate(RegisterIn):
    role: Role = Role.developer


class UserUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=2, max_length=100)
    role: Optional[Role] = None
    is_active: Optional[bool] = None


class MeUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=2, max_length=100)
    current_password: Optional[str] = None
    new_password: Optional[str] = Field(default=None, min_length=8, max_length=128)

    @model_validator(mode="after")
    def _check(self):
        if self.new_password and not self.current_password:
            raise ValueError("current_password is required to set a new password")
        return self


class LoginIn(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


class TokenOut(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


# ---------------- Projects ----------------
class ProjectBrief(ORMModel):
    id: int
    name: str


class ProjectCreate(BaseModel):
    name: str = Field(min_length=3, max_length=150)
    description: Optional[str] = Field(default=None, max_length=5000)
    status: ProjectStatus = ProjectStatus.planned
    start_date: date
    end_date: date
    manager_id: Optional[int] = None
    member_ids: List[int] = Field(default_factory=list)

    strip_name = field_validator("name")(_strip_required)

    @model_validator(mode="after")
    def _dates(self):
        if self.end_date < self.start_date:
            raise ValueError("end_date must be on or after start_date")
        return self


class ProjectUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=3, max_length=150)
    description: Optional[str] = Field(default=None, max_length=5000)
    status: Optional[ProjectStatus] = None
    start_date: Optional[date] = None
    end_date: Optional[date] = None

    @model_validator(mode="after")
    def _dates(self):
        if self.start_date and self.end_date and self.end_date < self.start_date:
            raise ValueError("end_date must be on or after start_date")
        return self


class ManagerIn(BaseModel):
    manager_id: int


class MemberIn(BaseModel):
    user_id: int


class ProjectOut(ORMModel):
    id: int
    name: str
    description: Optional[str]
    status: ProjectStatus
    start_date: date
    end_date: date
    manager: Optional[UserBrief]
    members: List[UserBrief]
    created_at: datetime
    updated_at: datetime
    task_count: int = 0
    completed_task_count: int = 0


# ---------------- Tasks ----------------
class TaskCreate(BaseModel):
    title: str = Field(min_length=3, max_length=200)
    description: Optional[str] = Field(default=None, max_length=5000)
    project_id: int
    assignee_id: Optional[int] = None
    priority: TaskPriority = TaskPriority.medium
    start_date: Optional[date] = None
    due_date: date

    strip_title = field_validator("title")(_strip_required)

    @model_validator(mode="after")
    def _dates(self):
        if self.start_date and self.due_date < self.start_date:
            raise ValueError("due_date must be on or after start_date")
        return self


class TaskUpdate(BaseModel):
    title: Optional[str] = Field(default=None, min_length=3, max_length=200)
    description: Optional[str] = Field(default=None, max_length=5000)
    priority: Optional[TaskPriority] = None
    status: Optional[TaskStatus] = None
    assignee_id: Optional[int] = None
    start_date: Optional[date] = None
    due_date: Optional[date] = None

    @model_validator(mode="after")
    def _dates(self):
        if self.start_date and self.due_date and self.due_date < self.start_date:
            raise ValueError("due_date must be on or after start_date")
        return self


class StatusIn(BaseModel):
    status: TaskStatus


class AssignIn(BaseModel):
    assignee_id: Optional[int] = None


class TaskOut(ORMModel):
    id: int
    title: str
    description: Optional[str]
    project_id: int
    project: Optional[ProjectBrief]
    assignee: Optional[UserBrief]
    priority: TaskPriority
    status: TaskStatus
    start_date: Optional[date]
    due_date: date
    created_at: datetime
    updated_at: datetime
    is_overdue: bool


class TaskBrief(ORMModel):
    id: int
    title: str


# ---------------- Comments / Activity ----------------
class CommentIn(BaseModel):
    body: str = Field(min_length=1, max_length=2000)

    strip_body = field_validator("body")(_strip_required)


class CommentOut(ORMModel):
    id: int
    task_id: int
    user: UserBrief
    body: str
    created_at: datetime


class ActivityOut(ORMModel):
    id: int
    task_id: int
    task: Optional[TaskBrief] = None
    user: Optional[UserBrief]
    action: str
    old_value: Optional[str]
    new_value: Optional[str]
    created_at: datetime


# ---------------- Dashboard ----------------
class CountItem(BaseModel):
    label: str
    count: int


class ProjectProgress(BaseModel):
    id: int
    name: str
    total: int
    completed: int
    completion_rate: float


class DashboardStats(BaseModel):
    role: Role
    total_projects: int
    total_tasks: int
    pending: int
    in_progress: int
    in_review: int
    completed: int
    overdue: int
    completion_rate: float
    tasks_by_status: List[CountItem]
    tasks_by_priority: List[CountItem]
    project_progress: List[ProjectProgress]
    total_users: Optional[int] = None
    users_by_role: Optional[List[CountItem]] = None
