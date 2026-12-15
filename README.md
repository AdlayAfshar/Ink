# Ink

A vocabulary app for English learners: look up a word's meaning and pronunciation. Saving words to a personal glossary works through the API; the glossary UI and review are next.

[Live demo](https://ink-frontend-850771094851.europe-west2.run.app) · [API docs](https://ink-api-850771094851.europe-west2.run.app/docs) · [![Tests](https://github.com/AdlayAfshar/Ink/actions/workflows/test.yml/badge.svg)](https://github.com/AdlayAfshar/Ink/actions/workflows/test.yml)

![Ink showing the dictionary entry for "hello"](docs/images/demo.png)

**Stack:** Python, FastAPI, PostgreSQL, SQLAlchemy, Alembic, React, TypeScript, Docker, GitHub Actions, Cloud Run

## What's interesting here

- **Provider abstraction with fallback.** Lookups go to Free Dictionary first and fall back to Merriam-Webster when it fails, both behind one interface ([`providers/`](backend/app/modules/dictionary/providers), [`service.py`](backend/app/modules/dictionary/service.py), [ADR 0004](docs/architecture-decisions/0004-use-provider-abstraction-for-dictionary-sources.md)).
- **Database-backed lookup cache.** A resolved word is normalized and stored in PostgreSQL, so repeat lookups skip the external API. Shared dictionary data is kept separate from user data ([ADR 0003](docs/architecture-decisions/0003-separate-global-dictionary-data-from-user-data.md), [database schema](docs/database-schema.md)).
- **CI against real PostgreSQL.** Tests run against a Postgres 16 service container, not SQLite ([`test.yml`](.github/workflows/test.yml)).
- **Continuous deployment to Cloud Run with a migration job.** Each push to `main` tests, builds the image, runs Alembic migrations as a Cloud Run job, deploys, then checks `/health` and a real word lookup ([`deploy-backend.yml`](.github/workflows/deploy-backend.yml)). Frontend changes build and deploy on their own workflow ([`deploy-frontend.yml`](.github/workflows/deploy-frontend.yml), [Operations Guide](docs/operations.md)).
- **Decisions written down.** Architecture decision records for the framework, database, data split, provider design and hosting ([`docs/architecture-decisions/`](docs/architecture-decisions)).

## Status and roadmap

Works today:

- Word lookup with definitions, examples, synonyms, antonyms, phonetics and audio where the provider has it
- Lookup cache in PostgreSQL, with Merriam-Webster fallback
- Accounts: register, log in and log out in the frontend (JWT), with protected pages and a redirect to login when the session expires
- Glossary API: save words with a chosen definition and context sentence, list and search them, set learning status, add and delete notes. The frontend does not use it yet.
- Frontend on Cloud Run; backend on Cloud Run with Cloud SQL and Secret Manager; CI and backend CD

Next:

- Saved words: glossary UI
- Tags on saved words
- Spaced-repetition review

The full endpoint plan is in [docs/api-design.md](docs/api-design.md).

## Running locally

### Backend

Requirements:

- Python 3.11+. Python 3.11.x is recommended for local development via `.python-version`; Docker and CI should use Python 3.11.x for consistency.
- `pip`

This project uses `pyproject.toml` with standard `pip` editable installs. Poetry is not part of the supported workflow.

Create and activate a virtual environment:

```bash
python -m venv .venv
source .venv/bin/activate
```

Install runtime and development dependencies:

```bash
python -m pip install --upgrade pip
python -m pip install -e ".[dev]"
```

Run the API:

```bash
python -m uvicorn backend.app.main:app --reload
```

Health check:

```bash
curl http://127.0.0.1:8000/health
```

Verify form parsing support for the login route:

```bash
python -c "import multipart; print('python-multipart installed')"
```

### Frontend

Requirements:

- Node.js
- npm

Install frontend dependencies:

```bash
cd frontend
npm install
```

Create a `frontend/.env` file with the backend API URL:

```env
VITE_API_BASE_URL=http://localhost:8000
```

Run the frontend:

```bash
npm run dev
```

The frontend is available at:

```text
http://localhost:5173
```

Build the frontend:

```bash
npm run build
```

Run the frontend linter:

```bash
npm run lint
```

### Frontend and backend together

Start the backend from the repository root:

```bash
python -m uvicorn backend.app.main:app --reload
```

In a separate terminal, start the frontend:

```bash
cd frontend
npm run dev
```

The local services are available at:

```text
Frontend: http://localhost:5173
Backend:  http://localhost:8000
```

The frontend sends dictionary lookup requests to the backend using the API URL configured by `VITE_API_BASE_URL`.

### Backend with Docker

Build the backend Docker image:

```bash
docker build -t ink-api .
```

### Frontend with Docker

Build the frontend image with the backend API URL:

```bash
docker build \
  --platform linux/amd64 \
  --build-arg VITE_API_BASE_URL=http://localhost:8000 \
  -t ink-frontend \
  ./frontend
```

Run the frontend container:

```bash
docker run --rm \
  -p 8080:8080 \
  ink-frontend
```

The containerized frontend is then available at:

```text
http://localhost:8080
```

## Testing

Backend tests use pytest and need a local PostgreSQL database named `ink_test` (`createdb ink_test`). Set `TEST_DATABASE_URL` to use a different one.

```bash
python -m pytest
```

Backend lint and formatting use [ruff](https://docs.astral.sh/ruff/) (installed with the `dev` extras):

```bash
ruff check .
ruff format --check .
```

Run `ruff check --fix .` and `ruff format .` to fix most issues automatically.

Frontend checks (`npm run build` also runs the TypeScript type check):

```bash
cd frontend
npm run lint
npm run build
```

CI runs all of these on every pull request: ruff and the backend suite against a real PostgreSQL 16 service container in one job, and the frontend lint and build in another ([`test.yml`](.github/workflows/test.yml)).

## Deployment and operations

The application is deployed on Google Cloud Platform, with both the frontend and backend running on Google Cloud Run.

For copy-pasteable deployment, migration, logging, rollback, and incident-response commands, see:

- [Operations Guide](docs/operations.md)
- [Deployment Plan](docs/deployment-plan.md)

### Frontend

The public React/Vite frontend is available at:

```text
https://ink-frontend-850771094851.europe-west2.run.app
```

The frontend is built as a production Docker image using a multi-stage build.

The first stage uses Node.js to install dependencies and create the Vite production build. The resulting static files are then copied into an Nginx image, which serves the application on port `8080` for Cloud Run.

The production backend URL is supplied through `VITE_API_BASE_URL` when the frontend image is built.

The frontend container image is stored in Google Artifact Registry and deployed to the `ink-frontend` Cloud Run service.

### Backend

The production FastAPI backend is available at:

```text
https://ink-api-850771094851.europe-west2.run.app
```

The backend runs as the `ink-api` Google Cloud Run service.

Production PostgreSQL is hosted on Google Cloud SQL.

Sensitive production configuration, including the database URL, JWT secret, and Merriam-Webster API key, is stored in Google Cloud Secret Manager and exposed to the backend Cloud Run service as environment variables.

### CORS

The production backend allows browser requests from the deployed frontend origin:

```text
https://ink-frontend-850771094851.europe-west2.run.app
```

This allows the frontend Cloud Run service to make browser-based requests to the backend Cloud Run service.

### Production Architecture

```text
Browser
   |
   v
Cloud Run
ink-frontend
   |
   v
Cloud Run
ink-api
   |
   v
Cloud SQL
PostgreSQL
```

Production secrets used by the backend are managed through Google Cloud Secret Manager.

### Deployment Verification

The production integration has been manually verified by:

- Opening the public Cloud Run frontend
- Searching for a dictionary word
- Sending the lookup request to the production Cloud Run API
- Receiving a successful API response
- Confirming the backend CORS configuration allows the production frontend origin
- Confirming the dictionary result is rendered correctly in the frontend

### Operations documentation

Operational workflows are documented in [docs/operations.md](docs/operations.md), including local setup, Docker Compose, environment variables, migrations, Cloud Run deployment, logs, rollback, and common failure cases.

## Learning goals

Ink is also a deliberate practice project. Each milestone is meant to introduce a real backend problem:

- FastAPI application structure and REST API design
- PostgreSQL data modelling with SQLAlchemy and Alembic migrations
- JWT authentication
- External API integration behind an abstraction, and caching its results
- Unit and integration testing
- Docker-based local development
- CI/CD, deployment and observability
- Incremental delivery through GitHub issues and pull requests
