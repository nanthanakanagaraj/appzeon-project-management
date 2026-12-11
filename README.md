# APPZEON PM: Project & Team Management Platform

A full-stack platform where **admins**, **project managers** and **developers** manage projects, assign and track tasks, comment, and follow live dashboards. Built for the APPZEON Junior Full Stack Developer assessment.

- **Frontend:** Next.js 14 (App Router), React 18, JavaScript, CSS Modules, Recharts
- **Backend:** Python, FastAPI, SQLAlchemy 2.0, Pydantic v2, JWT
- **Database:** PostgreSQL (local, Docker, or hosted, e.g. Supabase)
- **One command:** `./start.sh` starts everything, `./stop.sh` stops it.

---

## Contents
1. [Features by role](#features-by-role)
2. [Tech stack](#tech-stack)
3. [Prerequisites](#prerequisites)
4. [Environment setup](#environment-setup)
5. [Database](#database)
6. [Run / Stop](#run--stop)
7. [API documentation](#api-documentation)
8. [Database schema](#database-schema)
9. [Indexing decisions](#indexing-decisions)
10. [Security design](#security-design)
11. [Testing](#testing)
12. [Screenshots](#screenshots)
13. [Demo video](#demo-video)
14. [Project structure](#project-structure)
15. [Assumptions and known limitations](#assumptions-and-known-limitations)

---

## Features by role

| Area | Admin | Project Manager | Developer |
|---|---|---|---|
| Users | Register users with any role, change roles, activate/deactivate | – | – |
| Projects | Create, edit, delete; assign a PM; add/remove developers | See **own** projects; edit status/description; add/remove developers | See projects they belong to |
| Tasks | Full CRUD on every task | Create, edit, assign, delete tasks **in own projects**; set priority & deadline; approve or send back reviewed work | See **only assigned** tasks; move Pending ↔ In Progress ↔ In Review; submit for review |
| Comments | Comment on any task | Respond to developers on own projects' tasks | Comment / post progress on assigned tasks |
| Activity | All activity | Activity in own projects | Activity on own tasks |
| Dashboard | Users, projects, tasks, completion %, overdue; status pie, priority bar, project-progress chart, recent activity | Same, scoped to own projects, plus an **Awaiting review** queue with Approve / Send back | Personal stats, completion %, charts, **upcoming deadlines** with overdue highlighted |

Common to everyone: login/registration (public sign-up always creates a **developer**), profile page (edit name, change password), search, filters, sorting and pagination on every list, overdue detection, responsive layout (sidebar becomes a drawer under 768px), loading/empty/error states, and a friendly *"Not found or no access"* page.

## Tech stack

| Layer | Technology |
|---|---|
| Frontend | Next.js 14.2 (App Router), React 18, JavaScript, CSS Modules + design tokens in `globals.css`, axios, Recharts |
| Backend | FastAPI 0.115, Uvicorn, SQLAlchemy 2.0 (sync), Pydantic v2 + pydantic-settings |
| Auth | JWT (HS256, python-jose), bcrypt password hashing (passlib) |
| Database | PostgreSQL 16/17 (psycopg2) |
| Tests | pytest + FastAPI TestClient against in-memory SQLite |
| Tooling | Git, Git Bash / bash scripts, Docker Compose (optional, for Postgres) |

## Prerequisites

| Tool | Version | Notes |
|---|---|---|
| Python | **3.10+** (3.11+ recommended) | `python` or `python3` on PATH |
| Node.js | **18+** (with npm) | |
| PostgreSQL | 16+ | **or** Docker Desktop (uses `docker-compose.yml`), **or** a hosted Postgres such as Supabase |
| Bash | Git Bash on Windows; any bash on Linux/macOS | `start.sh` / `stop.sh` are bash scripts |
| Git | any | |

## Environment setup

```bash
git clone <repo-url> appzeon-pm
cd appzeon-pm
cp .env.example .env      # then edit .env
```

Every variable in `.env.example`:

| Variable | Example | Used by | Purpose |
|---|---|---|---|
| `POSTGRES_USER` | `appzeon` | docker-compose | Username for the bundled Postgres container |
| `POSTGRES_PASSWORD` | `change_me` | docker-compose | Password for the bundled Postgres container |
| `POSTGRES_DB` | `appzeon_pm` | docker-compose | Database name for the bundled Postgres container |
| `DATABASE_URL` | `postgresql+psycopg2://appzeon:change_me@localhost:5432/appzeon_pm` | backend | SQLAlchemy connection string. For Supabase use the **Session pooler** URI and add `?sslmode=require` |
| `JWT_SECRET` | long random string | backend | Signs access tokens. **Must** be changed. Generate one with `python -c "import secrets; print(secrets.token_urlsafe(48))"` |
| `JWT_ALGORITHM` | `HS256` | backend | JWT signing algorithm |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | `60` | backend | Token lifetime; after it, users are signed out |
| `CORS_ORIGINS` | `http://localhost:3000` | backend | Comma-separated browser origins allowed to call the API directly (localhost on any port is also allowed for development) |
| `BACKEND_PORT` | `8000` | start.sh | API port |
| `FRONTEND_PORT` | `3000` | start.sh | Web app port |
| `NEXT_PUBLIC_API_URL` | *(empty)* | frontend | Leave **empty**: the browser calls `/api/*` on the frontend and Next.js proxies it to the backend (no CORS). Set only to call an API on another host directly |
| `BACKEND_URL` | `http://localhost:8000` | frontend (Next.js server) | Where the Next.js proxy forwards `/api/*` |

`.env` is git-ignored; never commit it.

## Database

Pick **one** option and put its connection string in `DATABASE_URL`.

**A. Docker (easiest)**
```bash
docker compose up -d db        # Postgres 16 on localhost:5432 using POSTGRES_* from .env
```
Keep the default `DATABASE_URL` from `.env.example` (matching user, password and database).

**B. Local PostgreSQL**
```sql
-- in psql as a superuser
CREATE USER appzeon WITH PASSWORD 'change_me';
CREATE DATABASE appzeon_pm OWNER appzeon;
```

**C. Hosted (e.g. Supabase):** copy the *Session pooler* URI from *Connect → Connection string*, change `postgresql://` to `postgresql+psycopg2://` and append `?sslmode=require`.

Tables and indexes are created automatically on first start (`Base.metadata.create_all`).

**Demo data** (idempotent, safe to re-run). Either start with `./start.sh --seed`, or after the first `./start.sh` run:
```bash
cd backend
source venv/Scripts/activate      # Windows Git Bash   (Linux/macOS: source venv/bin/activate)
python seed.py
```
This creates 7 users, 4 projects (active / planned / on hold) and 25 tasks across all priorities and statuses (7 overdue), with comments and full activity history.

| Role | Email | Password |
|---|---|---|
| Admin | `admin@appzeon.com` | `Admin@123` |
| Project Manager | `pm1@appzeon.com` | `Pm@12345` |
| Project Manager | `pm2@appzeon.com` | `Pm@12345` |
| Developer | `dev1@appzeon.com` | `Dev@12345` |
| Developer | `dev2@appzeon.com` | `Dev@12345` |
| Developer | `dev3@appzeon.com` | `Dev@12345` |
| Developer | `dev4@appzeon.com` | `Dev@12345` |

The login page also has one-click **Admin / PM / Developer** demo buttons.

## Run / Stop

```bash
./start.sh            # foreground: Ctrl+C stops everything
./start.sh --detach   # background: returns once both services are healthy
./start.sh --seed     # also load demo data first
./stop.sh             # stop everything started by start.sh
```

| Service | URL |
|---|---|
| Web app | http://localhost:3000 |
| REST API | http://localhost:8000/api |
| Swagger UI | http://localhost:8000/docs |
| ReDoc | http://localhost:8000/redoc |

**What `start.sh` does:**
1. Loads `.env`.
2. Checks that:
   - Python 3.10+, Node 18+ and npm are installed;
   - the required variables are set;
   - ports 8000 and 3000 are free;
   - the database is reachable.
3. Creates `backend/venv` and installs pinned requirements. Dependencies are reinstalled only when `requirements.txt` changes, tracked by a hash.
4. Runs `npm ci` if `node_modules` is missing, then builds the frontend. It rebuilds only when the sources or API settings have changed.
5. Starts uvicorn and `next start`, each in its own process group, and writes their PIDs to `.run/*.pid`.
6. Waits for `/health` and `/login`, then prints the URLs.

`stop.sh` stops only the PIDs recorded in `.run/`:
- **Linux/macOS:** it signals each service's whole process group.
- **Windows:** it stops each process tree by its Windows PID.

In both cases it sends SIGTERM first and forces only after 10 seconds. It then deletes the PID files. Running it twice is safe.

Logs: `.run/backend.log` and `.run/frontend.log`.

Running the services manually (for development):
```bash
# backend
cd backend && source venv/Scripts/activate && python -m uvicorn app.main:app --reload --port 8000
# frontend
cd frontend && npm run dev
```

## API documentation

Interactive docs: **http://localhost:8000/docs** (Swagger UI). Click **Authorize** and paste the `access_token` returned by `POST /api/auth/login`.

All list endpoints are paginated with `?page=1&page_size=10` (max 100) and return `{items, total, page, page_size, pages}`. Errors always look like `{"detail": "...", "code": "..."}`; validation errors also include `errors: [{field, message}]`.

| Method | Path | Roles | Notes |
|---|---|---|---|
| GET | `/health` | public | Liveness check |
| **Auth** | | | |
| POST | `/api/auth/register` | public | Always creates a **developer** |
| POST | `/api/auth/login` | public | Returns `access_token`, `token_type`, `user` |
| GET | `/api/auth/me` | any | Current user |
| PATCH | `/api/auth/me` | any | Update name; change password (needs `current_password`) |
| **Users** | | | |
| GET | `/api/users` | admin | Search `q` (name/email), filter `role`, `is_active` |
| POST | `/api/users` | admin | Create user with any role |
| GET | `/api/users/{id}` | admin | |
| PATCH | `/api/users/{id}` | admin | Name, role, is_active (cannot demote/deactivate self) |
| DELETE | `/api/users/{id}` | admin | Soft delete (deactivate) |
| GET | `/api/users/developers` | admin, pm | Active developers; `project_id` limits to project members |
| **Projects** | | | |
| GET | `/api/projects` | any (scoped) | Search `q`, filter `status` |
| POST | `/api/projects` | admin | Optional `manager_id` (must be a PM) and `member_ids` (developers) |
| GET | `/api/projects/{id}` | any (scoped) | Includes manager, members, task counts |
| PUT | `/api/projects/{id}` | admin; pm (own: status/description only) | |
| DELETE | `/api/projects/{id}` | admin | Cascades to tasks, comments, activity |
| PUT | `/api/projects/{id}/manager` | admin | Assign project manager |
| POST | `/api/projects/{id}/members` | admin, owning pm | Add developer |
| DELETE | `/api/projects/{id}/members/{user_id}` | admin, owning pm | Remove developer |
| **Tasks** | | | |
| GET | `/api/tasks` | any (scoped) | `q` (title), `status`, `priority`, `project_id`, `assignee_id`, `overdue=true`, `sort=due_date\|-due_date\|created_at\|-created_at` |
| POST | `/api/tasks` | admin, pm (own projects) | Assignee must be a member of the project |
| GET | `/api/tasks/{id}` | any (scoped) | Includes computed `is_overdue` |
| PUT | `/api/tasks/{id}` | admin, pm | Edit fields, status, assignee |
| PATCH | `/api/tasks/{id}/status` | any (scoped) | Developers: pending / in_progress / in_review only |
| PATCH | `/api/tasks/{id}/assign` | admin, pm | `assignee_id` or `null` |
| DELETE | `/api/tasks/{id}` | admin, pm | |
| **Comments** | | | |
| GET | `/api/tasks/{id}/comments` | any (scoped) | Oldest first |
| POST | `/api/tasks/{id}/comments` | any (scoped) | 1–2000 characters |
| **Activity** | | | |
| GET | `/api/tasks/{id}/activity` | any (scoped) | Newest first, with user |
| GET | `/api/activity/recent` | any (scoped) | `limit` ≤ 50 |
| **Dashboard** | | | |
| GET | `/api/dashboard/stats` | any (scoped) | Counts, completion %, overdue, by status/priority, project progress; admin adds users by role |

"Scoped" means you only ever see records you are entitled to (see [Security design](#security-design)).

## Database schema

| Table | Columns | Constraints |
|---|---|---|
| **users** | id PK, name, email, hashed_password, role (`admin`/`pm`/`developer`), is_active, created_at | email UNIQUE |
| **projects** | id PK, name, description, status (`planned`/`active`/`on_hold`/`completed`), start_date, end_date, manager_id → users, created_at, updated_at | CHECK end_date ≥ start_date; manager ON DELETE SET NULL |
| **project_members** | project_id → projects, user_id → users | composite PK (project_id, user_id); both ON DELETE CASCADE |
| **tasks** | id PK, title, description, project_id → projects, assignee_id → users, priority (`low`/`medium`/`high`/`critical`), status (`pending`/`in_progress`/`in_review`/`completed`), start_date, due_date, created_at, updated_at | CHECK due_date ≥ start_date; project ON DELETE CASCADE; assignee ON DELETE SET NULL |
| **comments** | id PK, task_id → tasks, user_id → users, body, created_at | task ON DELETE CASCADE |
| **activity_logs** | id PK, task_id → tasks, user_id → users, action (`created`/`status_changed`/`assigned`/`updated`/`commented`), old_value, new_value, created_at | task ON DELETE CASCADE |

Enums are native PostgreSQL enum types, so the database itself rejects invalid priorities and statuses. Pydantic validates the same rules at the API boundary.

```mermaid
erDiagram
    USERS ||--o{ PROJECTS : "manages (manager_id)"
    USERS ||--o{ PROJECT_MEMBERS : "is member"
    PROJECTS ||--o{ PROJECT_MEMBERS : "has members"
    PROJECTS ||--o{ TASKS : contains
    USERS ||--o{ TASKS : "assigned (assignee_id)"
    TASKS ||--o{ COMMENTS : has
    USERS ||--o{ COMMENTS : writes
    TASKS ||--o{ ACTIVITY_LOGS : records
    USERS ||--o{ ACTIVITY_LOGS : performs

    USERS { int id PK string name string email UK string hashed_password enum role bool is_active datetime created_at }
    PROJECTS { int id PK string name text description enum status date start_date date end_date int manager_id FK }
    PROJECT_MEMBERS { int project_id PK,FK int user_id PK,FK }
    TASKS { int id PK string title text description int project_id FK int assignee_id FK enum priority enum status date start_date date due_date datetime created_at datetime updated_at }
    COMMENTS { int id PK int task_id FK int user_id FK text body datetime created_at }
    ACTIVITY_LOGS { int id PK int task_id FK int user_id FK string action string old_value string new_value datetime created_at }
```

## Indexing decisions

Each index exists for a specific, frequent query:

| Index | Serves | Why |
|---|---|---|
| `users.email` **UNIQUE** | Login and registration (`WHERE lower(email) = ?`) | Login runs on every sign-in, and the unique constraint stops duplicate accounts even if two sign-ups race |
| `users.role` | Admin user filter, `/users/developers`, users-by-role chart | Small table, but role filters run on several screens |
| `projects.manager_id` | PM scoping: every PM request filters `WHERE manager_id = me`, including the task-scope subquery | The most common filter for PMs; avoids a full scan of projects on every request |
| `projects.status` | Project status filter | Status filter on the projects list |
| `projects.name` | Project search and ordering | Name search and sort |
| `project_members` **composite PK (project_id, user_id)** | "Is this developer a member?" checks (assignment validation), listing members | Stops the same developer being added twice, and doubles as the lookup index |
| `project_members.user_id` | Developer project scope (`members.any(user_id = me)`) | The PK leads with project_id, so this covers the reverse direction |
| `tasks (assignee_id, status)` | Developer task list, dashboard and status filter (`WHERE assignee_id = me [AND status = ?]`) | Developers always filter by assignee; status is the next most common filter, so one composite index covers both |
| `tasks (project_id, status)` | Project progress (completed vs total per project), PM scope (`project_id IN (...)`), project task lists | Progress counts group by project and filter by status |
| `tasks.due_date` | Overdue detection (`due_date < today AND status <> completed`), sort by due date, upcoming deadlines | Range scans and ordering on the date |
| `tasks.title` | Title search and ordering | Helps prefix and equality lookups (see limitations for `ILIKE '%x%'`) |
| `comments (task_id, created_at)` | Comment thread for a task, oldest first | Matches `WHERE task_id = ? ORDER BY created_at`, so no separate sort step |
| `activity_logs (task_id, created_at)` | Task activity timeline, newest first | Same access pattern as comments |

**How unnecessary queries are avoided:**
- **No N+1 queries.** Lists load their relations (manager, members, assignee, project, comment/activity user) with `selectinload`. That is one extra `IN (...)` query per relation, not one per row.
- **Task counts in project lists** come from one grouped query for the whole page (`GROUP BY project_id`), not one per project.
- **The dashboard** runs about 4 aggregate queries in total. All task counters come from a single `SELECT count(*), count(CASE …) …` covering status, priority and overdue. Then there is one project count, one grouped project-progress query, and one users-by-role query for admins.
- **Pagination** counts with `SELECT count(*) FROM (subquery)` and fetches only the requested page with `LIMIT`/`OFFSET`.

## Security design

- **Authentication:**
  - Passwords are hashed with **bcrypt** (passlib) and never returned by the API (no response schema contains `hashed_password`).
  - Login issues a **JWT** (HS256) with `sub`, `role`, `iat` and `exp`. The lifetime is `ACCESS_TOKEN_EXPIRE_MINUTES` and the secret comes from `.env`.
  - Each request decodes the token *and* reloads the user, so deactivated users are locked out immediately.
- **Role-based access control on the backend:**
  - Every protected route depends on `get_current_user`, which returns 401 when the token is missing, invalid or expired.
  - Role restrictions use `require_roles(...)` (403).
  - Hiding buttons in the UI is only a convenience: every rule is enforced in the API.
- **Object-level scoping (stops users reading others' records by changing an ID):**
  - Every project and task lookup goes through `get_project_for_user` / `get_task_for_user`, which add the user's scope to the SQL `WHERE` clause:
    - admin: everything
    - pm: projects where `manager_id = me`, and their tasks
    - developer: tasks where `assignee_id = me`
  - An ID outside that scope returns **404, not 403**, so attackers cannot even confirm the record exists.
  - The same scope applies to lists, comments, activity and dashboard numbers.
  - Covered by automated tests (`test_rbac.py`).
- **Role-limited workflow:**
  - Developers can only move a task between Pending, In Progress and In Review, and cannot reopen a completed task.
  - Only a PM or admin can mark a task Completed (approval), edit it, reassign it or delete it.
  - Assignees must be active developers who are members of the task's project.
- **Registration:** public sign-up always creates a developer, even if the request asks for another role. Only an admin can create PMs or admins.
- **Input validation:** Pydantic models validate email format, password length (8+ characters), title and comment lengths, enum values and date order. The database enforces the same rules with CHECK constraints, enum types and foreign keys.
- **Errors:**
  - Errors are handled in one central place and use consistent status codes (400/401/403/404/409/422/500).
  - Unexpected errors are logged on the server and return a generic 500 without a stack trace.
  - Database conflicts (such as a duplicate email) return 409.
- **Secrets:** all secrets live in `.env`, which git ignores. Startup errors print only the exception type, never the connection string.

## Testing

28 automated backend tests (pytest + FastAPI TestClient) run against an **in-memory SQLite** database, so they never touch real data.

```bash
cd backend
source venv/Scripts/activate        # Linux/macOS: source venv/bin/activate
python -m pytest -v
```

| File | Covers |
|---|---|
| `test_auth.py` | Register (role forced to developer), login success / wrong password (401), missing/invalid token (401), duplicate email (409), invalid input (422), deactivated user locked out |
| `test_rbac.py` | Developer cannot create projects (403), PM cannot manage users (403), **developer cannot read, update or comment on another developer's task by ID (404)**, PM cannot open or add tasks to another PM's project (404), developer cannot delete/reassign |
| `test_projects.py` | Admin full CRUD, end date before start (422), manager must be a PM, PM may only edit status/description, scoped and paginated lists |
| `test_tasks.py` | PM creates and assigns, non-member assignee (400), developer status change writes an activity log, developer cannot complete (403) but PM can, invalid priority (422), overdue filter, search/filter/sort, comments, update/delete |
| `test_dashboard.py` | Every dashboard number matches the records created in the test, per role |

Latest results: [`test_results.txt`](test_results.txt) (**28 passed**).

The repository also includes `backend/smoke_test.sh`, which checks a running server end to end.

## Screenshots

**Login**

![Login](docs/screenshots/01-login.jpg)

**Register**

![Register](docs/screenshots/02-register.jpg)

**Admin dashboard**

![Admin dashboard](docs/screenshots/03-admin-dashboard.jpg)

**Admin dashboard: charts**

![Admin dashboard: charts](docs/screenshots/04-admin-charts.jpg)

**User management (admin)**

![User management (admin)](docs/screenshots/05-users.jpg)

**Projects**

![Projects](docs/screenshots/06-projects.jpg)

**Project detail: members & tasks**

![Project detail: members & tasks](docs/screenshots/07-project-detail.jpg)

**Tasks: search, filters, sort, pagination**

![Tasks: search, filters, sort, pagination](docs/screenshots/08-tasks.jpg)

**Task detail: comments & status actions**

![Task detail: comments & status actions](docs/screenshots/09-task-detail.jpg)

**Task detail: activity history**

![Task detail: activity history](docs/screenshots/10-task-activity.jpg)

**Profile**

![Profile](docs/screenshots/11-profile.jpg)

**Project manager dashboard**

![Project manager dashboard](docs/screenshots/12-pm-dashboard.jpg)

**Developer dashboard**

![Developer dashboard](docs/screenshots/13-dev-dashboard.jpg)

**Developer opening another developer's task → 404 "no access"**

![Developer opening another developer's task → 404 "no access"](docs/screenshots/14-no-access.jpg)

**Mobile: tasks (cards layout)**

![Mobile: tasks (cards layout)](docs/screenshots/15-mobile-tasks.jpg)

**Mobile: navigation drawer**

![Mobile: navigation drawer](docs/screenshots/16-mobile-menu.jpg)

## Demo video

Video: https://drive.google.com/file/d/1bfQOOhAiTQRC6B2UDz0Dd0gkLcgiZF7z/view?usp=sharing

## Project structure

```
.
├── backend/
│   ├── app/
│   │   ├── main.py            # app, CORS, exception handlers, routers
│   │   ├── config.py          # settings from .env
│   │   ├── database.py        # engine, session, Base, get_db
│   │   ├── models.py          # SQLAlchemy models, enums, indexes
│   │   ├── schemas.py         # Pydantic request/response models
│   │   ├── security.py        # bcrypt + JWT
│   │   ├── deps.py            # auth, require_roles, object scoping, pagination
│   │   ├── exceptions.py      # centralized error handling
│   │   └── routers/           # auth, users, projects, tasks, comments, activity, dashboard
│   ├── tests/                 # pytest suite
│   ├── seed.py                # demo data
│   └── requirements.txt       # pinned
├── frontend/
│   ├── app/                   # pages (App Router); (app)/ holds authenticated pages
│   ├── components/            # reusable UI components (+ .module.css)
│   ├── context/AuthContext.js
│   ├── lib/                   # api client, formatting, useAsync
│   └── next.config.mjs        # /api proxy to the backend
├── docs/screenshots/
├── start.sh / stop.sh
├── docker-compose.yml         # optional Postgres
├── .env.example
└── test_results.txt
```

## Assumptions and known limitations

**Assumptions**
- A developer "belongs" to a project through `project_members`. Tasks can only be assigned to members, and developers see projects they are a member of or have tasks in.
- Users are deactivated, never hard-deleted, so comments and activity history stay intact.
- When a PM's role is changed, their projects must be reassigned first.
- The PM review flow: a developer submits (In Review), then the PM approves (Completed) or sends it back (In Progress).

**Known limitations**
- **Token storage:** the JWT is kept in `localStorage`, which is simple but exposed to XSS. An httpOnly cookie with CSRF protection would be stronger. There are no refresh tokens; users sign in again after expiry.
- **Route protection:** frontend checks run in the browser. All authorization is enforced by the API, so a bypassed UI check exposes no data.
- **Schema changes:** tables are created with `create_all`. A production setup would use Alembic migrations.
- **Tests:** they use SQLite for speed, so PostgreSQL-specific behaviour (native enums, CHECK constraints) is covered by the manual and smoke tests rather than pytest.
- **Title search:** it uses `ILIKE '%term%'`, which a normal B-tree index cannot fully speed up. A `pg_trgm` GIN index would at larger scale.
- **Not included:** login rate limiting, email verification and password reset.
- **Windows:** if Windows *Smart App Control* blocks Next.js's native compiler, the bundled `@next/swc-wasm-nodejs` fallback is used automatically. Build is slower, behaviour is the same.
- **Supabase:** free-tier projects pause after a week of inactivity. Resume the project in the dashboard, or use the Docker option.
