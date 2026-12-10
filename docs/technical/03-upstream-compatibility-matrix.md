# Rizeon Upstream Compatibility Matrix

**Document status:** Initial compatibility assessment; not an upgrade approval  
**Rizeon baseline:** `main` at `7e39533823d747451d7f94936d816046466f4e0a`  
**Upstream reference observed:** `stable` at `7deaf4ff8be0d5198aeaaae09bd28839d8258a93`  
**Upstream version description observed:** `v5.0.101-docker-46-g7deaf4ff8`  
**Prepared:** 2026-12-10

## 1. Purpose

This matrix identifies compatibility areas that must be assessed before integrating GlobaLeaks upstream changes into Rizeon. It is a risk and test-planning document, not evidence that an upgrade has been attempted or validated.

## 2. Current relationship and version position

The recorded local Rizeon branch is `main`, commit `7e39533823d747451d7f94936d816046466f4e0a`. The recorded upstream stable commit is `7deaf4ff8be0d5198aeaaae09bd28839d8258a93`.

The baseline report did not find a common ancestor. It also recorded no Rizeon-only commits or changed files because the comparison base was empty. These results cannot be used to calculate actual divergence or to establish compatibility.

The current Rizeon client manifest reports version `5.0.95`. This is a useful version clue, but it is not sufficient to establish the backend release, source ancestry, or compatibility with upstream stable.

**Decision:** Upstream integration status is **not assessed**. Do not merge, rebase, cherry-pick, or deploy the observed upstream stable commit based only on this matrix.

## 3. Compatibility matrix

| Area | Rizeon evidence / location | Upstream impact to inspect | Risk | Required validation | Status |
|---|---|---|---|---|---|
| Source ancestry and release identity | Git baseline; client manifest | Release tags, branch history, API/model changes | Critical | Establish common history or pinned tree comparison; identify exact Rizeon base | Blocked |
| Database schema and migrations | `backend/globaleaks/db/`, `backend/globaleaks/models/` | Migration ordering, schema constraints, data transformations | Critical | Fresh install; upgrade from production-like copy; backup/restore; migration failure recovery | Not tested |
| Submission and identity | `handlers/whistleblower/submission.py` and related handlers | Field formats, validation, encryption, identity access | Critical | Anonymous and identified submissions; all questionnaire types; historical report reads | Not tested |
| Cryptography and key formats | `utils/crypto.py` | Ciphertext framing, key wrapping, KDF parameters, legacy formats | Critical | Decrypt old fixtures; encrypt/decrypt new fixtures; tamper and truncation tests | Not tested |
| Attachments and file storage | `handlers/whistleblower/attachment.py`, `wbtip.py`, `admin/file.py`, filesystem utilities | Upload protocol, storage format, metadata, download authorization | Critical | Upload/download old and new files; permissions; cleanup; large-file and interrupted-upload tests | Not tested |
| Authentication and sessions | `handlers/auth/`, `sessions.py`, crypto utilities | Password KDF, MFA/TOTP, session invalidation, rate limits | Critical | Login, password change/reset, TOTP, lockout, session expiry and recovery | Not tested |
| Recipient authorization | `handlers/recipient/`, `handlers/base.py` | Role/permission model, access grant/revoke/transfer | Critical | Positive and negative access tests; cross-tenant isolation; revoked-user access | Not tested |
| REST API and serializers | `backend/globaleaks/rest/`, handlers, models serializers | Request/response schema and status/error behavior | High | API contract tests and client compatibility | Not tested |
| Angular client | `client/app/`, `client/package.json` | Angular/API compatibility, route and translation changes | High | Clean install, lint, production build, Cypress smoke/regression suite | Not tested |
| Localization and presentation | `client/app/assets/`, `client/app/css/`, `brand/` | Asset renames, translation key changes, CSS/component changes | Medium | Amharic/English UI review, responsive layout, branding check | Not tested |
| Background jobs and notifications | `backend/globaleaks/jobs/`, `services/` | Job contracts, scheduling, notification content and retries | High | Job execution, duplicate handling, notification redaction and failure recovery | Not tested |
| Logging and privacy | `backend/globaleaks/backend.py`, logging utilities, access logging | New log fields, SMTP diagnostics, request metadata | Critical | Inspect logs for credentials, identities, report content and IP/user-agent leakage | Not tested |
| Packaging and runtime | `debian/`, `docker/`, `scripts/`, settings | Service files, Python/Node requirements, ports, filesystem paths | High | Rebuild packages/images; compare runtime defaults; upgrade/rollback rehearsal | Not tested |
| Licensing and notices | `LICENSE`, `LICENSES/`, `REUSE.toml` | Upstream license and attribution changes | High | Legal/compliance review of AGPL and additional terms | Not tested |

