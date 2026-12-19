# EduGen Faculty API — Backend Foundation (Module B1)

Production-ready backend architecture for **EduGen Faculty: AI-Powered Academic Content Assessment and Question Generation System**.

This module establishes the core backend infrastructure that powers future domain modules (B2–B17), including faculty authentication, institutional verification, course management, Bloom-aligned question generation, assessment drafting, and PDF exports.

---

## 1. Architecture Overview

- **Framework**: FastAPI (high-performance Python asynchronous REST API)
- **Database ORM**: SQLAlchemy 2.x (with modern `Mapped` and `mapped_column` type annotations)
- **Database**: PostgreSQL (driver: `psycopg` 3.x)
- **Database Migrations**: Alembic
- **Data Validation & Schemas**: Pydantic v2 & `pydantic-settings`
- **Application Server**: Uvicorn ASGI
- **Testing**: pytest & FastAPI TestClient (HTTPX)
- **API Standards**: RESTful, OpenAPI 3.1 (`/docs` and `/redoc`), `/api/v1` version prefix

---

## 2. Directory Structure

```
backend/
├── app/
│   ├── __init__.py           # Application package definition
│   ├── main.py               # FastAPI entry point, lifespan, CORS, and centralized error handling
│   ├── core/
│   │   ├── __init__.py
│   │   ├── config.py         # Pydantic v2 BaseSettings configuration (.env loader)
│   │   └── database.py       # SQLAlchemy 2.x engine, connection pool, and sessionmaker
│   ├── api/
│   │   ├── __init__.py
│   │   ├── router.py         # Centralized /api/v1 router aggregation point
│   │   └── v1/
│   │       ├── __init__.py
│   │       └── endpoints/
│   │           ├── __init__.py
│   │           └── health.py # Public health (/health) and DB connectivity (/health/db) checks
│   ├── models/
│   │   ├── __init__.py
│   │   └── base.py           # BaseModel with UUID primary key, timezone-aware UTC timestamps
│   ├── schemas/
│   │   ├── __init__.py
│   │   ├── common.py         # ApiResponse[T] (matches React frontend client), pagination envelopes
│   │   └── health.py         # Health check response schemas
│   ├── services/
│   │   └── __init__.py       # Modular business logic domain layer (prepared for B2–B14)
│   └── dependencies/
│       ├── __init__.py
│       └── database.py       # get_db SQLAlchemy session dependency
├── alembic/
│   ├── env.py                # Alembic migration runner (connected to app settings & Base.metadata)
│   ├── script.py.mako        # Migration template
│   └── versions/             # Migration revisions directory
├── tests/
│   ├── __init__.py
│   ├── conftest.py           # pytest fixtures and isolated test engine
│   ├── test_main.py          # Root endpoint, 404 handler, CORS, and OpenAPI docs tests
│   ├── test_health.py        # Health endpoint and /api/v1 prefix enforcement tests
│   ├── test_config.py        # Settings parsing and environment detection tests
│   └── test_database.py      # Session dependency and BaseModel inheritance tests
├── alembic.ini               # Alembic configuration file
├── requirements.txt          # Python dependencies
├── .env.example              # Sample environment configuration file
└── README.md                 # Backend documentation
```

---

## 3. Prerequisites

- **Python**: `Python 3.10+` (or `Python 3.11+`)
- **PostgreSQL**: `PostgreSQL 14+` or `15+`
- **pip** or **uv** / **poetry**

---

## 4. Setup & Installation

### Step 1: Create and Activate a Virtual Environment

```bash
cd backend
python3 -m venv .venv

# On Linux / macOS:
source .venv/bin/activate

# On Windows:
.venv\Scripts\activate
```

### Step 2: Install Dependencies

```bash
pip install -r requirements.txt
```

### Step 3: Configure Environment Variables

Copy `.env.example` to `.env`:

```bash
cp .env.example .env
```

Review and adjust variables in `.env`:

