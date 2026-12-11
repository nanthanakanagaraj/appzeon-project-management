"""Authentication: register, login, current user profile."""
from fastapi import APIRouter, Depends, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import get_current_user
from app.exceptions import AppException
from app.models import Role, User
from app.schemas import LoginIn, MeUpdate, RegisterIn, TokenOut, UserOut
from app.security import create_access_token, hash_password, verify_password

router = APIRouter(prefix="/auth", tags=["auth"])


def email_taken(db: Session, email: str) -> bool:
    return db.scalar(select(User.id).where(func.lower(User.email) == email.lower())) is not None


@router.post("/register", response_model=UserOut, status_code=status.HTTP_201_CREATED)
def register(data: RegisterIn, db: Session = Depends(get_db)):
    """Public sign-up. Always creates a developer, whatever role is sent."""
    if email_taken(db, data.email):
        raise AppException(409, "Email is already registered", "email_taken")
    user = User(name=data.name, email=data.email.lower(), hashed_password=hash_password(data.password),
                role=Role.developer)
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


@router.post("/login", response_model=TokenOut)
def login(data: LoginIn, db: Session = Depends(get_db)):
    user = db.scalars(select(User).where(func.lower(User.email) == data.email.lower())).first()
    if user is None or not verify_password(data.password, user.hashed_password):
        raise AppException(401, "Invalid email or password", "invalid_credentials")
    if not user.is_active:
        raise AppException(403, "This account has been deactivated", "inactive_account")
    token = create_access_token(user.id, user.role.value)
    return {"access_token": token, "token_type": "bearer", "user": user}


@router.get("/me", response_model=UserOut)
def me(user: User = Depends(get_current_user)):
    return user


@router.patch("/me", response_model=UserOut)
def update_me(data: MeUpdate, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if data.name is not None:
        user.name = data.name.strip()
    if data.new_password:
        if not verify_password(data.current_password or "", user.hashed_password):
            raise AppException(400, "Current password is incorrect", "wrong_password")
        user.hashed_password = hash_password(data.new_password)
    db.commit()
    db.refresh(user)
    return user
