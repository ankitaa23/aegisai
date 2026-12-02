# AegisAI

AegisAI is a pre-deployment AI/ML risk auditing platform that evaluates datasets, models, LLM endpoints, and governance documentation to produce a deterministic `0–100` risk score (higher = riskier) and an audit-ready PDF/JSON report.

**Team:** Garima Sethi (`25MCAN0293`), Ankita Sharma (`25MCAN0033`)

---

## Problem & Overview

Organizations deploying ML classifiers and LLM applications face fragmented checks across data quality, demographic bias, prompt-injection security, explainability, and regulatory frameworks (EU AI Act, NIST AI RMF, ISO/IEC 42001, OWASP LLM Top 10, MITRE ATLAS). AegisAI unifies these audits into one pre-deployment workflow with a shared `Finding` contract and weighted domain scoring.

### Key Features
- **M1 – Intake & Registration:** 4-step registration wizard (`/systems/new`), EU AI Act risk-tier suggestion, multipart artifact uploads (`.csv`, `.joblib`/`.pkl`/`.onnx`, `.md`/`.txt`/`.pdf`), and `StorageProvider` abstraction (`LocalStorageProvider` in dev, private `VercelBlobStorageProvider` in production).
- **M2 – Data & Model Risk:** Asynchronous dataset quality (`DQ-001`–`DQ-007`), class imbalance, sensitive-attribute exposure, group fairness (Four-Fifths Rule, demographic parity, equalized odds), and guarded model performance checks (`ALLOW_MODEL_LOAD`).
- **M3 – Security & Explainability:** Bounded OWASP LLM / MITRE ATLAS security probing (with explicit opt-in consent, server-derived `authorizedBy`, and canary/redaction safeguards) plus global and row-level SHAP explainability (`EXP-001`–`EXP-005`) with signed large-model transfer.
- **M4 – Governance Mapping:** Control catalogs across EU AI Act, NIST AI RMF, ISO/IEC 42001, OWASP LLM Top 10, and MITRE ATLAS; remediation status tracking, evidence notes, and documentation-gap analysis.
- **M5 – Scoring, Dashboard & Reporting:** Weighted `0–100` risk scoring (`low=1`, `medium=3`, `high=6`, `critical=10`), explicit `not_assessed` domain handling, prioritised remediation actions, assessment history comparison, and multi-page PDF / JSON export.

---

## Architecture

AegisAI separates persistence and orchestration (Next.js App Router + Prisma + PostgreSQL) from stateless ML/SHAP/security computation (Python FastAPI):

- **Web (`web/`):** Next.js 16 App Router, TypeScript (strict), Tailwind CSS, Prisma ORM, PostgreSQL, Zod, Recharts, PDFKit, Upstash Redis rate limiting (`web/proxy.ts`).
- **ML Service (`ml-service/`):** Python 3.11, FastAPI, Pydantic v2, pandas, numpy, scikit-learn, SHAP, protected by `X-API-Key` (`ML_SERVICE_API_KEY`), `CORS_ORIGINS`, `M3_SERVICE_TOKEN`, and `ALLOW_MODEL_LOAD`.

See [Architecture](docs/ARCHITECTURE.md) and [Deployment Guide](docs/DEPLOYMENT.md) for detailed diagrams and production configuration.

---

## Screenshots

| Main Dashboard | Audit Results |
|---|---|
| ![Main Dashboard](docs/images/m1/dashboard.png) | ![Audit Results](docs/images/m1/audit_results.png) |

| M2 Data & Fairness | M3 Security & Explainability |
|---|---|
| ![M2 Data & Fairness](docs/modules/images/m2-data-risk.png) | ![M3 Security & Explainability](docs/modules/images/m3-security-explainability.png) |

---

## Quick Start (Local Development)

### Prerequisites
- Node.js 20+
- Python 3.11
- Docker (for local PostgreSQL)

### 1. Database Setup
```bash
docker compose up -d db
```

### 2. Environment Variables
Copy `.env.example` to `.env` in the repository root and in `web/`:
```bash
cp .env.example .env
cp .env.example web/.env
```
Review [.env.example](.env.example) and keep `ALLOW_MODEL_LOAD="false"` unless evaluating trusted model artifacts.

### 3. Web App (Next.js)
```bash
cd web
npm install
npx prisma migrate deploy
npx prisma db seed   # Optional: seeds governance catalogs + HR Recruitment AI demo
npm run dev
```
> If an existing, non-empty database has no Prisma migration history, `migrate deploy` will stop with `P3005`. Do not reset the database or mark migrations as applied without verifying the live schema first (see [Demo Mode](docs/demo-mode.md)).

### 4. ML Service (FastAPI)
Open a new terminal:
```bash
cd ml-service
python -m venv .venv
# Windows:
.\.venv\Scripts\activate
# macOS/Linux:
# source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload
```

### 5. Access
- Web UI: `http://localhost:3000`
- ML Service API: `http://localhost:8000`
- Health Status: `http://localhost:3000/health`

---

## Documentation

### Module Guides
| Module | Description | Documentation |
|---|---|---|
| M1 | Intake & Registration | [M1 Intake](docs/modules/M1_intake.md) |
| M2 | Data & Model Risk | [M2 Data & Model Risk](docs/modules/M2_data_model_risk.md) |
| M3 | Security & Explainability | [M3 Security & Explainability](docs/modules/M3_security_explainability.md) |
| M4 | Governance Mapping | [M4 Governance Mapping](docs/modules/M4_governance.md) |
| M5 | Scoring, Dashboard & Reporting | [M5 Scoring, Dashboard & Reporting](docs/modules/M5_scoring_dashboard_reporting.md) |

### Project Guides
- [User Guide](docs/USER_GUIDE.md)
- [5-Minute Demo Guide](docs/DEMO.md)
- [Deployment Guide](docs/DEPLOYMENT.md)
- [Project Report](docs/PROJECT_REPORT.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Development Workflow](docs/WORKFLOW.md)
- [Demo Mode Notes](docs/demo-mode.md)
- [Contributing](CONTRIBUTING.md)

---

## Testing & Verification

### Web (`web/`)
```bash
cd web
npm test              # Vitest unit/integration suite
npx tsc --noEmit      # Strict TypeScript check
npm run lint          # ESLint
npm run build         # Next.js production build
npm run test:e2e      # Playwright E2E tests (requires running app)
```

### ML Service (`ml-service/`)
```bash
cd ml-service
python -m ruff check app tests
python -m pytest
```

---

## Known Limitations
- **Shared Demo Workspace:** Login and registration screens are presentation-only; all visitors share one workspace (`web/lib/demoWorkspace.ts`) without per-user authentication. Do not expose publicly with sensitive data.
- **External Service Requirements:** Full M2/M3 analysis requires a running Python `ml-service` and PostgreSQL; without PostgreSQL, API routes fall back to an in-memory demo store that does not persist across restarts.
- **Unverified Live Cloud Deployment:** Production deployment infrastructure (Docker, Render, Vercel Blob, Upstash Redis, Neon) has been implemented and unit-tested, while live cloud deployment and Docker builds remain unverified in this repository environment.
- **Guardrails:** Model deserialization (`ALLOW_MODEL_LOAD=true`) executes `joblib.load` and must only be enabled for trusted model artifacts.

---

## License

This project is licensed under the MIT License — see [LICENSE](LICENSE) for details.
