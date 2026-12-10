# Rizeon Customization Register

**Document status:** Initial register; historical comparison is blocked  
**Baseline branch:** `main`  
**Baseline commit:** `7e39533823d747451d7f94936d816046466f4e0a`  
**Prepared:** 2026-12-10

## 1. Purpose

This register is the authoritative inventory of intentional Rizeon changes relative to a named GlobaLeaks upstream baseline. It must distinguish deliberate product changes from inherited upstream code, local deployment configuration, generated files, and accidental drift.

## 2. Critical baseline limitation

The baseline collection command returned an empty value for:

```text
git merge-base main upstream/stable
```

It also returned empty commit and file lists because the resulting `BASE` variable was empty. Those empty lists are **not evidence that there are zero Rizeon customizations**.

Until the historical relationship is resolved, entries below are classified as observations or candidates, not proven Rizeon-only diffs. Do not use this register as proof of complete customization coverage.

## 3. Evidence labels

- **Confirmed in current source:** the file or behavior exists at the recorded Rizeon commit.
- **Reported / previously observed:** a prior source review described the behavior, but this register has not independently revalidated every path at this baseline.
- **Candidate customization:** likely product-specific behavior that requires a comparison with a suitable upstream baseline.
- **Not established:** insufficient evidence to say whether the behavior is Rizeon-specific or inherited.

## 4. Register

| ID | Area / files | Current observation | Classification | Risk | Required follow-up |
|---|---|---|---|---|---|
| RZ-001 | `backend/globaleaks/utils/crypto.py` | Versioned streaming encryption support is present, including SecretStream v2 and legacy SecretBox v1 handling. | Confirmed in current source; upstream origin not established | Critical | Compare against the exact upstream tag; test legacy and current ciphertext fixtures. |
| RZ-002 | `backend/globaleaks/utils/securetempfile.py` | Temporary files use a ChaCha20 cipher abstraction with a generated key/nonce held by the cipher object. | Confirmed in current source; upstream origin not established | High | Compare upstream implementation; review lifecycle, authentication/integrity, cleanup and crash behavior. |
| RZ-003 | `backend/globaleaks/handlers/whistleblower/attachment.py` | Attachment registration encrypts selected metadata fields when the report has a crypto public key. | Confirmed in current source; upstream origin not established | High | Trace all upload paths and metadata serialization; verify behavior when encryption is disabled or unavailable. |
| RZ-004 | `backend/globaleaks/handlers/whistleblower/submission.py` | Report decryption logic handles the report key and protected questionnaire/identity fields. | Confirmed in current source; upstream origin not established | Critical | Trace full submission lifecycle, all protected fields, key creation, persistence and decryption. |
| RZ-005 | `backend/globaleaks/handlers/whistleblower/wbtip.py` | Previously inspected flow uses report-key-based streaming decryption for attachment retrieval. | Reported / previously observed | Critical | Reopen current file and map all attachment download paths and authorization checks. |
| RZ-006 | `backend/globaleaks/handlers/recipient/rtip.py` | Previously inspected recipient access operations include grant/revoke/transfer behavior and report-key handling. | Reported / previously observed | Critical | Trace access transfer and key rewrapping; add multi-recipient and revocation tests. |
| RZ-007 | `backend/globaleaks/handlers/admin/file.py` | Administrative file uploads are handled separately from whistleblower report attachments; this path should not be assumed to use report encryption. | Confirmed in current source; upstream origin not established | Medium | Trace final write path and filesystem permissions; classify files and data sensitivity. |
| RZ-008 | `client/`, `brand/`, localization assets | Repository contains a browser client and brand assets. Their Rizeon-specific deltas have not been established. | Not established | Medium | Compare assets, translations, text, styles and app behavior against exact upstream tag. |
| RZ-009 | `backend/globaleaks/handlers/analyst/`, `custodian/` | Role-oriented handler directories are present in the current tree. Their product semantics and origin need review. | Candidate customization / not established | High | Inventory routes, models, permissions, UI entry points and upstream equivalents. |
| RZ-010 | `keys/`, `scripts/`, `debian/`, `docker/` | Operational and packaging material exists. No claim is made that it is safe for production or Rizeon-specific. | Not established | High | Inventory contents, secret exposure, executable permissions, service configuration and provenance. |

