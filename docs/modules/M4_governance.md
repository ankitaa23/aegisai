# M4 Governance Mapping

## 1. Purpose
M4 maps M2/M3 findings to versioned governance controls, tracks assessment status and
remediation, and reports documentation gaps. The governance `domainRisk` is a
priority-weighted share of assessed controls that are partially or non-compliant.

## 2. Architecture & data flow
1. `web/data/controls/*.json` holds short descriptions and tags for NIST AI RMF,
   ISO/IEC 42001, OWASP LLM Top 10 (2023), and MITRE ATLAS.
2. `npx prisma db seed` upserts the catalog records into `Control`.
3. `POST /api/assessments/{id}/run/governance` reads assessment findings and
   documentation artifacts, produces documentation-gap findings, applies the
   declarative rules in `web/lib/mapping/rules.ts`, and upserts
   `ControlAssessment` rows.
4. `web/components/m4/GovernancePanel.tsx` presents framework compliance,
   filtered control assessments, evidence, coverage, documentation gaps, and
   an optimistic remediation tracker.
5. The control-assessment endpoints persist status, status comments, ownership,
   due dates, priority overrides, and evidence notes.

## 3. Data model
- `Control` is a catalog item unique by `(framework, controlId)` and stores its
  catalog version, category, concise description, tags, and any catalog
  verification reminder.
- `ControlAssessment` is unique by `(assessmentId, controlId)`. It stores status,
  linked finding IDs, owner, due date, derived/overridden priority, and override
  flags so reruns do not silently replace human decisions.
- `ControlEvidenceNote` stores timestamped notes and an optional author.
- The previous assessment-scoped `Control` stub is retained as `LegacyControl`
  by the migration; new catalog entries use the global `Control` table.

## 4. API endpoints (request/response examples)
### Run governance mapping
`POST /api/assessments/{id}/run/governance`

```json
{ "summarizeWithLlm": false }
```

Returns `assessmentId`, `domainRisk` (0-1), control count, created documentation
findings, unmapped findings, and detected missing sections. Set
`summarizeWithLlm` to `true` to request an optional summary through `LLMClient`.

### List control assessments
`GET /api/assessments/{id}/control-assessments`

Returns each assessment with its catalog control and evidence notes.

### Update a control assessment
`PATCH /api/assessments/{id}/control-assessments/{controlAssessmentId}`

```json
{
  "status": "partially_compliant",
  "owner": "Model Governance",
  "dueDate": "2027-01-15T00:00:00.000Z",
  "remediationPriority": "P2"
}
```

Status and priority edits are marked as manual overrides and preserved on rerun.
An optional `comment` is recorded as a timestamped evidence note alongside a
status update.

### Add evidence
`POST /api/assessments/{id}/control-assessments/{controlAssessmentId}/evidence`

```json
{ "note": "Reviewed the current model card." }
```

### Edit evidence
`PATCH /api/assessments/{id}/control-assessments/{controlAssessmentId}/evidence/{evidenceNoteId}`

```json
{ "note": "Reviewed the updated model card and approval record." }
```

### Update finding remediation status
`PATCH /api/assessments/{id}/findings/{findingId}`

```json
{ "status": "in_progress" }
```

The Governance tab includes a framework switcher and assessed-control compliance
rings, searchable/filterable controls table, keyboard-navigable control detail
drawer, editable evidence notes, owner and due-date assignment, domain/framework
coverage heatmap, documentation-gap panel, and a priority-grouped remediation
tracker. Failed optimistic updates are rolled back and surfaced to the user.

## 5. How the checks/logic work
- Mapping rules match check IDs/prefixes, finding domains, and tags; targets select
  framework controls by ID or tag. Add mappings by extending the rules array,
  without changing the engine.
- `FAIR-001` maps to NIST `MEASURE 2` and `MANAGE 1`; `SEC-PI-*` maps to OWASP
  `LLM01` and MITRE `AML.T0051`.
- Documentation analysis checks for intended use, data provenance, limitations,
  human oversight, monitoring, and incident handling. Each missing section creates
  a governance-domain finding.
- Priority uses the highest linked finding severity plus risk-tier weight
  (`minimal` 0, `limited` 1, `high` 2, `unacceptable` 3). The score maps to P1-P4.
- Domain risk is deficient priority weight divided by assessed priority weight.
  `not_assessed` and `not_applicable` controls are excluded. P1-P4 weights are
  4, 3, 2, and 1.

## 6. How to run & test
From `web/`, synchronize the local Prisma schema and seed the catalog:

```powershell
npx.cmd prisma db push
npx.cmd prisma db seed
npm.cmd test
```

## 7. Screenshots
No screenshots are committed; the Governance tab and its interactions are
covered by `web/components/m4/GovernancePanel.test.tsx`.

## 8. Limitations & future work
- Documentation keyword checks are heuristic and may need human review.
- Only Markdown and plain-text documentation are currently read. Other document
  formats are reported as unsupported rather than treated as evidence of a gap.
- NIST controls use category-level references with `todoVerify` reminders where
  a use-case-specific subcategory should be confirmed. Several MITRE ATLAS entries
  also carry explicit verification reminders.
- The optional LLM summary receives the missing-section labels, not document text.
- Remediation status changes are stored on findings; scoring is not recalculated
  by the UI update endpoint.
