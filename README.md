# Adstra CRM — Lead Management System

A full-stack **Lead Management System** built with **Django REST Framework**, **React.js**, and **PostgreSQL** for the **Adstra Digital Python Developer Intern** assessment.

It enables marketing and sales teams to capture enquiries, enforce role-based access (**Admin** vs. **Sales Executive**), track status change activity history, schedule follow-ups with overdue alerts, bulk import/export CSV files with row-level validation, and visualize pipeline analytics with interactive charts.

---

## Tech Stack

| Layer | Technologies |
| --- | --- |
| **Backend** | Python 3.13, Django 6, Django REST Framework, DRF Token Authentication, `django-cors-headers`, `psycopg2-binary`, `python-dotenv`, Gunicorn (Docker) |
| **Database** | PostgreSQL 16 (primary, configured via `.env`), optional `USE_SQLITE=True` switch strictly for temporary local testing |
| **Frontend** | React 18, Vite, React Router 6, Axios, Recharts, Lucide Icons, custom responsive SaaS CSS |
| **DevOps (Bonus)** | Docker & Docker Compose (`postgres`, `backend`, `frontend` via Nginx reverse proxy) |

---

## Main Features

### Core Backend & APIs
- **Complete Lead CRUD**: `name`, `email`, `phone`, `source` (`Website`, `Social Media`, `Referral`), `status` (`New`, `Contacted`, `Converted`, `Lost`), `assigned_to`, `created_by`, `created_at`, `updated_at`.
- **Strict Validation**: Email format validation, phone number validation (7–15 digits allowing optional leading `+`, spaces, hyphens, parentheses), and **case-insensitive duplicate email prevention** enforced in both serializer validation and a PostgreSQL-compatible `UniqueConstraint(Lower('email'))`.
- **Search, Filtering & Pagination**: Case-insensitive search by name or email (`?search=`), filter by `status`, `source`, `assigned_to`, or overdue follow-ups (`?overdue=true`), plus server-side pagination (`?page=`, `?page_size=`).
- **Token Authentication**: Login accepts **username or email + password** and returns a DRF token. Logout deletes the token server-side. Every lead, follow-up, dashboard, and user API requires authentication.

### Role-Based Access Control (RBAC)
- **Admin**: View all leads, create/edit/delete leads, assign or reassign leads to any active user, import/export CSV, view organization-wide dashboard metrics, and list users for assignment.
- **Sales Executive**: View only their assigned leads, edit details and update status on assigned leads, add/manage follow-ups, export their filtered leads, and view dashboard stats scoped to their assigned leads. Cannot create leads (`403`), delete leads (`403`), reassign leads (`400`), import CSV (`403`), or view other executives' leads (`404`).

### Advanced Features
- **Activity History (`LeadActivity`)**: Automatically records lead creation and every status change (previous status, new status, user, note, timestamp) via API **and** Django Admin.
- **Follow-Up Management (`FollowUp`)**: Add follow-up notes and target dates, mark completed, delete, and highlight overdue incomplete follow-ups automatically (`is_overdue`).
- **CSV Import & Export**:
  - **Import** (Admin only) validates file type/size/headers/rows, reports **imported**, **duplicate** (both existing DB rows and duplicates within the same file), and **invalid** rows with row numbers and reasons.
  - **Export** honors currently active filters (`search`, `status`, `source`, `overdue`) and user role, with CSV formula-injection neutralization.
- **Dashboard Analytics**: Total leads, status breakdown, source breakdown, conversion rate (`Converted / Total × 100`), overdue follow-up count, upcoming reminders, and recent activities — visualized using **Recharts** (BarChart & Donut PieChart).

### Frontend CRM UI
- Clean commercial SaaS CRM aesthetic (white cards, light-grey canvas, blue primary actions, responsive sidebar + mobile drawer).
- **Pages**: Login Page, Dashboard Page, Lead Management Page (search/filters/pagination/inline status change/CSV import & export), Add/Edit Lead Page (Admin-only assignment dropdown), and Lead Details Page (Follow-ups & Activity History tabs).
- Complete **loading**, **empty**, and **error** states across every view, plus toast notifications and delete confirmation dialogs.

---

## Screenshots

> Add screenshots of your running application to `docs/screenshots/` before final submission.

