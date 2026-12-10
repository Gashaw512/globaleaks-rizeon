# RizeON Security and Cryptography Register

**Status:** Source-level inventory plus production-control checklist; not a security audit  
**Source baseline:** RizeON `main` at `7e39533823d747451d7f94936d816046466f4e0a`  
**Production model:** Official GlobaLeaks APT package with RizeON frontend overlay, as described by the operator  
**Prepared:** 2026-12-10

## 1. Assurance boundary

This document combines source observations with the supplied production operating model. It does not certify the production server or establish that every cryptographic feature observed in the repository is present in the installed APT package.

The production backend is package-managed. Confirm its exact version and source provenance before applying source-level observations from the Git repository to the live service.

## 2. Cryptographic source inventory

| Mechanism | Source observation | Purpose | Qualification |
|---|---|---|---|
| XChaCha20-Poly1305 SecretStream | `backend/globaleaks/utils/crypto.py` includes v2 streaming format support | Authenticated streaming encryption for supported files | Confirm runtime bindings and production package version |
| XSalsa20-Poly1305 SecretBox | Same file includes legacy streaming v1 and symmetric operations | Authenticated symmetric encryption | Preserve legacy decryption for existing data |
| Curve25519 / SealedBox | PyNaCl `PrivateKey`, `PublicKey`, `SealedBox` operations | Asymmetric protection / wrapping of data keys | Not RSA or AES; verify key custody and lifecycle |
| Argon2id | PyNaCl Argon2id; inspected defaults use 16-byte salt and 32-byte output | Password-based key derivation | KDF, not encryption; defaults observed as 128 MiB memory and opslimit 16 |
| SHA-256 | Hash helper | Hashing | Not encryption; suitability depends on use |
| TOTP / RFC 6238 | PyOTP TOTP with 30-second step and one-step verification window | Multi-factor authentication | Requires enrollment, recovery, rate-limit and clock controls |
| ChaCha20 stream cipher | `backend/globaleaks/utils/securetempfile.py` | Temporary-file confidentiality | Inspected class does not show an AEAD authentication tag; do not describe as authenticated encryption |

## 3. Streaming encryption observations

The inspected repository source defines a versioned stream format:
- magic marker `GCE\\x00`;
- v2 stream using libsodium SecretStream / XChaCha20-Poly1305;
- legacy v1 chunked SecretBox handling;
- random 32-byte data key and header/nonce material;
- asymmetric protection of the stream data key.

The decrypt path distinguishes v2 from legacy v1. Historical ciphertext compatibility is therefore a release requirement. The deployed APT package must be checked independently to confirm which formats it supports.

## 4. Report, attachment and key handling

Previously inspected source paths include:
- `backend/globaleaks/handlers/whistleblower/submission.py`: report key and protected report-field handling.
- `backend/globaleaks/handlers/whistleblower/attachment.py`: selected attachment metadata encryption when a report crypto public key is present.
- `backend/globaleaks/handlers/whistleblower/wbtip.py`: report-key-based attachment download/decryption path, to be revalidated end-to-end.
- `backend/globaleaks/handlers/recipient/rtip.py`: recipient access and key handling, including previously observed transfer/rewrapping logic, to be revalidated.
- `backend/globaleaks/handlers/admin/file.py`: administrative file handling is separate; do not assume it uses report attachment encryption.

The operator describes `/var/globaleaks` as containing database, attachments, reports, files, logs, temporary data and encryption material. This is an operator-provided path/content description, not independent filesystem verification.

**Do not claim** that all database fields, files, logs, temporary files, backups or metadata are encrypted. Encryption depends on the actual data type, code path, configuration and storage layer.

## 5. Production security architecture and control responsibilities

| Area | Documented arrangement | Required control |
|---|---|---|
| Backend installation | Official GlobaLeaks APT package | Keep package-managed; monitor security updates and record version |
| Backend files | `/usr/lib/python3/dist-packages/globaleaks` | Do not edit manually |
| Frontend overlay | `/usr/share/globaleaks/client` | Review source/build; deploy controlled artifacts; retain rollback |
| Persistent state | `/var/globaleaks` | Protect permissions; backup and restore as a consistent set |
| Configuration | `/etc/globaleaks` | Restrict access; do not commit secrets |
| Network | Operator lists 80/443 and SSH 22; 8443 also appears in first-init notes | Verify actual listeners and firewall; expose only required ports |
| TLS | HTTPS is documented | Verify certificate, renewal, TLS policy and any reverse proxy |
| Backup | Proposed tar of `/var/globaleaks` and `/etc/globaleaks` | Protect archive, verify consistency, encrypt, off-host copy and restore test |
| Development | WSL2 listener `0.0.0.0:8443` | Keep isolated; restrict Windows Firewall; never expose test service publicly |

## 6. Security controls requiring evidence