```env
APP_NAME="EduGen Faculty API"
APP_ENV=development
DEBUG=true
VERSION="1.0.0"
API_V1_PREFIX="/api/v1"

HOST="0.0.0.0"
PORT=8000

# PostgreSQL Database Connection String
DATABASE_URL=postgresql+psycopg://postgres:postgres@localhost:5432/edugen
DB_ECHO=false
DB_POOL_SIZE=10

# Security (Ready for Module B2)
SECRET_KEY=change-this-in-development-to-a-secure-secret-key-32-chars-minimum
JWT_ALGORITHM=HS256
ACCESS_TOKEN_EXPIRE_MINUTES=60

# Frontend CORS Origins
CORS_ORIGINS=http://localhost:5173,http://localhost:3000
```

---

## 5. Database Migrations (Alembic)

To apply migrations to your PostgreSQL database:

```bash
# Upgrade database to latest revision
alembic upgrade head

# Generate a new auto-detected migration after adding models
alembic revision --autogenerate -m "create_initial_schema"

# Check migration history
alembic history
```

---

## 6. Running the Development Server

Start the Uvicorn ASGI server with automatic reload:

```bash
uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```

---

## 7. Interactive API Documentation

Once the server is running, explore the live OpenAPI documentation in your browser:

- **Swagger UI**: [http://localhost:8000/docs](http://localhost:8000/docs)
- **ReDoc**: [http://localhost:8000/redoc](http://localhost:8000/redoc)
- **OpenAPI JSON**: [http://localhost:8000/openapi.json](http://localhost:8000/openapi.json)

---

## 8. Available Endpoints in B1–B6

| Module | Method | Path | Description | Public |
| :--- | :--- | :--- | :--- | :--- |
| **B1** | `GET` | `/` | API Root Metadata & documentation links | Yes |
| **B1** | `GET` | `/api/v1/health` | Service operational health check | Yes |
| **B1** | `GET` | `/api/v1/health/db` | Database connectivity verification check | Yes |
| **B2** | `POST` | `/api/v1/auth/register` | Faculty Registration | Yes |
| **B2** | `POST` | `/api/v1/auth/login` | Faculty Authentication & Token Issuance | Yes |
| **B3** | `GET` | `/api/v1/faculty/profile` | Faculty Profile Management | No (Bearer) |
| **B4** | `GET/POST`| `/api/v1/courses` | Faculty Course CRUD | No (Bearer) |
| **B5** | `*` | `/api/v1/courses/{id}/units` | Course Syllabus Structure & Outcomes | No (Bearer) |
| **B6** | `POST` | `/api/v1/source-documents` | Upload PDF Source Document | No (Bearer) |
| **B6** | `GET` | `/api/v1/source-documents` | List Faculty Source Documents (Filters & Pagination) | No (Bearer) |
| **B6** | `GET` | `/api/v1/source-documents/{id}` | Get Source Document Metadata | No (Bearer) |
| **B6** | `GET` | `/api/v1/source-documents/{id}/download` | Stream/Download Stored PDF File | No (Bearer) |
| **B6** | `PATCH`| `/api/v1/source-documents/{id}` | Update Document Metadata | No (Bearer) |
| **B6** | `PUT` | `/api/v1/source-documents/{id}/file` | Replace Stored PDF File Safely | No (Bearer) |
| **B6** | `DELETE`| `/api/v1/source-documents/{id}` | Delete Document & Remove Stored File | No (Bearer) |
| **B7** | `POST` | `/api/v1/contents` | Create Academic Content (MCQ, Assessment, Activity, Material) | No (Bearer) |
| **B7** | `GET` | `/api/v1/contents` | List Faculty Content (Filters, Search & Pagination) | No (Bearer) |
| **B7** | `GET` | `/api/v1/contents/{id}` | Get Complete Content Item & Generation Config | No (Bearer) |
| **B7** | `PATCH`| `/api/v1/contents/{id}` | Update Content Metadata & Payload | No (Bearer) |
| **B7** | `PATCH`| `/api/v1/contents/{id}/approve` | Approve Content Item | No (Bearer) |
| **B7** | `POST` | `/api/v1/contents/{id}/duplicate` | Duplicate Content Item as Draft Clone | No (Bearer) |
| **B7** | `DELETE`| `/api/v1/contents/{id}` | Delete Content Item & Association Mappings | No (Bearer) |

---

## 9. Module B6: Source Documents & PDF Management

### Architecture & Storage Abstraction
Module B6 provides the backend foundation for faculty-owned academic source documents (PDFs). Document metadata is persisted in the PostgreSQL `source_documents` table, while physical binary data is managed by an abstracted `StorageService` (`BaseStorageService` with a default `LocalFileSystemStorageService` adapter and future cloud/Supabase adapter support).

- **Upload & Validation**: Enforces `.pdf` extension, `application/pdf` MIME type, magic byte verification (`%PDF-`), and a configurable maximum file size limit (`MAX_SOURCE_DOCUMENT_SIZE_MB`, default 20MB).
- **Security & Ownership**: Every operation is scoped to the authenticated faculty member. Course associations verify that the target course is owned by the uploading faculty. Cross-faculty operations return 404.
- **Storage Transaction Safety**: File writing and database transaction rollbacks are coordinated to avoid orphaned files or broken references.
- **Replacement**: Replacing a PDF validates the new file and writes it to storage before updating database checksums and removing the previous file.
- **Future Integration Notice**: B6 stores source documents. B13 will later process documents for RAG, and B14 will handle generated output PDF exports. B6 does not execute any LLM or AI generation calls.

---

## 10. Module B7: Content Database & CRUD

### Architecture & Persistence
Module B7 establishes the persistence layer for academic content items previously managed in mock/localStorage structures. Content items belong strictly to the authenticated faculty and an associated course:

- **Supported Content Types**: `mcq`, `assessment`, `activity`, and `learning_material`.
- **Lifecycle Statuses**: `draft`, `generated`, and `approved`.
- **Flexible JSON Payload**: Uses `content_data` and `generation_config` JSON fields for storing questions, rubrics, activity items, and sections, paving the path for B8 specialized models.
- **Relational Associations**:
  - `content_course_outcomes`: Many-to-many relationship with `course_outcomes`.
  - `content_units` and `content_topics`: Multi-unit/topic coverage mappings.
  - `content_source_documents`: Association with B6 PDF source documents.
- **Hierarchical Validation**: Enforces that referenced units, topics, and course outcomes strictly belong to the specified course and the authenticated faculty. Cross-course and cross-faculty operations return `404` or `422`.
- **CRUD Operations**: Complete creation, listing with rich filtering (by course, status, type, difficulty, Bloom level, unit, topic, and text search), retrieval, patching, drafting, approving, duplicating (`{title} — Copy`), and atomic deletion.
- **Future Modules**: B8 will introduce specialized content-type models and workflows, B9 will synchronize question/answer keys, B10 will implement version history, and B12 will implement AI generation. B7 does not execute any AI or LLM generation.

---

## 9. Running Tests

Execute the automated test suite using `pytest`:

```bash
pytest
```

To run with coverage:

```bash
pytest -v --tb=short
```

---

## 10. Frontend Integration Architecture

The existing React frontend at `/src` contains a backend-ready HTTP client in `src/api/client.ts` and centralized endpoint definitions in `src/api/endpoints.ts`.

The `ApiResponse[T]` schema defined in `backend/app/schemas/common.py` is 100% compatible with the frontend client:

```json
{
  "success": true,
  "data": { ... },
  "message": "Operation successful",
  "timestamp": "2026-09-25T11:00:00.000Z"
}
```

In future modules (B15), frontend mock services will switch to real API calls seamlessly without any UI rewrite.
