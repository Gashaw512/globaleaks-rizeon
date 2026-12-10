# RizeON Customization Register

**Status:** Initial register; source provenance and exact production build mapping remain open  
**RizeON source baseline:** `main` at `7e39533823d747451d7f94936d816046466f4e0a`  
**Prepared:** 2026-12-10

## 1. Purpose

This register records intentional RizeON differences from a named GlobaLeaks baseline. It must distinguish source customizations, frontend branding, package configuration, local development changes and production deployment overlays.

## 2. Critical distinction: repository source versus production runtime

The operator-provided production guide describes this model:

- Backend/runtime: official GlobaLeaks APT package.
- Backend package path: `/usr/lib/python3/dist-packages/globaleaks`.
- Packaged client path: `/usr/share/globaleaks/client`.
- RizeON customization: frontend source built from the repository and deployed into the packaged client directory.
- Persistent state/config: `/var/globaleaks` and `/etc/globaleaks`.

Therefore, the existence of backend code in this repository does **not** prove it is deployed to production. The current production customization boundary is documented as frontend branding/client assets. Verify package version and deployed frontend build provenance before making stronger claims.

## 3. Git comparison limitation

The baseline report returned an empty result for `git merge-base main upstream/stable`. The subsequent empty log/diff lists were not valid evidence of zero customizations. A reliable file-level comparison against a pinned upstream source is still required.

## 4. Current register

| ID | Area | Evidence / current understanding | Classification | Risk | Follow-up |
|---|---|---|---|---|---|
| RZ-001 | Production backend | Official GlobaLeaks APT package described as production backend source | Production architecture fact supplied by operator | Critical | Capture installed package version, origin and source revision |
| RZ-002 | Production frontend | RizeON frontend built from repository client and copied into `/usr/share/globaleaks/client` | Documented production customization | High | Record exact source commit, build command, artifact hash and changed assets |
| RZ-003 | Frontend build process | Operator guide specifies `npm install` and `grunt build` | Documented development/deployment process; verify current scripts | Medium | Confirm package lock and current Grunt tasks/output directory |
| RZ-004 | Branding/assets | `brand/` and `client/` exist in repository | Candidate customization | Medium | Identify exact logos, CSS, translations, text and build integration |
| RZ-005 | Backend crypto utilities | `backend/globaleaks/utils/crypto.py` contains SecretStream v2 and legacy SecretBox support in inspected source | Source capability; RizeON-specific status not established | Critical | Compare exact file with matching upstream tag |
| RZ-006 | Temporary file handling | `backend/globaleaks/utils/securetempfile.py` uses ChaCha20 stream encryption in inspected source | Source capability; RizeON-specific status not established | High | Compare upstream; review integrity and lifecycle |
| RZ-007 | Submission/attachment paths | Whistleblower submission and attachment handlers exist | Source capability; production deployment status not established | Critical | Trace source version and production package behavior |
| RZ-008 | Recipient/analyst/custodian workflows | Role-oriented handler areas exist in source tree | Candidate product behavior; customization status not established | High | Map routes, permissions, UI and upstream equivalents |
| RZ-009 | Production configuration | `/etc/globaleaks` described as configuration location | Deployment configuration, not necessarily repository customization | High | Inventory settings without exposing secrets |
| RZ-010 | WSL2 launcher/network | `--ip 0.0.0.0` launcher and Windows firewall rule documented | Development-environment customization | Medium | Keep out of production configuration; restrict firewall exposure |
| RZ-011 | Packaging and containers | `debian/` and `docker/` exist in source | Repository content; not the documented production installation model | Medium | Confirm whether any are used by RizeON release process |
| RZ-012 | Key material | `/var/globaleaks` described as containing encryption material; repository also has `keys/` | Sensitive operational area | Critical | Confirm actual key locations, ownership, backups and whether repository keys are test-only |

## 5. Customization categories and preferred strategy

### A. Frontend presentation and branding

Examples: logo, typography, CSS, colors, wording, translations, help text and user-interface layout.

Preferred strategy:
- Keep source changes in `client/` and associated brand assets.
- Keep generated build output out of the source-of-truth role.
- Record build tooling and dependency lockfile.
- Test against the exact production backend package.
- Treat package upgrade/rebranding as a planned release step.

### B. Independent product capabilities

Potential RizeON product capabilities may include analyst workflows, department ownership, investigation tracking, escalation, SLA management, evidence review and enterprise reporting.

These are not confirmed implementations simply because a handler directory or role name exists. Each feature requires evidence in models, API handlers, permissions, frontend UI, migrations and tests.

Preferred strategy: design modularly and preserve upstream interfaces where possible.

### C. Backend core changes

Changes to submission, identity, authentication, report authorization, cryptography, attachments, database schema or file handling are high-risk. The current production guide does not describe deploying a custom backend, so any such code in the Git repository must be separately classified as:
- development-only;
- proposed/not deployed;
- part of a future backend release; or
- actually deployed after explicit evidence.

## 6. Required record for each confirmed customization

| Field | Required value |
|---|---|
| ID | Stable ID such as RZ-013 |
| Feature | Name and business purpose |
| Layer | Frontend, backend, packaging, configuration or operations |
| Files | Exact source paths |
| Upstream baseline | Exact tag and commit |
| RizeON commit | Commit introducing the change |
| Production status | Deployed, not deployed, partial, unknown |
| Production artifact | Package version or frontend build hash |
| Security impact | Confidentiality, anonymity, integrity, availability, authorization |
| Upgrade impact | Files/interfaces likely to conflict |
| Tests | Test names and results |
| Owner/status | Maintainer, active/deprecated/pending |
| Last reviewed | Date and reviewer |

## 7. Establishing the exact delta

First establish the production package and frontend artifact identity. Then select a pinned upstream source tag matching the package. If Git histories have no common ancestor, compare files against that pinned upstream tree; do not use an empty merge-base variable.

For any valid shared ancestor:

```bash
BASE=$(git merge-base main upstream/stable)
test -n "$BASE" || { echo "No common ancestor; use pinned tree comparison."; exit 1; }
git --no-pager log --oneline "$BASE"..main
git diff --stat "$BASE"..main
git diff --name-status "$BASE"..main
```

For production evidence, record (without secrets):
- `dpkg-query -W -f='${Package} ${Version}\n' globaleaks`
- frontend deployed artifact/source commit;
- build tool versions and command;
- hashes of approved build artifacts;
- date and operator of deployment.

## 8. Change-control rule

1. Classify the change by layer.
2. Confirm whether the code is deployed in production.
3. Check upstream changes to the same interface.
4. Implement on a dedicated branch.
5. Test against the production backend version.
6. For backend/security changes, include migration, historical data, authorization and decryption tests.
7. Record release artifact, approval and rollback method.

## 9. Completion status

This is an initialized register, not a complete audit. The most important confirmed deployment fact is that production uses the official GlobaLeaks package and receives a separately built RizeON frontend. Exact frontend deltas, backend source provenance and any other customizations still require file-level comparison and production evidence.