## 5. Customization categories

Use these categories for future entries:

### A. Configuration and presentation

Examples: branding, logos, CSS, translations, default questionnaires, tenant configuration and documentation.

Preferred approach: use supported configuration and external assets rather than patching core request or cryptographic logic. Verify whether each customization survives frontend rebuilds and upstream asset changes.

### B. Independent product capabilities

Examples that may be relevant to the Rizeon product direction include analyst/custodian workflows, investigation ownership, department assignment, escalation, SLA tracking, evidence review and enterprise reporting.

These are product candidates, not confirmed implemented features merely because a role directory exists. For each feature, record its model, API, permissions, UI, tests and migration.

Preferred approach: keep capabilities modular and minimize changes to submission, identity and cryptographic core paths.

### C. Core security and data-model changes

Examples: submission handling, identity protection, authentication, report encryption, recipient authorization, attachment storage and migrations.

These require the strictest review. A seemingly small change can expose a whistleblower, break historical decryption, bypass access control or corrupt evidence.

## 6. Required fields for every new entry

Add an entry only when there is evidence of an intentional difference from upstream.

| Field | Required content |
|---|---|
| ID | Stable identifier, e.g. `RZ-011` |
| Feature | Short feature name |
| Files | Exact paths |
| Upstream baseline | Exact tag and commit SHA |
| Rizeon commit | Commit introducing the change |
| Description | What changed and why |
| Classification | Configuration, independent module, core patch, deployment-only |
| Security impact | Confidentiality, anonymity, integrity, availability, authorization |
| Upgrade impact | Conflict likelihood and upstream dependency |
| Tests | Exact test names/commands and result |
| Owner | Responsible maintainer |
| Status | Active, deprecated, upstreamed, pending review |
| Last reviewed | Date and reviewer |

## 7. How to establish the real customization list

Do not merge upstream or rewrite repository history as part of this investigation.

First capture the local Git graph:

```bash
git status --short --branch
git show -s --format=fuller main
git show -s --format=fuller upstream/stable
git rev-list --max-parents=0 main
git rev-list --max-parents=0 upstream/stable
git merge-base --all main upstream/stable
```

If no common ancestor exists, inspect whether the Rizeon repository was created from a source archive, a history-rewritten import, or a different upstream branch. Compare exact file contents against a chosen upstream tag using a temporary worktree or a clean clone. Record the tag/commit and the comparison method.

For a valid shared ancestor, use:

```bash
BASE=$(git merge-base main upstream/stable)
test -n "$BASE" || { echo "No common ancestor; stop range comparison."; exit 1; }

git --no-pager log --oneline "$BASE"..main
git diff --stat "$BASE"..main
git diff --name-status "$BASE"..main
```

For an unrelated-history import, use a file-by-file tree comparison against a pinned upstream commit. Do not manufacture a merge base or use an empty string as a revision.

## 8. Change-control rule

Before changing a registered customization:

1. Read its purpose and security/upgrade impact.
2. Check whether upstream has changed the same interface or file.
3. Create a dedicated branch.
4. Make the smallest change that satisfies the requirement.
5. Add regression tests, including negative authorization tests where applicable.
6. Update the register in the same pull request.
7. Obtain security review for identity, authorization, cryptography, attachments or migrations.

## 9. Current completion status

The register is initialized but **not complete**. The current repository snapshot and key security-sensitive paths have been identified. A reliable full list of Rizeon-only customizations still requires resolving the no-common-ancestor condition and comparing against a pinned upstream source tree.
