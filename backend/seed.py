"""Seed demo data. Idempotent: safe to run multiple times.

Usage (from backend/ with the venv active):  python seed.py
"""
from datetime import date, timedelta

from sqlalchemy import select

from app import models  # noqa: F401
from app.database import Base, SessionLocal, engine
from app.models import (ActivityLog, Comment, Project, ProjectStatus, Role, Task, TaskPriority,
                        TaskStatus, User)
from app.security import hash_password

TODAY = date.today()
D = lambda days: TODAY + timedelta(days=days)  # noqa: E731

USERS = [
    ("Admin User", "admin@appzeon.com", "Admin@123", Role.admin),
    ("Priya Manager", "pm1@appzeon.com", "Pm@12345", Role.pm),
    ("Rahul Manager", "pm2@appzeon.com", "Pm@12345", Role.pm),
    ("Arun Developer", "dev1@appzeon.com", "Dev@12345", Role.developer),
    ("Divya Developer", "dev2@appzeon.com", "Dev@12345", Role.developer),
    ("Karthik Developer", "dev3@appzeon.com", "Dev@12345", Role.developer),
    ("Meena Developer", "dev4@appzeon.com", "Dev@12345", Role.developer),
]

# name, description, status, start offset, end offset, manager email, member emails
PROJECTS = [
    ("Customer Portal Revamp", "Rebuild the customer self-service portal with a new UI.",
     ProjectStatus.active, -30, 45, "pm1@appzeon.com", ["dev1@appzeon.com", "dev2@appzeon.com"]),
    ("Mobile Banking App", "Flutter app for balance, transfers and statements.",
     ProjectStatus.active, -20, 60, "pm1@appzeon.com", ["dev2@appzeon.com", "dev3@appzeon.com"]),
    ("Inventory Analytics", "Dashboards and reports for warehouse stock levels.",
     ProjectStatus.planned, 5, 90, "pm2@appzeon.com", ["dev3@appzeon.com", "dev4@appzeon.com"]),
    ("Legacy CRM Migration", "Move CRM data from the old system to PostgreSQL.",
     ProjectStatus.on_hold, -60, 10, "pm2@appzeon.com", ["dev1@appzeon.com", "dev4@appzeon.com"]),
]

S, P = TaskStatus, TaskPriority
# project index, title, priority, status, start offset, due offset, assignee email
TASKS = [
    (0, "Design new login screen", P.high, S.completed, -28, -20, "dev1@appzeon.com"),
    (0, "Implement JWT authentication", P.critical, S.completed, -25, -15, "dev1@appzeon.com"),
    (0, "Build profile settings page", P.medium, S.in_review, -14, 3, "dev2@appzeon.com"),
    (0, "Add password reset flow", P.high, S.in_progress, -10, -2, "dev1@appzeon.com"),
    (0, "Write API integration tests", P.medium, S.pending, -5, 7, "dev2@appzeon.com"),
    (0, "Accessibility audit", P.low, S.pending, 0, 14, "dev1@appzeon.com"),
    (0, "Fix mobile layout bugs", P.high, S.in_progress, -7, -1, "dev2@appzeon.com"),
    (1, "Set up Flutter project", P.medium, S.completed, -20, -14, "dev3@appzeon.com"),
    (1, "Balance overview screen", P.high, S.in_progress, -12, 5, "dev2@appzeon.com"),
    (1, "Fund transfer API", P.critical, S.in_review, -10, -3, "dev3@appzeon.com"),
    (1, "Transaction history pagination", P.medium, S.pending, -3, 10, "dev3@appzeon.com"),
    (1, "Biometric login", P.high, S.pending, 0, 20, "dev2@appzeon.com"),
    (1, "Push notifications", P.low, S.pending, 2, 25, None),
    (2, "Define stock KPIs", P.medium, S.pending, 5, 15, "dev4@appzeon.com"),
    (2, "Warehouse data model", P.high, S.pending, 6, 20, "dev3@appzeon.com"),
    (2, "Low-stock alert job", P.critical, S.pending, 8, 30, "dev4@appzeon.com"),
    (2, "Monthly report export", P.low, S.pending, 10, 40, None),
    (3, "Export legacy CRM data", P.high, S.completed, -55, -45, "dev1@appzeon.com"),
    (3, "Map legacy fields", P.medium, S.completed, -45, -35, "dev4@appzeon.com"),
    (3, "Deduplicate contacts", P.high, S.in_progress, -30, -10, "dev4@appzeon.com"),
    (3, "Validate migrated records", P.critical, S.pending, -10, -5, "dev1@appzeon.com"),
    (3, "Cut-over plan", P.medium, S.in_review, -8, 4, "dev4@appzeon.com"),
    (0, "Performance tuning", P.medium, S.pending, 3, 21, "dev2@appzeon.com"),
    (1, "Security review", P.critical, S.in_progress, -4, 6, "dev3@appzeon.com"),
    (2, "Dashboard wireframes", P.low, S.in_review, 4, 12, "dev4@appzeon.com"),
]

