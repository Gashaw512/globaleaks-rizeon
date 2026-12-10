# Rizeon Architecture and Codebase Map

**Document status:** Initial source-based baseline  
**Baseline branch:** `main`  
**Baseline commit:** `7e39533823d747451d7f94936d816046466f4e0a`  
**Prepared:** 2026-12-10  
**Review status:** Architecture map started; runtime/deployment and end-to-end flow verification remain open.

## 1. Purpose and scope

This document gives maintainers a practical map of the Rizeon repository, a GlobaLeaks-derived whistleblowing application. It identifies major code areas and the likely impact of changes. It is not a complete runtime architecture, threat model, or production deployment specification.

The current Git baseline identifies the repository's top-level structure, but the comparison against upstream did not produce a common ancestor. Consequently, this document does not claim that every item described as inherited or customized has been established by a reliable Git diff.

## 2. Repository identity and baseline

| Item | Recorded value |
|---|---|
| Rizeon repository | `Gashaw512/globaleaks-rizeon` |
| Local branch | `main` |
| Local commit | `7e39533823d747451d7f94936d816046466f4e0a` |
| Origin | `https://github.com/Gashaw512/globaleaks-rizeon.git` |
| Upstream | `https://github.com/globaleaks/globaleaks-whistleblowing-software.git` |
| Upstream tracking ref inspected | `upstream/stable` |
| Upstream commit observed | `7deaf4ff8be0d5198aeaaae09bd28839d8258a93` |
| Upstream version description observed | `v5.0.101-docker-46-g7deaf4ff8` |
| Working tree at baseline capture | Clean; `main...origin/main` |
| Common ancestor reported | Empty / not found |

The blank common ancestor is a blocking limitation for ordinary range-based customization analysis. Do not interpret an empty `git diff BASE..main` as proof that Rizeon contains no changes.

## 3. High-level architecture

The repository is organized as a backend application, a browser client, supporting packaging/deployment material, brand assets, documentation, and development scripts.

```text
Rizeon
├── backend/       Python application, REST handlers, models, persistence,
│                  jobs, services, authentication and cryptographic utilities
├── client/        Angular/TypeScript browser application and static assets
├── brand/         Brand assets and related material
├── debian/        Debian packaging and service integration
├── docker/        Container build/runtime material
├── documentation/ Product and operator documentation
├── keys/          Repository key material; inspect contents and handling
├── scripts/       Development, build, maintenance and packaging scripts
├── .github/       GitHub workflows and repository automation
├── LICENSES/      License texts and third-party license material
└── README.md      Project overview and contributor links
```

This is a repository-level map. It does not imply that every deployment uses Docker, Debian packages, or every script.

## 4. Backend map

### 4.1 Application lifecycle and settings

- `backend/globaleaks/backend.py`: Twisted application service lifecycle. It initializes or migrates the database, binds configured HTTP/TLS sockets, refreshes tenant state, starts background jobs and services, and stops them during shutdown.
- `backend/globaleaks/settings.py`: runtime defaults and filesystem paths. The inspected source defines defaults such as bind addresses/ports, working directory, database URI setup, client asset discovery, log paths, and development-mode behavior.
- `backend/globaleaks/state.py`: shared application/tenant state (inspect when changing global state or service initialization).
- `backend/globaleaks/orm.py`: ORM and transaction integration.

**Change impact:** startup, settings, database initialization, socket binding, background jobs, and shutdown changes can affect every deployment. Treat them as high-impact.

### 4.2 Database and domain models

- `backend/globaleaks/db/`: database creation, version detection, migrations and data updates.
- `backend/globaleaks/models/`: SQLAlchemy models, configuration descriptions, enums, profiles, properties and serializers.
- `backend/globaleaks/orm.py`: session/transaction helpers.

**Change impact:** model and migration changes affect existing installations and stored reports. Every schema change requires migration tests against both a fresh database and a copy of a representative existing database.

### 4.3 Request handling and REST API

- `backend/globaleaks/rest/`: REST API routing/request infrastructure.
- `backend/globaleaks/handlers/`: request handlers grouped by functional role and feature. The inspected tree includes areas such as `admin`, `analyst`, `auth`, `custodian`, and whistleblower/recipient handlers.
- `backend/globaleaks/handlers/base.py`: shared handler behavior and role/permission enforcement (review before changing request authorization).
- `backend/globaleaks/handlers/whistleblower/`: whistleblower-facing submission and attachment flows.
- `backend/globaleaks/handlers/recipient/`: recipient-facing report access and related operations.
- `backend/globaleaks/handlers/admin/`: administrative configuration and file-management operations.

**Change impact:** handlers are security boundaries. Validate authentication, role checks, tenant scoping, report ownership, permission checks, audit logging, and error behavior for each changed endpoint.

### 4.4 Cryptography, temporary files and filesystem

- `backend/globaleaks/utils/crypto.py`: password-derived keys, hashes, asymmetric encryption, symmetric encryption, and versioned streaming encryption.
- `backend/globaleaks/utils/securetempfile.py`: encrypted temporary-file abstraction using a ChaCha20 stream cipher.
- `backend/globaleaks/utils/fs.py`: filesystem utilities and path checks.
- Report attachments and metadata are handled by whistleblower/recipient flows and storage utilities.

**Change impact:** changes to crypto formats, key wrapping, serialization, or attachment storage may make historical reports unreadable. Require backward-compatibility fixtures and restore/decryption tests before release.

