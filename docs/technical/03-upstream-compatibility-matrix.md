# RizeON Upstream Compatibility Matrix

**Status:** Initial risk assessment; no upgrade approval  
**RizeON Git baseline:** `main` at `7e39533823d747451d7f94936d816046466f4e0a`  
**Upstream ref previously observed:** `upstream/stable` at `7deaf4ff8be0d5198aeaaae09bd28839d8258a93`  
**Prepared:** 2026-12-10

## 1. Executive finding

RizeON production is documented as an official GlobaLeaks APT installation with a separately built RizeON frontend overlay. This is materially different from operating a fully customized backend fork in production.

The primary compatibility obligation is therefore:

**RizeON frontend build ↔ exact installed GlobaLeaks backend/package version.**

A frontend-only change is usually less invasive than a backend fork, but it still depends on stable API contracts, authentication behavior, role permissions, route conventions and static asset expectations.

The backend source in the RizeON Git repository must not be assumed to equal the production APT package. First record the installed package version and identify its corresponding upstream source tag/commit.

## 2. Version and history status

- RizeON source branch: `main`, commit `7e39533823d747451d7f94936d816046466f4e0a`.
- Upstream stable commit previously observed: `7deaf4ff8be0d5198aeaaae09bd28839d8258a93`.
- Upstream description observed: `v5.0.101-docker-46-g7deaf4ff8`.
- Client manifest previously inspected reported version `5.0.95`; this is not proof of the production package version.
- Git comparison report did not find a common ancestor. Empty change lists were invalid because the comparison base was empty.

No source integration or compatibility test is certified by these observations.

## 3. Compatibility matrix

| Layer / area | What can change upstream | RizeON impact | Risk | Required gate |
|---|---|---|---|---|
| APT package/runtime | Backend, Python dependencies, service files, bundled client, defaults | May replace packaged client and change runtime behavior | Critical | Record package version; stage upgrade; backup/restore |
| Frontend API contract | Endpoint paths, payload schemas, validation, error responses | RizeON UI may fail or submit incorrect data | Critical | API contract tests against exact package version |
| Authentication/session | Login, cookies, CSRF, MFA, session expiry | Login or privileged actions may fail or weaken | Critical | Login, logout, timeout, MFA and CSRF regression |
| Roles and permissions | Role model, access checks and recipient capabilities | UI may expose actions backend rejects or hide required actions | Critical | Positive and negative role tests |
| Submission workflow | Questionnaire schema, validation and report creation | Whistleblower submission may fail or alter expected data | Critical | Anonymous/identified submission and full workflow |
| Attachments | Upload protocol, limits, metadata and download behavior | Evidence upload/download may fail | Critical | Multiple file types, large files, interrupted upload, download |
| Cryptography | Cipher formats, key handling and decryption behavior | Historical reports/attachments may become unreadable | Critical | Historical ciphertext fixture and restore/decryption test |
| Database/migrations | Schema and migration sequence | Package upgrade may alter or corrupt persistent data | Critical | Production-like database clone, migration and rollback rehearsal |
| Static client assets | File paths, runtime configuration, generated asset conventions | Frontend overlay may be incomplete or overwritten | High | Compare build output and package asset layout |
| Localization/branding | Translation keys, CSS, components, asset names | Brand or language regressions | Medium | UI review across supported languages and screen sizes |
| Notifications/logging | SMTP behavior, logging and metadata | Sensitive information may appear in logs or notifications | Critical | Inspect mail and logs with test data |
| Background jobs | Scheduling, expiry, notification and cleanup behavior | Operational behavior may change | High | Job execution, retries and failure monitoring |
| Packaging/service | Service user, paths, ports, permissions | Startup or upgrade failure | High | Service status, listener, filesystem and journal checks |
| Licensing | License/attribution/third-party terms | Distribution obligations may change | High | License and notice review |

## 4. Practical upgrade scenarios

### Scenario A — official package update, no RizeON source change

This is the production model described by the operator. The package may update the backend and bundled client. If the package replaces `/usr/share/globaleaks/client`, RizeON branding may need to be redeployed.

Before update:
- record current package version;
- back up database, attachments, configuration and key material;
- preserve current frontend build and its source commit;
- read upstream release notes;
- test on staging.

After update:
- verify service health and ports;
- verify backend API compatibility;
- redeploy only the frontend build that has passed tests against the new backend;
- test submissions, attachments, recipient access, administration and notifications.

### Scenario B — RizeON frontend change

1. Build from a dedicated source commit.
2. Test against the exact production backend package version.
3. Review API calls and authorization-dependent UI behavior.
4. Back up the deployed client directory.
5. Deploy static files.
6. Verify critical workflows and retain rollback assets.

### Scenario C — future customized backend

If RizeON later deploys a modified backend, the project becomes a backend fork integration problem as well. It will need a customization register, database migration comparison, security review, cryptographic compatibility tests and an isolated upstream integration branch. Do not mix this future model with the current documented frontend-overlay model.

## 5. Recommended release gates

| Gate | Evidence required | Release status |
|---|---|---|
| Source provenance | APT version ↔ upstream tag/commit; frontend source commit | Pending |
| Build reproducibility | Dependency lock and repeatable build output | Pending |
| API compatibility | Automated/manual tests against target backend | Pending |
| Anonymous submission | Successful test with identity/privacy expectations checked | Pending |
| Recipient workflows | Access, reply, status and attachment retrieval | Pending |
| Admin workflows | Configuration, users, roles and notifications | Pending |
| Security | Authorization, logging, TLS and dependency review | Pending |
| Data safety | Coordinated backup and successful restore test | Pending |
| Upgrade behavior | Staging package update and frontend re-overlay | Pending |
| Rollback | Previous package strategy, frontend copy and data recovery plan | Pending |
| Approval | Technical owner and business owner acceptance | Pending |

A successful frontend build alone is not sufficient to approve a production release.

## 6. Branch and integration strategy

- Keep `main` as the approved RizeON source baseline.
- Use `feature/*` for frontend/product work.
- Use `integration/upstream-<release>` for evaluating upstream source changes.
- Keep documentation changes isolated where practical.
- Do not directly merge a moving upstream branch into production code.
- Pin the release tag/commit used for each compatibility assessment.

Because the recorded comparison had no common ancestor, determine source provenance before normal merge/rebase operations. For the current frontend-overlay production model, upstream package updates can be managed through APT without merging the backend repository into RizeON; the frontend still requires compatibility testing.

## 7. Rollback and data protection

A complete recovery set may require:
- database;
- report attachments and other persistent files;
- configuration;
- encryption keys/recovery material;
- the previous frontend build;
- package version and installation source information.

A tar archive existing on disk does not prove it is consistent, encrypted, restorable or complete. Use GlobaLeaks-supported backup guidance where available and perform a restore rehearsal on an isolated server. Treat database rollback separately from code/frontend rollback, especially after migrations or new submissions.

## 8. Current decision

**No upstream integration or production upgrade is approved by this document.**

The immediate priority is to capture production package/version evidence, match the deployed frontend to a source commit, and build an API compatibility test checklist. This is the correct scope for the currently described architecture.
