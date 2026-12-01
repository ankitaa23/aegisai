# AegisAI

AegisAI audits AI/ML systems pre-deployment and outputs a 0–100 risk score (higher = riskier) + audit-ready report.

## Tech Stack
- **Web**: Next.js 14+ App Router, TypeScript, Tailwind CSS, Prisma, PostgreSQL, Zod, Recharts.
- **ML Service**: Python 3.11, FastAPI, pydantic, pandas, numpy, scikit-learn, SHAP.

**Team:** Garima Sethi (25MCAN0293), Ankita Sharma (25MCAN0033)

## Quick Start (Under 10 minutes)

### Prerequisites
- Node.js 20+
- Python 3.11
- Docker (for PostgreSQL)

### 1. Database Setup
```bash
docker compose up -d db
```

### 2. Environment Variables
Copy `.env.example` to `.env` in the root and in the `web` directory.
```bash
cp .env.example .env
cp .env.example web/.env
```

Before signing in, register a GitHub OAuth app with callback URL
`http://localhost:3000/api/auth/callback/github`, then set `AUTH_GITHUB_ID`,
`AUTH_GITHUB_SECRET`, `AUTH_SECRET`, and `AUTH_GITHUB_ALLOWED_USERS` in
`web/.env`. The allowlist is a comma-separated list of GitHub usernames.
Access is limited to allowlisted accounts and unexpired invitations. For a
deployment behind a trusted reverse proxy, set `AUTH_TRUST_HOST=true`; only do
so when the proxy controls the forwarded host headers. Do not deploy with the
example OAuth values.

### 3. Web UI (Next.js)
```bash
cd web
npm install
npx prisma db push
npm run dev
```

`prisma db push` applies the complete Prisma schema, including workspace
settings and reviewer invitations. For local UI work without PostgreSQL,
the app has an in-memory demo fallback; its records are not durable across
server restarts. Uploaded artifact bytes are stored under `STORAGE_DIR`
(default `web/storage`).

### 4. ML Service (FastAPI)
Open a new terminal and run:
```bash
cd ml-service
python -m venv venv
# Windows:
.\venv\Scripts\activate
# Mac/Linux:
# source venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload
```

### 5. Access
- Web UI: http://localhost:3000
- ML Service API: http://localhost:8000
- Health Status: http://localhost:3000/health

## Modules
| Module | Description | Status |
|--------|-------------|--------|
| M1 | Intake & Registration | Completed ([Docs](docs/modules/M1_intake.md)) |
| M2 | Data & Model Risk | Completed ([Docs](docs/modules/M2_data_model_risk.md)) |
| M3 | Security & Explainability | Completed ([Docs](docs/modules/M3_security_explainability.md)) |
| M4 | Governance Mapping | Skeleton |
| M5 | Scoring/Dashboard/Reporting | Skeleton |