## 4. Upstream changes already visible in the inspected history

The earlier local Git log showed upstream-only commits, including:

- Reuse of database connections across transactions.
- SMTP server greeting based on the site hostname.
- A change to log only the SMTP reply after failed notification rather than a session transcript that may contain credentials.

These are examples of why upstream review matters. They are not a complete release-note review, and no claim is made here that these changes are absent from Rizeon or that they can be safely cherry-picked.

## 5. Recommended integration process

### Phase 1 — establish a trustworthy comparison

1. Preserve the current `main` commit and verify the working tree is clean.
2. Determine why `git merge-base main upstream/stable` is empty.
3. Pin the exact upstream release tag/commit selected for review.
4. If histories are unrelated, compare repository trees file-by-file against that pinned upstream commit.
5. Produce the customization register before integrating any upstream code.

### Phase 2 — build an isolated integration branch

Use a dedicated branch such as `integration/upstream-v5.0.101`. Do not perform the first integration attempt on the deployable `main` branch.

Before creating the branch, confirm the intended base and integration method with the maintainers. If histories are unrelated, do not run a normal merge as a shortcut. A deliberate rebase/import or patch-based integration plan is required.

### Phase 3 — resolve and review

For each changed file:

- Determine whether upstream changes are security fixes, bug fixes, refactors, schema changes or feature changes.
- Identify any Rizeon customization that touches the same code.
- Prefer adopting upstream security fixes while preserving documented Rizeon behavior.
- Avoid broad conflict resolutions such as accepting all upstream or all local changes.
- Review generated lockfiles and dependency changes deliberately.

### Phase 4 — validation gates

Minimum test gates:

1. Static checks, linting and clean backend/frontend builds.
2. Backend unit and integration tests.
3. Frontend Cypress tests and critical user journeys.
4. Fresh installation.
5. Upgrade from a representative Rizeon database snapshot.
6. Submission and recipient access tests.
7. Historical report and attachment decryption.
8. Access grant/revoke/transfer and tenant-isolation tests.
9. Authentication, TOTP and session tests.
10. Logging/privacy review.
11. Backup and restore rehearsal.
12. Staging deployment and business acceptance.

A passing build is not sufficient for a whistleblowing platform release.

## 6. Release decision template

Complete this section for each proposed upstream integration:

| Field | Value |
|---|---|
| Rizeon source commit | Pending |
| Upstream release tag | Pending |
| Upstream commit SHA | Pending |
| Integration branch | Pending |
| Database migration required | Pending |
| Crypto/data format changes | Pending |
| Customizations affected | Pending |
| Backend test result | Pending |
| Frontend test result | Pending |
| Historical report/attachment test | Pending |
| Backup/restore test | Pending |
| Security review | Pending |
| Staging acceptance | Pending |
| Rollback owner and plan | Pending |
| Final decision | Not approved |

## 7. Rollback and data safety

- Back up the database, uploaded files, configuration, and all required encryption/key material as one coordinated recovery set.
- Verify that the backup can be restored; the existence of a backup file is not proof of recoverability.
- Keep code rollback and database rollback decisions separate. A migration may be irreversible or may have changed data.
- Never discard the only copy of old code or keys while reports encrypted under older formats still exist.
- Define who can authorize rollback and how submissions received during the release window will be handled.

## 8. Current conclusion

Rizeon is not yet certified compatible with the observed upstream stable commit. The primary blocker is the missing shared Git ancestor and the absence of a validated file-level comparison. The next engineering task is to establish source provenance and build the customization register, not to merge upstream immediately.
