# Google authentication and individual ownership

## Architecture

The web application uses Auth.js with Google OAuth and the Prisma adapter. Auth.js stores users, provider accounts, and sessions in PostgreSQL. The session strategy is database-backed, with a 30-day expiry and a one-day update interval. Server-side API handlers get the user ID from `auth()`; browser-provided user IDs are never used to authorize access.

Each `AiSystem` can reference its creator through `createdByUserId`. The existing `owner` field remains descriptive metadata and is not an identity claim. Assessments belong to systems, artifacts belong to assessments, and findings/controls/scores belong to assessments; access to these resources is checked through the owning system.

Individual ownership is enforced in API handlers and Prisma queries. Unauthenticated protected API requests return `401`; missing, unowned, or legacy-unclaimed resources return `404` to avoid disclosing another user's records. The login page and the application shell provide sign-in/session UX, but client redirects are not an authorization boundary.

## Google OAuth setup

1. In Google Cloud Console, create or select a project and configure the OAuth consent screen for the intended audience.
2. Create an OAuth 2.0 **Web application** client.
3. Add authorized redirect URIs:
   - Local: `http://localhost:3000/api/auth/callback/google`
   - Production: `https://<your-production-host>/api/auth/callback/google`
4. Configure the web service environment (server-side only):

   | Variable | Purpose |
   | --- | --- |
   | `AUTH_SECRET` | Cryptographic secret used by Auth.js. Generate a unique value with `npx auth secret`; do not commit it. |
   | `AUTH_GOOGLE_ID` | Google OAuth client ID. |
   | `AUTH_GOOGLE_SECRET` | Google OAuth client secret. |
   | `AUTH_URL` | Canonical app URL, e.g. `http://localhost:3000` locally or the HTTPS production URL. |
   | `DATABASE_URL` | PostgreSQL connection string used by Prisma and Auth.js. |

5. Keep OAuth credentials in the deployment secret manager or an ignored local `.env`; never use a `NEXT_PUBLIC_` prefix.
6. Do not enable provider account linking based only on matching email addresses. Users should authenticate through the same Google provider account to access its AegisAI identity.

## Database migration

The migration history contains:

- `web/prisma/migrations/20261201000000_google_auth_ownership/migration.sql`, which creates the Auth.js adapter tables and adds a nullable owner foreign key to `AiSystem`.
- `web/prisma/migrations/20261202093800_user_settings/migration.sql`, which adds only the per-user `UserSettings` table, its unique `userId` index, and its cascading foreign key to `User`.

Both migrations are additive. Existing systems, assessments, artifacts, and other assessment data are retained and are not assigned to a user automatically.

Before deploying:

1. Take a verified backup and test against a separate development/staging PostgreSQL database.
2. Inspect the migration SQL and confirm the target database is not production.
3. If the target database has no Prisma migration history (as with the repository's existing schema), establish and verify a baseline for its current schema before adopting this migration history. Do not mark the ownership migration as applied before the SQL has actually run.
4. Apply migrations with `cd web && npx prisma migrate deploy`, then generate the client with `cd web && npx prisma generate`.
5. Apply the ownership migration before the user-settings migration. Verify existing row counts and relationships and confirm legacy systems still have `createdByUserId IS NULL`.

Do not use `prisma migrate reset` on any existing database.

## Legacy ownership

Legacy systems with a null `createdByUserId` are intentionally inaccessible to ordinary users. Do not infer identity from the free-text `owner` value or assign records to the first user who signs in.

An administrator may assign ownership only after verifying the claimant through a separate trusted process. Perform the assignment in a reviewed, backed-up administrative SQL session, recording the operator, timestamp, target system IDs, and verification evidence in the organization's audit record. For example, after resolving a verified account and reviewing the exact systems:

```sql
BEGIN;
UPDATE "AiSystem"
SET "createdByUserId" = '<verified User.id>'
WHERE "id" = '<reviewed system id>'
  AND "createdByUserId" IS NULL;
-- Confirm exactly the expected row count before committing.
COMMIT;
```

Do not expose this operation as a public API. If the verified row count is not exactly as expected, roll back and investigate.

## API ownership rules

- `GET /api/systems` lists only systems where `createdByUserId` matches the authenticated session user.
- System detail/update/delete and assessment creation/listing are scoped to that same ownership relation.
- Assessment detail/update and artifact listing/upload/retrieval/deletion traverse the assessment's parent system in the ownership predicate.
- The `owner` text field can still describe a responsible team/person but is not accepted as authentication or authorization.
- Client-supplied user IDs are rejected by strict request schemas or ignored; system creation always sets `createdByUserId` from the server session.
- `GET /api/reports` lists completed assessments only through systems owned by the authenticated user. `GET /api/reports/[id]` applies the same parent-system ownership predicate before returning JSON or PDF exports. Local-memory fallback results are filtered by the owner on the parent system as well.
- `GET /api/settings` and `PUT /api/settings` address settings by the session user ID; clients cannot select another user. Settings defaults are created on first read. Workspace settings/member/invitation schema models are retained for compatibility but are not used to provide shared access.
- API keys and invitations are not enabled. The settings UI does not expose a generated key or offer invitation controls.

## M1, M2, and M3 compatibility

System registration and assessment/artifact data shapes remain available for the existing M1/M2 workflows, but those workflows now require a signed-in owner. Existing database records are not deleted. Protected handlers verify ownership through PostgreSQL or, when PostgreSQL is unavailable, through the owning system's session-derived user ID in the process-local store. Unowned seed and legacy records remain inaccessible. The in-memory fallback is non-durable and is not a production substitute for PostgreSQL.

M3 scanning and explainability request/response contracts and the `M3_SERVICE_TOKEN` bearer contract are unchanged. The web M3 endpoints now verify the user's session and assessment ownership before starting scans or explainability runs. The M3 request's `authorized` boolean is consent data, not authentication. This change does not add persisted consent records or alter ML-service authentication.

## Verification

Run from `web/`:

```powershell
npx prisma validate
npx prisma generate
npx prisma migrate status
npm run test
npm run lint
npx tsc --noEmit
npm run build
```

The `UserSettings` migration must be applied before using the per-user settings API in an environment whose schema lacks this table. It was prepared and validated without connecting to or changing a database. The ownership migration still assumes the existing `AiSystem` table and a correctly baselined Prisma migration history; schema validation does not establish that an existing deployment is ready for either migration.

Google callback tests should use a mocked OAuth provider and test database; never include real OAuth credentials in tests. Ownership tests should cover unauthenticated access, cross-user access/mutations, unclaimed records, nested assessment/artifact resources, and attempted client ownership spoofing.