| ID | Control | Risk / question | Evidence needed |
|---|---|---|---|
| SEC-001 | Production package provenance | Is installed backend version known and supported? | `dpkg-query` output and package origin |
| SEC-002 | Report confidentiality | Which fields are encrypted in the installed version and configuration? | Data-flow review and configuration evidence |
| SEC-003 | Attachment confidentiality | Are all report attachment paths protected at rest? | Upload-to-storage and download trace |
| SEC-004 | Legacy decryption | Can historical reports/files still be decrypted after upgrades? | Versioned test fixtures and restore test |
| SEC-005 | Temporary files | Does temporary storage require integrity protection? | Threat model, permissions and lifecycle test |
| SEC-006 | Key custody | Where are private/recovery keys stored, who can access them? | Key inventory and access policy |
| SEC-007 | Key backup | Are keys included in recoverable protected backups? | Restore rehearsal including historical decryption |
| SEC-008 | Database/backups | Are disks and archives encrypted at rest? | Host/storage configuration and backup policy |
| SEC-009 | Recipient authorization | Can revoked/unauthorized users access reports? | Negative permission tests |
| SEC-010 | MFA/TOTP | Are enrollment, recovery and rate limits appropriate? | Authentication test results |
| SEC-011 | Logging | Could app, proxy, OS or mail logs expose identities or credentials? | Sanitized log review across layers |
| SEC-012 | Network/TLS | Are 80/443/8443 listeners and TLS termination understood? | Listener, firewall and TLS inspection |
| SEC-013 | Frontend integrity | Can unreviewed frontend assets be deployed? | Artifact provenance, hashes and approval |
| SEC-014 | Backup resilience | Are backups consistent, protected and restorable? | Successful isolated restore |
| SEC-015 | Dependency security | Are vulnerable packages identified and updated? | Dependency inventory and vulnerability review |
| SEC-016 | Retention/deletion | Do deletion policies cover database, files, logs and backups? | Retention policy and deletion test |

## 7. Backup and restore security

The supplied guide proposes:

```bash
sudo tar -czf /backup/globaleaks-$(date +%F).tar.gz \
  /var/globaleaks /etc/globaleaks
```

This is a useful example of what the operator has documented, but it must not be treated as a validated GlobaLeaks backup method. Before production reliance:
- confirm the application is quiesced or use an officially supported consistent backup procedure;
- verify database consistency and whether SQLite or another database is in use;
- protect archive access because it may contain reports, identities, credentials or key material;
- encrypt backups at rest and in transit;
- keep an off-host copy with access controls and retention;
- test restore on an isolated host;
- verify that historical reports and attachments can be decrypted after restore.

A backup of `/var/globaleaks` and `/etc/globaleaks` without a restore test is not a disaster-recovery guarantee.

## 8. Network and WSL2 safety

The development command `--ip 0.0.0.0` binds to all IPv4 interfaces. It solves a local WSL2 reachability problem but can expose the development service beyond localhost depending on WSL and Windows networking/firewall configuration.

Controls:
- use only on a trusted workstation;
- scope the Windows Firewall rule to the intended profile/interface and source where possible;
- do not port-forward the development listener to public networks;
- use test data only;
- do not reuse production secrets or real whistleblower records in WSL;
- prefer loopback-only binding when Windows-to-WSL access is not required.

Production port policy must be based on actual listener/proxy inspection, not copied from WSL instructions.

## 9. Required security tests

- Encryption/decryption round trips for supported current and legacy formats.
- Rejection of malformed, truncated and tampered ciphertext.
- Historical report and attachment decryption after package update and restore.
- Authorized, unauthorized and revoked recipient access.
- Cross-tenant and role-boundary tests.
- Anonymous submission and identity confidentiality checks.
- Attachment upload/download, interrupted upload and cleanup tests.
- TOTP lifecycle, recovery and rate limiting.
- Review of application, system, proxy and mail logs for sensitive data.
- Backup restore including configuration, key material and historical encrypted files.
- TLS, firewall and exposed-port validation.

## 10. Security review rule

Explicit security review is required for changes to:
- authentication/session and MFA;
- report submission and identity handling;
- recipient/analyst authorization;
- cryptographic utilities and key formats;
- attachments and persistent storage;
- database migrations;
- logging and notifications;
- production network, TLS and backup configuration.

Do not change cryptographic formats without test vectors, legacy compatibility, migration plan and verified recovery.

## 11. Assessment conclusion

The repository contains modern authenticated-encryption mechanisms for supported streaming paths, legacy decryption support, Curve25519-based asymmetric operations, Argon2id key derivation and TOTP verification. A separate temporary-file implementation uses ChaCha20 without a visible authentication tag in the inspected class.

Production is documented as using the official GlobaLeaks package, so repository-level crypto findings must be matched to the installed package version. Key custody, encryption at rest, backup protection, logging, TLS, authorization and restore capability remain open verification items. This register is not a certification or penetration-test report.