| Page | Preview |
| --- | --- |
| **Login Page** | `![Login Page](docs/screenshots/login.png)` |
| **Dashboard & Charts** | `![Dashboard](docs/screenshots/dashboard.png)` |
| **Leads Table & Filters** | `![Leads Table](docs/screenshots/leads-table.png)` |
| **Lead Details (Follow-ups & Activity)** | `![Lead Details](docs/screenshots/lead-details.png)` |
| **CSV Import Report** | `![CSV Import](docs/screenshots/csv-import.png)` |

---

## Project Folder Structure

```text
LeadManagement/
├── backend/                 # Django project config (settings, urls, wsgi, asgi)
├── leads/                   # Core Django app
│   ├── management/commands/ # seed_demo_data command (no hardcoded passwords)
│   ├── migrations/          # Initial schema migration (0001_initial.py)
│   ├── admin.py             # Custom UserAdmin with CRM Role inline
│   ├── models.py            # UserProfile, Lead, LeadActivity, FollowUp
│   ├── pagination.py        # Custom DRF pagination with metadata
│   ├── permissions.py       # IsAdminRole, IsAdminOrAssignedExecutive
│   ├── serializers.py       # Validation & nested representations
│   ├── signals.py           # Auto-creates UserProfile on User creation
│   ├── tests.py             # DRF API test suite (17 tests)
│   ├── urls.py              # API route registration
│   ├── validators.py        # Email, phone, and CSV sanitization helpers
│   └── views.py             # Auth, Dashboard, LeadViewSet, FollowUps
├── frontend/                # React + Vite SPA
│   ├── src/
│   │   ├── components/      # Layout, Badges, StatCard, StateViews, Modals
│   │   ├── context/         # AuthContext, ToastContext
│   │   ├── pages/           # Login, Dashboard, Leads, Add/Edit Lead, Detail
│   │   ├── services/api.js  # Axios client + Token interceptor
│   │   ├── utils/format.js  # Date & initials helpers
│   │   ├── App.jsx
│   │   ├── index.css
│   │   └── main.jsx
│   ├── Dockerfile           # Multi-stage Vite build -> Nginx container
│   ├── nginx.conf           # SPA routing + /api & /admin reverse proxy
│   ├── package.json
│   └── vite.config.js
├── .dockerignore
├── .env.example             # Environment variable template (PostgreSQL default)
├── .gitignore               # Excludes .env, *.sqlite3, venv, node_modules, dumps
├── docker-compose.yml       # Full-stack Compose (postgres + backend + frontend)
├── docker-entrypoint.sh     # Runs migrate then starts Gunicorn
├── Dockerfile.backend       # Python 3.13 Django + Gunicorn image
├── manage.py
├── requirements.txt
└── README.md
```

---

## Prerequisites

- **Python** 3.11+ (tested on Python 3.13)
- **Node.js** 18+ and `npm`
- **PostgreSQL** 14+ *(or Docker Desktop to run PostgreSQL via Compose)*
- **Git** (for cloning and pushing to GitHub)

---

## Local Setup Instructions

### 1. Backend Setup

```powershell
# Create and activate virtual environment (skip if venv already exists)
python -m venv venv
.\venv\Scripts\activate

# Install Python dependencies
pip install -r requirements.txt
```

### 2. Configure Environment Variables

Copy `.env.example` to `.env`:

```powershell
Copy-Item .env.example .env
```

Generate a strong `DJANGO_SECRET_KEY`:

```powershell
.\venv\Scripts\python.exe -c "import secrets; print(secrets.token_urlsafe(50))"
```

Paste it into `.env` under `DJANGO_SECRET_KEY`. **Never commit `.env` to Git.**

### 3. Configure PostgreSQL

**Option A — Local PostgreSQL (Windows)**
1. Download & install PostgreSQL 16 from https://www.postgresql.org/download/windows/ (include pgAdmin and Command Line Tools).
2. Set a password for the `postgres` superuser and keep port `5432`.
3. Create the database in pgAdmin or `psql`:
   ```sql
   CREATE DATABASE lead_management_db;
   ```
4. Update `.env`:
   ```env
   DB_ENGINE=postgresql
   DB_NAME=lead_management_db
   DB_USER=postgres
   DB_PASSWORD=<your_postgres_password>
   DB_HOST=127.0.0.1
   DB_PORT=5432
   USE_SQLITE=False
   ```

**Option B — Docker PostgreSQL only**
```powershell
docker compose up -d postgres
```

