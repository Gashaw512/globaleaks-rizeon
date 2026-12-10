# Rizeon Security and Cryptography Register

**Document status:** Source-level baseline; not a security audit or penetration-test report  
**Baseline branch:** `main`  
**Baseline commit:** `7e39533823d747451d7f94936d816046466f4e0a`  
**Prepared:** 2026-12-10

## 1. Purpose and assurance boundary

This register records security-relevant mechanisms visible in the Rizeon source and identifies operational controls that still require evidence.

It does not certify the deployed system, database, backup environment, infrastructure, administrator practices, or complete end-to-end cryptographic design. Source code containing an encryption function does not prove that every sensitive field or file is encrypted in every configuration and code path.

## 2. Cryptographic inventory

| Mechanism | Source observation | Purpose | Important qualification |
|---|---|---|---|
| XChaCha20-Poly1305 SecretStream | `backend/globaleaks/utils/crypto.py` defines optional libsodium SecretStream bindings and a v2 streaming format | Authenticated streaming encryption for supported file streams | Availability depends on libsodium/PyNaCl bindings; confirm deployed runtime support and test ciphertext compatibility |
| XSalsa20-Poly1305 SecretBox | Same file; legacy streaming v1 and message-level symmetric operations | Authenticated symmetric encryption | Legacy format remains relevant for existing data; preserve decrypt compatibility |
| Curve25519 key pairs and SealedBox | Same file imports PyNaCl `PrivateKey`, `PublicKey`, `SealedBox` | Asymmetric protection / wrapping of data keys | Review exact call sites, key ownership and lifecycle; do not call this RSA or AES |
| Argon2id | Same file imports `nacl.pwhash.argon2id`; inspected defaults use opslimit 16 and memlimit (2^{27}) bytes (128 MiB) | Password-based key derivation | This is a KDF, not an encryption algorithm or a password hash format by itself; benchmark on production hardware |
| SHA-256 | `sha256()` helper in same file | Hashing / integrity-related identifiers | Hashing is not encryption; inspect each use to determine whether it is suitable for that purpose |
| TOTP (RFC 6238) | `pyotp.TOTP` verification with 30-second step and `valid_window=1` | Time-based one-time password verification | Authentication factor, not encryption; review enrollment, recovery, rate limits and clock synchronization |
| ChaCha20 stream cipher | `backend/globaleaks/utils/securetempfile.py` | Temporary-file confidentiality | This class uses the low-level ChaCha20 stream cipher without an AEAD authentication tag in the inspected implementation. Do not describe it as authenticated encryption. |

### 2.1 Streaming file format observations

The inspected `crypto.py` defines:

- `MAGIC = b'GCE\\x00'`
- `VERSION_V2 = 2`
- v2 uses libsodium SecretStream with XChaCha20-Poly1305 and a final-frame tag.
- v1 uses chunked NaCl `SecretBox` encryption.
- The streaming object creates a random 32-byte data key and a 16-byte partial nonce.
- The data key is asymmetrically encrypted for the supplied user/report public key and stored in the stream header.
- The decryptor recognizes the v2 magic/version and otherwise attempts the legacy v1 header.

This means legacy ciphertext support is an important upgrade requirement. A runtime without SecretStream support cannot decrypt v2 files through this code path and raises an error.

### 2.2 Key derivation and key handling observations

The inspected implementation uses 16-byte salts and derives 32-byte values with Argon2id. The default memory cost is 128 MiB and the operation limit is 16. The implementation serializes higher-memory KDF calls behind a lock to avoid concurrent memory pressure.

The source also includes key-pair generation using Curve25519 and recovery-key functions. The full operational lifecycle still needs to be documented: where private keys are stored, who can access them, how recovery is performed, how rotation works, and how backups protect key availability.

### 2.3 Temporary-file encryption qualification

`SecureTemporaryFile` creates a ChaCha20 cipher using random 32-byte key material and a 16-byte nonce, then encrypts/decrypts through streaming contexts. The inspected class does not add an authentication tag or an AEAD construction.

Treat this as a temporary confidentiality mechanism, not as an integrity-protected evidence format. Review the threat model for local filesystem attackers, crash recovery, partial writes, file permissions, cleanup and key lifetime. Do not reuse this abstraction for persistent evidence without a separately reviewed authenticated design.