### 4.5 Background jobs and services

- `backend/globaleaks/jobs/`: scheduled/background processing.
- `backend/globaleaks/services/`: supporting services; the inspected application lifecycle starts the Tor service.
- Notifications, cleanup, expiration and other asynchronous behavior should be traced through the job registry before modification.

**Change impact:** asynchronous failures may not appear in the immediate HTTP response. Include job health, retry behavior, and log review in testing.

## 5. Browser client map

The inspected `client/package.json` identifies an Angular 21 application using TypeScript, RxJS, Bootstrap, translation tooling, Cypress, and `patch-package`.

- `client/app/main.ts`: browser application entry point.
- `client/app/src/`: main application source tree.
- `client/app/css/`: styles.
- `client/app/assets/`, `images/`, `fonts/`: static resources.
- `client/app/viewer/`: viewer-related client code.
- `client/app/workers/`: web workers.
- `client/package.json`: frontend dependencies and scripts. The inspected manifest reports package version `5.0.95`; do not assume this equals the backend or deployment release version without checking the release/build process.

The exact feature-module and route map should be expanded from `client/app/src` during a dedicated frontend review.

## 6. Build, packaging and operations

- `.github/workflows/`: CI automation; inspect actual workflow files and recent run results before treating CI as a release gate.
- `debian/`: Debian package/service integration.
- `docker/`: container build/runtime configuration.
- `scripts/`: helper scripts.
- `documentation/`: upstream/product/operator documentation.
- `keys/`: inspect key files, formats, permissions, and whether any are development-only. Never copy private keys into this document.

A deployment-specific runbook must separately record the actual service manager, runtime user, ports, database type, storage paths, TLS termination, backup paths, and secret/key custody. Repository defaults are not proof of production settings.

## 7. Important data flows to map and test

1. **Submission:** browser questionnaire → REST submission handlers → report/domain models → encrypted or otherwise protected persistence, depending on configuration and code path.
2. **Attachment upload:** browser upload → temporary upload handling → attachment registration/storage → report attachment retrieval/decryption by an authorized recipient.
3. **Recipient access:** authentication → role/permission checks → report authorization → key recovery/decryption → response serialization.
4. **Access changes:** grant/revoke/transfer recipient access → key rewrapping where applicable → audit event and notification.
5. **Administration:** administrative handlers → configuration/model updates → filesystem assets and tenant configuration.
6. **Background processing:** scheduled jobs → expiration/notifications/maintenance → logs and state changes.

These are the principal flows to trace; this document does not certify every branch or configuration path.

## 8. Security-sensitive change zones

| Zone | Why it is sensitive | Minimum review |
|---|---|---|
| Submission and identity handling | Whistleblower confidentiality | Data-flow review, identity separation, access tests |
| Authentication and sessions | Unauthorized account access | Login, MFA/TOTP, session expiry, brute-force controls |
| Recipient authorization | Unauthorized report disclosure | Positive and negative access tests, tenant isolation |
| Cryptographic utilities | Confidentiality and historical readability | Format compatibility, key recovery, tamper tests |
| Attachments/filesystem | Evidence confidentiality and integrity | Storage permissions, traversal checks, cleanup, restore |
| Database/migrations | Data loss or exposure | Upgrade/downgrade strategy, backup/restore, migration tests |
| Logging/notifications | Metadata or identity leakage | Redaction review, recipient validation, operational tests |
| Client rendering | XSS and unsafe content handling | Sanitization, CSP, dependency review |

## 9. Maintainer workflow when returning to the repository

Run these commands before making changes:

```bash
cd ~/globaleaks-whistleblowing-software

git status --short --branch
git branch --show-current
git remote -v
git --no-pager log -1 --oneline
git fetch origin
git fetch upstream --tags
```

Then:

1. Confirm the working tree is clean; preserve or commit existing work before switching branches.
2. Read the relevant architecture section and customization register.
3. Identify the exact handler, model, serializer, client component, migration and tests involved.
4. Check the relevant upstream release/tag and release notes.
5. Create a feature or upstream-integration branch; do not experiment on the deployable branch.
6. Implement the smallest coherent change.
7. Run focused tests, then the full relevant test/build suite.
8. Review anonymity, authorization, encryption, logs, storage and migration impact.
9. Update these documents and record evidence.
10. Promote only after review, staging validation, backup and rollback planning.

Useful short-output commands:

```bash
git --no-pager log -15 --oneline
git --no-pager diff --stat
git --no-pager status --short --branch
```

## 10. Open work

- [ ] Map all frontend feature modules, routes, services and API clients.
- [ ] Map every REST route to its handler, role check, serializer and tests.
- [ ] Trace report and attachment storage paths end to end.
- [ ] Record actual deployment topology and secret/key custody.
- [ ] Identify Rizeon-only code using a valid historical baseline or explicit source review.
- [ ] Add architecture diagrams only after the data flows have been verified.

## 11. Source references

The map was prepared against the Rizeon `main` tree at the baseline commit above, including:

- `backend/globaleaks/backend.py`
- `backend/globaleaks/settings.py`
- `backend/globaleaks/db/`
- `backend/globaleaks/models/`
- `backend/globaleaks/handlers/`
- `backend/globaleaks/utils/crypto.py`
- `backend/globaleaks/utils/securetempfile.py`
- `client/package.json`
- `client/app/`