> **Temporary fallback:** If PostgreSQL is not installed yet, set `USE_SQLITE=True` in `.env` for local testing, then switch back to `USE_SQLITE=False` once PostgreSQL is ready.

### 4. Apply Migrations & (Optional) Transfer Existing SQLite Data

For a **fresh PostgreSQL database**:
```powershell
.\venv\Scripts\python.exe manage.py migrate
.\venv\Scripts\python.exe manage.py createsuperuser
```

To **preserve existing local SQLite data** when switching to PostgreSQL (while `USE_SQLITE=True`):
```powershell
# 1. Export data from SQLite (backup_*.json is gitignored)
.\venv\Scripts\python.exe manage.py dumpdata auth.User leads.UserProfile leads.Lead leads.LeadActivity leads.FollowUp --indent 2 -o backup_data.json

# 2. Switch USE_SQLITE=False in .env (with your PostgreSQL credentials)

# 3. Apply migrations on PostgreSQL and load the backup
.\venv\Scripts\python.exe manage.py migrate
.\venv\Scripts\python.exe manage.py loaddata backup_data.json
```
*(Keep `db.sqlite3` until you verify all users, leads, activities, and follow-ups appear properly in PostgreSQL, and delete `backup_data.json` afterwards.)*

### 5. Demo Login Setup (Safe — No Hardcoded Passwords)

To populate sample Admin & Sales Executive accounts plus 14 sample leads, activity logs, and follow-ups (including overdue ones):

```powershell
.\venv\Scripts\python.exe manage.py seed_demo_data
```

The command reads optional passwords from `DEMO_ADMIN_PASSWORD`, `DEMO_EXEC1_PASSWORD`, and `DEMO_EXEC2_PASSWORD` environment variables, or generates strong random passwords and prints them **once** in the terminal:
- Admin user: `admin_demo` (`admin@adstracrm.local`)
- Sales Executive 1: `priya_sales` (`priya@adstracrm.local`)
- Sales Executive 2: `rohan_sales` (`rohan@adstracrm.local`)

To create additional users or change roles, visit **Django Admin** (`http://127.0.0.1:8000/admin/`) → **Users** → select user → **CRM Role** (`Admin` or `Sales Executive`).

### 6. Run the Application Locally

**Terminal 1 — Django Backend:**
```powershell
.\venv\Scripts\python.exe manage.py runserver 127.0.0.1:8000
```

**Terminal 2 — React Frontend:**
```powershell
npm.cmd install --prefix frontend
npm.cmd run dev --prefix frontend -- --host 127.0.0.1 --port 5173
```

Open in Chrome:
- **React CRM App**: http://127.0.0.1:5173/login
- **Django Admin**: http://127.0.0.1:8000/admin/
- **API Health Check**: http://127.0.0.1:8000/

---

## Full-Stack Docker Setup (Bonus)

If Docker Desktop is installed, run the entire stack (**PostgreSQL 16 + Django/Gunicorn + React/Nginx**) with one command:

```powershell
# Ensure .env exists with DJANGO_SECRET_KEY and DB_PASSWORD set
docker compose up --build -d

# Create an admin user or seed demo data
docker compose exec backend python manage.py createsuperuser
# or:
docker compose exec backend python manage.py seed_demo_data
```

Open http://localhost:5173 (Nginx serves the React build and proxies `/api/` and `/admin/` to the Django container).

---

## Authentication Details

- Uses **DRF Token Authentication** (`rest_framework.authtoken`).
- Send `POST /api/auth/login/` with `{"username": "<username-or-email>", "password": "<password>"}`.
- Include the returned token on every subsequent API request:
  ```http
  Authorization: Token <your-token>
  ```
- React stores the token in `localStorage` under `adstra_crm_token` and attaches it automatically via an Axios request interceptor (`frontend/src/services/api.js`).
- Logging out calls `POST /api/auth/logout/`, which **deletes the token server-side** and clears `localStorage`.

---

## Complete API Endpoint Reference

| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| `GET` | `/` | Public | API health check |
| `POST` | `/api/auth/login/` | Public | Login with username or email + password; returns `{ token, user }` |
| `POST` | `/api/auth/logout/` | Auth | Revokes current token |
| `GET` | `/api/auth/me/` | Auth | Returns logged-in user details & CRM role |
| `GET` | `/api/users/` | Admin | Lists active users for lead assignment dropdown |
| `GET` | `/api/dashboard/stats/` | Auth | Totals, status/source counts, conversion rate, overdue reminders, recent activities (role-scoped) |
| `GET` | `/api/leads/` | Auth | List leads (`?search=`, `?status=`, `?source=`, `?assigned_to=`, `?overdue=true`, `?page=`, `?page_size=`) |
| `POST` | `/api/leads/` | Admin | Create a new lead |
| `GET` | `/api/leads/<id>/` | Admin / Assignee | Full lead details including `activities` and `follow_ups` |
| `PUT` / `PATCH` | `/api/leads/<id>/` | Admin / Assignee | Update lead (status change auto-logs activity; only Admin can assign/reassign) |
| `DELETE` | `/api/leads/<id>/` | Admin | Delete lead |
| `PATCH` | `/api/leads/<id>/status/` | Admin / Assignee | Quick status update with automatic `LeadActivity` record |
| `GET` | `/api/leads/<id>/activities/` | Admin / Assignee | Status change activity history for a lead |
| `GET` / `POST` | `/api/leads/<id>/follow-ups/` | Admin / Assignee | List or add follow-up note and target date |
| `PATCH` / `DELETE` | `/api/follow-ups/<id>/` | Admin / Assignee | Toggle completion, edit, or delete a follow-up |
| `POST` | `/api/leads/import-csv/` | Admin | Multipart CSV upload (`file` field); returns row-by-row report |
| `GET` | `/api/leads/export-csv/` | Auth | Downloads filtered CSV honoring active query params & role |

---

## Running API Tests

```powershell
.\venv\Scripts\python.exe manage.py test leads -v 2
```

Tests verify:
- Unauthenticated access rejection (`401`)
- Login by username and email, wrong password error, and logout token revocation
- Admin full CRUD & automatic activity logging
- Admin lead reassignment updating visibility between executives
- Sales Executive isolation (`403` on create/delete/reassign/CSV import/user list, `404` on other executives' leads)
- Case-insensitive duplicate email validation (and self-update allowed)
- Invalid email and phone validation
- Search (name & email), status/source/overdue filters, and pagination metadata
- Follow-up creation, `is_overdue` flag, and completion clearing overdue status
- CSV import (valid, duplicate DB, duplicate in-file, invalid rows, and missing/invalid file handling)
- CSV export respecting combined filters and user roles
- Dashboard stats, conversion rate, and role scoping

---

## GitHub Submission Steps

1. Install Git from https://git-scm.com/download/win (or `winget install --id Git.Git -e`).
2. Confirm `.env`, `db.sqlite3`, `venv/`, `frontend/node_modules/`, and `backup_*.json` are excluded by `.gitignore`.
3. Initialize and commit:
   ```powershell
   git init
   git branch -M main
   git status
   git add .
   git commit -m "feat: complete Django DRF + React Lead Management System"
   ```
4. Create a new empty repository on GitHub, then push:
   ```powershell
   git remote add origin https://github.com/<your-username>/<repo-name>.git
   git push -u origin main
   ```

---

## Interview Discussion Guide

### 1. How does a request travel from a React button click to the database and back?
Clicking a button (e.g., **Create Lead**) validates form inputs in React and calls a helper in `frontend/src/services/api.js` using **Axios**. The Axios interceptor automatically attaches `Authorization: Token <key>`. Django routes `/api/leads/` to `LeadViewSet`, checks authentication and role permissions (`permissions.py`), validates fields via `LeadSerializer` (email, phone, case-insensitive duplicate check), writes to the database via Django ORM (and creates a `LeadActivity` record), and returns JSON. Axios resolves the response and React updates UI state with a toast notification.

### 2. How does your authentication work, and where did you store the token?
We use **DRF Token Authentication**. `/api/auth/login/` verifies the hashed password with `authenticate()`, creates/fetches a token in the `authtoken_token` table, and returns it with the user's CRM role. React stores the token in `localStorage` (`adstra_crm_token`) and sends `Authorization: Token <key>` on every request. On page refresh, `AuthContext` validates the token via `/api/auth/me/`. On logout, `/api/auth/logout/` deletes the token from the database and clears `localStorage`.

### 3. What would you improve with one more day?
- Move authentication tokens into `HttpOnly` + `Secure` cookies for stronger XSS protection.
- Add **Celery + Redis** scheduled email/WhatsApp reminders for overdue follow-ups.
- Add column sorting, bulk actions, and saved filter views.
- Add automated React tests (Vitest + React Testing Library) and GitHub Actions CI.