## 3. Report and attachment protection

The following code paths were inspected at the recorded source baseline:

- `backend/globaleaks/handlers/whistleblower/submission.py`: contains report decryption logic. The visible flow unwraps a report key and decrypts protected report fields such as questionnaire answers and whistleblower identity when those fields are present in encrypted form.
- `backend/globaleaks/handlers/whistleblower/attachment.py`: attachment registration encrypts selected metadata fields (`name`, `type`, `size`) when the report has a crypto public key.
- `backend/globaleaks/handlers/whistleblower/wbtip.py`: previously inspected flow used report-key-based streaming decryption for attachment retrieval; revalidate the entire file and route before relying on this statement operationally.
- `backend/globaleaks/handlers/recipient/rtip.py`: previously inspected recipient access operations included grant/revoke/transfer logic; revalidate the key transfer/rewrapping behavior and authorization boundary.
- `backend/globaleaks/handlers/admin/file.py`: administrative assets/configuration files follow a separate upload/storage path. Do not assume they use the same report attachment encryption scheme.

**Important:** protection is conditional on configuration and code path. The source evidence above does not establish that all database columns, all uploads, admin files, logs, exports, backups, temporary files or filesystem metadata are encrypted.

## 4. Security control register

| ID | Control area | Current source observation | Risk / question | Required evidence |
|---|---|---|---|---|
| SEC-001 | Report encryption | Report-key and asymmetric encryption helpers exist | Which fields are encrypted in each configuration and lifecycle state? | Data classification and field-by-field flow map |
| SEC-002 | Attachment encryption | Streaming v1/v2 mechanisms exist; attachment handlers use report key paths | Are all report attachment types encrypted at rest? | Upload-to-disk trace and storage inspection |
| SEC-003 | Legacy decryption | v1 SecretBox and v2 SecretStream readers exist | Can all historical files still be read after dependency upgrades? | Versioned ciphertext fixtures and restore test |
| SEC-004 | Temporary files | ChaCha20 stream cipher abstraction | No authentication tag is visible in this class | Threat-model review, filesystem isolation, lifecycle tests |
| SEC-005 | Password KDF | Argon2id defaults: 128 MiB and opslimit 16 | Resource exhaustion or latency under load; migration compatibility | Benchmark, concurrency test, parameter/version documentation |
| SEC-006 | MFA | TOTP verification with 30-second step and one-step window | Enrollment/recovery, replay and rate-limit controls need review | MFA lifecycle and abuse tests |
| SEC-007 | Recipient access | Role/permission checks and access-management handlers exist | Can unauthorized or revoked recipients recover report data? | Negative authorization and revocation tests |
| SEC-008 | Audit logging | Handlers call application audit logging in inspected flows | Could logs contain identity, report content, credentials or identifying metadata? | Log schema review and representative sanitized log samples |
| SEC-009 | Key custody | Key generation and recovery helpers exist | Where are private keys and recovery material stored and backed up? | Key inventory, access policy, rotation/recovery procedure |
| SEC-010 | Database protection | Database code enables SQLite secure-delete/auto-vacuum pragmas on creation | This is not equivalent to database-at-rest encryption or secure backup handling | Actual DB engine/config, disk encryption and backup review |
| SEC-011 | Filesystem | File handlers use path checks in inspected operations | Are permissions, ownership, symlinks, mount options and cleanup correct? | Production filesystem inspection |
| SEC-012 | Infrastructure privacy | Backend request class sets `log_ip_and_ua = False` in inspected source | Proxies, web servers, Tor, mail and external monitoring may still record metadata | End-to-end logging and network architecture review |
| SEC-013 | Dependency security | Python and frontend dependency manifests exist | Vulnerable or unpinned dependencies may affect security | Lockfile/SBOM, vulnerability scan and update policy |
| SEC-014 | Licensing/notices | Repository includes AGPL license and a `LICENSES/` directory | Additional terms and third-party notices require compliance review | Legal review and REUSE/license inventory |

## 5. Threats that must be assessed

