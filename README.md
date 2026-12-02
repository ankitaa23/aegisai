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

Configure Google OAuth in `web/.env` before signing in. Create an OAuth 2.0
Web application client in Google Cloud Console and add
`http://localhost:3000/api/auth/callback/google` as an authorized redirect URI.
Set `AUTH_SECRET`, `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET`, and `AUTH_URL` using
server-side values; do not expose credentials through `NEXT_PUBLIC_` variables.
See [Google authentication and ownership](docs/google-auth-and-ownership.md)
for production setup and migration requirements.

### 3. Web UI (Next.js)
```bash
cd web
npm install
npx prisma migrate deploy
npm run dev
```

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
| M5 | Scoring/Dashboard/Reporting | Partial (owner-scoped reports and exports) |
