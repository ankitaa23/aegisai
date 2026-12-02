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

The login and registration pages are presentation-only. Any entered details are
discarded when submitted; the app uses one shared demo workspace and does not
authenticate users. **Do not expose this demo deployment publicly or use it with
sensitive data:** its API routes are unauthenticated. See
[Demo mode](docs/demo-mode.md) for limitations and deployment guidance.

### 3. Web UI (Next.js)
```bash
cd web
npm install
npx prisma migrate deploy
npm run dev
```
If an existing, non-empty database has no Prisma migration history, `migrate deploy`
will stop with `P3005`. Do not reset the database or mark migrations as applied
without verifying the live schema; establish a safe baseline first (see
[Demo mode](docs/demo-mode.md)).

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
| M4 | Governance Mapping | Completed ([Docs](docs/modules/M4_governance.md)) |
| M5 | Scoring/Dashboard/Reporting | Completed ([Docs](docs/modules/M5_scoring_dashboard_reporting.md)) |