STATUS_PATH = [S.pending, S.in_progress, S.in_review, S.completed]

COMMENTS = {
    "Add password reset flow": [("dev1@appzeon.com", "Email template is done, wiring up the token check now."),
                                ("pm1@appzeon.com", "Thanks. Please make the reset link expire after 30 minutes.")],
    "Build profile settings page": [("dev2@appzeon.com", "Submitted for review, screenshots attached in the PR."),
                                    ("pm1@appzeon.com", "Looks good, checking the mobile view next.")],
    "Fund transfer API": [("dev3@appzeon.com", "Added idempotency keys to avoid double transfers.")],
    "Deduplicate contacts": [("dev4@appzeon.com", "About 1,200 duplicates found so far."),
                             ("pm2@appzeon.com", "Keep the most recently updated record when merging.")],
}


def main() -> None:
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        users = {}
        for name, email, password, role in USERS:
            user = db.scalars(select(User).where(User.email == email)).first()
            if user is None:
                user = User(name=name, email=email, hashed_password=hash_password(password), role=role)
                db.add(user)
            else:  # keep demo credentials working on re-run
                user.name, user.role, user.is_active = name, role, True
                user.hashed_password = hash_password(password)
            users[email] = user
        db.flush()

        projects = []
        for name, desc, status, s_off, e_off, mgr, members in PROJECTS:
            project = db.scalars(select(Project).where(Project.name == name)).first()
            if project is None:
                project = Project(name=name, description=desc, status=status,
                                  start_date=D(s_off), end_date=D(e_off), manager=users[mgr])
                project.members = [users[m] for m in members]
                db.add(project)
            projects.append(project)
        db.flush()

        created_tasks = 0
        for p_idx, title, priority, status, s_off, d_off, assignee in TASKS:
            project = projects[p_idx]
            if db.scalars(select(Task).where(Task.project_id == project.id, Task.title == title)).first():
                continue
            pm = project.manager
            task = Task(title=title, description=f"{title} for {project.name}.", project=project,
                        priority=priority, status=status, start_date=D(s_off), due_date=D(d_off),
                        assignee=users[assignee] if assignee else None)
            db.add(task)
            db.add(ActivityLog(task=task, user_id=pm.id, action="created", new_value=title))
            if assignee:
                db.add(ActivityLog(task=task, user_id=pm.id, action="assigned",
                                   old_value="Unassigned", new_value=users[assignee].name))
            # replay the status history up to the current status
            for old, new in zip(STATUS_PATH, STATUS_PATH[1:STATUS_PATH.index(status) + 1]):
                actor = pm if new == S.completed or not assignee else users[assignee]
                db.add(ActivityLog(task=task, user_id=actor.id, action="status_changed",
                                   old_value=old.value, new_value=new.value))
            for author, body in COMMENTS.get(title, []):
                db.add(Comment(task=task, user_id=users[author].id, body=body))
                db.add(ActivityLog(task=task, user_id=users[author].id, action="commented", new_value=body[:120]))
            created_tasks += 1

        db.commit()
        print(f"Seed complete: {len(users)} users, {len(projects)} projects, {created_tasks} new tasks.\n")
        print(f"{'Role':<10} {'Email':<22} Password")
        print("-" * 46)
        for _, email, password, role in USERS:
            print(f"{role.value:<10} {email:<22} {password}")
    finally:
        db.close()


if __name__ == "__main__":
    main()
