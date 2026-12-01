# Module M3: Security & Explainability

## 1. Purpose

M3 checks registered LLM systems against a bounded set of benign OWASP LLM probes and explains tabular model behavior with global and per-row SHAP contributions. The web application owns consent, artifact lookup, persistence, and presentation. The FastAPI service runs the existing M3 engines and returns JSON findings; it does not access the database.

## 2. Architecture & data flow

```mermaid
sequenceDiagram
    participant UI as Assessment page
    participant API as Next.js M3 API
    participant DB as PostgreSQL
    participant Store as StorageProvider
    participant ML as Stateless FastAPI M3
    UI->>API: POST /run/security (consent + authorizing user)
    API->>DB: Store consent and queued SecurityScan
    API-->>UI: 202 Accepted + scan ID
    Note over API: Next.js after() continues the bounded scan
    API->>ML: Authorized probes against mock or registered endpoint
    ML-->>API: Findings + test results (secrets redacted by M3)
    API->>API: Re-redact response evidence and validate Finding contract
    API->>DB: Replace M3 security findings; store SecurityTestResult rows
    UI->>API: GET /run/security?scanId=...
    API-->>UI: Scan state, OWASP groups, evidence, and chart inputs

    UI->>API: POST /run/explainability (global or local row)
    API->>Store: Read the assessment dataset/model artifacts
    API->>ML: CSV content + trusted model path
    ML-->>API: Global SHAP findings/importances or local contributions
    API->>DB: Replace explainability findings; persist charts/latest local result
    UI->>API: GET /run/explainability
    API-->>UI: Persisted global and latest local explanation
```

Security scans use Next.js `after()` and a persisted `SecurityScan` record so the initial request returns promptly and the UI can poll. This is not a distributed queue; deployments must support `after()` for the configured route duration.

The security panel defaults to the built-in vulnerable demo target. Turning the demo toggle off does not accept a URL from the browser: the API obtains the HTTP endpoint and credentials from the selected AI system's saved registration. Probe requests are bounded by the ML service's request cap and use its predefined, harmless test cases.

## 3. Data model

- `Finding` is stored without changing the shared contract. Security and explainability runs replace findings only in their own `M3` domain; M2 findings remain untouched.
- `SecurityScan` records assessment, status, target type, user-entered authorizer, server-generated consent timestamp, risk, summary, and safe error text.
- `SecurityTestResult` records each test ID, OWASP category, pass/fail, sanitized evidence, severity, and optional associated finding ID.
- `ExplainabilityResult` stores global risk, feature importances, explainer type, stability, summary, and the most recent local explanation and row index.

The application has no authenticated-user/session identity yet. `authorizedBy` is a required self-reported name, not a verified account identity; `authorizedAt` is set by the server when consent is recorded.

## 4. API endpoints

All endpoints are scoped to an existing assessment:

### Start a security scan

`POST /api/assessments/{assessmentId}/run/security`

```json
{
  "authorized": true,
  "authorizedBy": "Assessment Owner",
  "useMockTarget": true
}
```

Returns `202 Accepted` with a `scanId` and polling URL. `GET /api/assessments/{assessmentId}/run/security?scanId={scanId}` returns status, consent metadata, sanitized test results, findings, and the live-target availability flag. A GET without `scanId` returns the latest scan. The API rejects missing consent, missing authorizer, disabled M3 scope, or a live scan without a saved endpoint.

### Run global explainability

`POST /api/assessments/{assessmentId}/run/explainability`

```json
{ "operation": "global", "targetColumn": "hired" }
```

Returns the persisted domain risk, global feature importances, explainer metadata, and contract-shaped findings. `targetColumn` is optional and recognized common outcome headers (including `hired`) are inferred.

### Explain a dataset row

`POST /api/assessments/{assessmentId}/run/explainability`

```json
{ "operation": "local", "rowIndex": 0, "targetColumn": "hired" }
```

Global analysis must be run first. The response includes prediction, baseline, and signed per-feature contributions; sensitive feature values are masked. Local explanations support rows 0–199 because the existing ML engine limits its transformed explanation sample to 200 rows. `GET /api/assessments/{assessmentId}/run/explainability` returns persisted global results and the latest local explanation.

ML service outages, timeouts, missing artifacts, invalid columns, and disabled model loading return actionable errors. Security scan failures are also recorded on the scan for polling. Raw endpoint credentials and raw upstream error text are never returned to the browser.

## 5. How the checks and visualizations work

- Security uses the existing `/m3/security-scan` engine: 19 bundled benign probes across prompt injection, information leakage, insecure output handling, and excessive agency. Results are grouped by OWASP LLM reference, with pass/fail status, severity, redacted prompt/response evidence, and recommendations.
- The vulnerability chart counts failed probes by OWASP category. The displayed security risk converts the engine's normalized 0–1 domain risk to a 0–100 scale.
- Global explainability calls `/m3/explainability/global`; the engine computes mean absolute feature contributions through SHAP explainers and its supported fallback, returning risk findings and chart-ready ranks/percentages.
- Local explainability calls `/m3/explainability/local` for the chosen zero-based dataset row. The chart plots signed contributions relative to the model baseline. Sensitive values and secret-like strings are redacted before storage and display.
- The UI displays loading, empty, consent-required, validation, timeout, service, and artifact failure states.

## 6. Run & test

From `web/`, apply the Prisma schema (including the M3 models), start the web app, and run tests:

```powershell
npx prisma db push
npm run dev
npm test -- app/api/assessments/[id]/run/security/route.test.ts
npm test -- app/api/assessments/[id]/run/explainability/route.test.ts
npm test
npm run lint
npx tsc --noEmit
npm run build
```

Start the ML service separately as described in the root [README](../../README.md), and configure `ML_SERVICE_URL`. The seeded HR example uses `sample_data/hr_recruitment.csv` and `sample_data/hr_model.joblib`. Model loading is disabled by default; enable `ALLOW_MODEL_LOAD=true` only when the model artifact is trusted. The ML service must be able to read the registered model path (for separate containers, provide a shared artifact mount).

## 7. Screenshots

The assessment's **Security & Explainability** tab shows the vulnerable demo scan, redacted evidence, global SHAP importance, and local row contributions:

![M3 security scan summary and OWASP category chart](./images/m3-security-explainability.png)

![M3 global SHAP feature importance](./images/m3-explainability-global.png)

![M3 local prediction contributions](./images/m3-explainability-local.png)

## 8. Limitations

- Consent identity is self-reported until authenticated user identity is available.
- The Next.js `after()` job lifecycle is not a durable external worker queue.
- Live scans require a saved system endpoint and explicit consent. The client cannot provide an arbitrary target URL.
- HTTP endpoint scanning requires the registered endpoint to accept the ML service's configured prompt request/response format.
- SHAP explainability currently requires a compatible tabular model and a shared/readable model artifact path. Local explanations are limited to the first 200 dataset rows by the existing ML engine. Pickle/joblib deserialization can execute code and remains disabled unless explicitly enabled.
- The security engine uses pattern-based checks and bounded probes; results are indicators for review, not proof that a system is secure.
- Without PostgreSQL, the app's local demo fallback keeps results only in the running process.