1. **Whistleblower re-identification:** IP addresses, browser metadata, timestamps, email notifications, proxy logs, administrator access and report content can identify a source even if report fields are encrypted.
2. **Unauthorized report access:** incorrect role checks, tenant scoping or recipient transfer can disclose confidential reports.
3. **Key loss:** loss or corruption of private/recovery keys may make encrypted historical reports permanently inaccessible.
4. **Evidence alteration or loss:** storage permissions, backup gaps, partial uploads, filesystem corruption and unverified restoration may affect evidence integrity and availability.
5. **Metadata leakage:** filenames, content types, sizes, timestamps, notification content and logs may reveal sensitive information.
6. **Resource exhaustion:** memory-hard password derivation, large uploads and background jobs require concurrency and capacity testing.
7. **Upgrade incompatibility:** changes to crypto libraries or ciphertext formats may prevent historical report/attachment decryption.
8. **Temporary-file exposure:** temporary storage must be isolated, permission-restricted and cleaned reliably; the inspected temporary cipher does not provide authenticated encryption.

## 6. Operational controls that are not yet verified

The following must not be marked compliant until evidence is collected:

- [ ] Production database encryption at rest.
- [ ] Encryption of database backups and off-site copies.
- [ ] Separate, access-controlled storage for encryption keys and recovery material.
- [ ] Documented key rotation and emergency recovery procedure.
- [ ] Tested restore of database, attachments, configuration and keys as a consistent set.
- [ ] Least-privilege filesystem permissions for application, temporary and attachment directories.
- [ ] Reverse-proxy, firewall, DNS, mail and monitoring logs reviewed for whistleblower metadata.
- [ ] TLS configuration and certificate renewal verified on the actual deployment.
- [ ] MFA enforced for privileged accounts where required by policy.
- [ ] Admin and recipient access reviews, including leavers and role changes.
- [ ] Vulnerability management and dependency update process.
- [ ] Incident response and responsible disclosure process.
- [ ] Retention/deletion policy validated against database, filesystem, backups and logs.
- [ ] Evidence handling and chain-of-custody requirements defined and tested.

## 7. Required security test cases

At minimum, maintain automated or documented tests for:

- Encryption/decryption round trip for each supported message and streaming format.
- Reading legacy v1 and current v2 attachment fixtures.
- Rejection of malformed, truncated and tampered ciphertext.
- Correct behavior when SecretStream support is unavailable.
- Report access by authorized recipient, unauthorized recipient, revoked recipient and a user from another tenant.
- Grant/revoke/transfer access and historical report readability.
- Submission with and without identity fields and with different questionnaire configurations.
- Upload/download of multiple file types, large files and interrupted uploads.
- Temporary-file cleanup after success, failure and process restart.
- TOTP valid, invalid, expired and rate-limited cases.
- Logs and notifications containing no passwords, secrets, full report bodies or unnecessary identifying metadata.
- Backup restore including keys and historical encrypted files.

## 8. Security review rules for code changes

Changes touching any of the following require explicit security review:

- `backend/globaleaks/utils/crypto.py`
- `backend/globaleaks/utils/securetempfile.py`
- submission, identity, attachment and recipient handlers
- authentication/session code
- models/serializers and database migrations
- logging, notifications, reverse-proxy or deployment configuration
- key files, key generation, recovery and rotation procedures

Do not change a cryptographic format without a compatibility plan, test vectors, migration strategy and a verified recovery path.

## 9. Source references

Primary source paths reviewed or identified:

- `backend/globaleaks/utils/crypto.py`
- `backend/globaleaks/utils/securetempfile.py`
- `backend/globaleaks/handlers/whistleblower/submission.py`
- `backend/globaleaks/handlers/whistleblower/attachment.py`
- `backend/globaleaks/handlers/whistleblower/wbtip.py`
- `backend/globaleaks/handlers/recipient/rtip.py`
- `backend/globaleaks/handlers/admin/file.py`
- `backend/globaleaks/backend.py`
- `backend/globaleaks/settings.py`
- `backend/globaleaks/db/`

## 10. Assessment conclusion

The source contains modern authenticated-encryption mechanisms for supported report data/streaming paths, legacy decryption support, Curve25519-based asymmetric operations, Argon2id key derivation and TOTP verification. It also contains a separate temporary-file ChaCha20 implementation that should not be described as authenticated encryption.

This is a source-level inventory, not a claim that the deployed Rizeon environment is secure or that all data is encrypted. Deployment configuration, key custody, database/backups, logging, authorization and complete data flows remain to be verified.
