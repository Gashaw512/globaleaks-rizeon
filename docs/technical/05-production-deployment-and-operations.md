# RizeON Production Deployment and Operations Guide

**Audience:** Management, IT operations, application owners, security, developers and support  
**Environment:** Production Ubuntu 24.04.4 LTS  
**Application:** Official GlobaLeaks APT package with RizeON frontend customization  
**Server:** 172.16.23.22 (operator-provided)  
**Status:** Consolidated operating baseline; validate commands and actual server state before operational use.

## 1. Executive summary

RizeON production is documented as an official GlobaLeaks package installation. The backend, database integration, service lifecycle and package security updates are managed by the official GlobaLeaks package. RizeON frontend assets are built separately from the RizeON source repository and deployed into the package-managed client directory.

This model deliberately avoids editing installed Python backend files. It reduces backend maintenance divergence, but creates a controlled frontend-overlay responsibility: package upgrades may replace the customized frontend, so the RizeON frontend must be versioned, tested against the target backend and redeployed after upgrades when necessary.

This guide is a management and operations baseline, not proof that every listed control is already implemented.

## 2. Architecture and ownership

| Layer | Production component | Primary owner | Change authority |
|---|---|---|---|
| Operating system | Ubuntu 24.04.4 LTS | Infrastructure/IT operations | Approved OS patch process |
| Application backend | Official GlobaLeaks APT package | Application owner + operations | Approved package update |
| Database and application state | Managed by GlobaLeaks under `/var/globaleaks` per operator guide | Application owner + operations | Supported application/backup procedures |
| RizeON frontend | Built from `Gashaw512/globaleaks-rizeon` client source | RizeON development team | Reviewed frontend release |
| Configuration | `/etc/globaleaks` | Operations/security | Controlled configuration change |
| Persistent data | `/var/globaleaks` | Operations/data owner | Backup, retention and restore policy |
| Network/TLS | Host and any configured proxy/firewall | Network/security | Approved network change |
| Monitoring/backup | Host operations and backup platform | Operations | Scheduled operational control |

## 3. Production inventory

The operator's deployment record identifies:

| Item | Value |
|---|---|
| OS | Ubuntu 24.04.4 LTS |
| Server IP | 172.16.23.22 |
| Service | `globaleaks` |
| Web ports listed | 80/TCP, 443/TCP |
| SSH | 22/TCP |
| First initialization URL recorded | `https://172.16.23.22:8443` |
| Backend package path | `/usr/lib/python3/dist-packages/globaleaks` |
| Frontend package path | `/usr/share/globaleaks/client` |
| Data path | `/var/globaleaks` |
| Config path | `/etc/globaleaks` |

**Open item:** 8443 appears in the initialization notes while 443 is listed as the production HTTPS port. Operations must confirm actual listener and proxy configuration. Do not assume 8443 is closed or open without checking.

## 4. Installation and package management

The operator records installation using the official GlobaLeaks installer:

```bash
wget https://deb.globaleaks.org/install.sh
chmod +x install.sh
sudo ./install.sh
```

Before executing an installer in a managed production environment, verify its authenticity, current official installation instructions, package source and change approval. Prefer a documented and reproducible package installation procedure.

The package is expected to provide the GlobaLeaks backend/runtime, Python dependencies, database integration, service files, security configuration and packaged frontend. Confirm the exact installed package version after installation:

```bash
dpkg-query -W -f='${Package} ${Version}\n' globaleaks
sudo systemctl status globaleaks --no-pager
```

Do not manually edit `/usr/lib/python3/dist-packages/globaleaks`. Package updates can overwrite local edits and make security patching and rollback unreliable.

## 5. Frontend build and release management

The supplied developer procedure is:

```bash
git clone https://github.com/Gashaw512/globaleaks-rizeon.git
cd globaleaks-rizeon/client
npm install
grunt build
```

Before adopting this as a release command, confirm the current package scripts, lockfile and Grunt task definitions. For reproducible builds, use the dependency lockfile and the repository-approved clean-install command rather than allowing dependency versions to drift.

Release record must include:
- RizeON Git commit SHA;
- Node and npm versions;
- dependency lockfile hash;
- exact build command;
- build output directory;
- artifact checksum;
- target GlobaLeaks package version;
- build/test result and approver.

## 6. Frontend deployment procedure

The operator's deployment target is `/usr/share/globaleaks/client`. This is a package-managed directory; package upgrades may overwrite it.

A controlled deployment should:

1. Confirm the release is approved and tested against the target backend package version.
2. Confirm the build output directory and files.
3. Create a timestamped backup outside the target directory, with restricted permissions and sufficient disk space.
4. Deploy the complete approved build using a staging directory and a controlled replacement procedure.
5. Preserve ownership and permissions expected by the GlobaLeaks service.
6. Restart the service only if required by the deployment method; verify whether static assets are served dynamically or cached.
7. Test the application through the production URL.
8. Retain the previous frontend artifact for rollback.

The original guide's illustrative commands were:

```bash
sudo cp -r /usr/share/globaleaks/client \
  /usr/share/globaleaks/client.backup

sudo cp -r build/* /usr/share/globaleaks/client/
sudo systemctl restart globaleaks
sudo systemctl status globaleaks
```

These commands are not a complete atomic deployment procedure: repeated backup naming can overwrite or clutter prior backups, copying files over an existing directory can leave stale files, and ownership/permissions are not explicitly checked. Use a timestamped, reviewed deployment script for routine releases.

## 7. Production initialization and acceptance

The operator guide records the first initialization URL as `https://172.16.23.22:8443`. Confirm the current URL and certificate before proceeding.

Initial configuration includes:
- administrator account;
- organization information;
- whistleblowing workflow;
- notification settings;
- security settings.

Before go-live, complete and record the following acceptance tests:

| Test | Expected result | Evidence |
|---|---|---|
| HTTPS access | Valid trusted certificate and correct hostname | Browser/TLS check |
| Anonymous submission | Submission completes without unintended identity disclosure | Test report and privacy review |
| Recipient access | Only authorized recipient can access assigned report | Positive and negative access test |
| Whistleblower communication | Secure communication works as designed | End-to-end test |
| Attachment upload/download | Supported files are stored and retrieved correctly | Test file and result |
| Admin workflow | Configuration and user administration work | Test checklist |
| Notifications | Correct recipients; no sensitive content leakage | Sanitized mail review |
| Logs | No credentials or unnecessary whistleblower data | Log review |
| Backup/restore | Recovery succeeds on isolated test environment | Restore evidence |
| Monitoring | Service, disk and backup alerts operate | Alert test |

## 8. Data, configuration and backup

The operator identifies:
- `/var/globaleaks`: database, attachments, reports, files, logs, temporary data and encryption material;
- `/etc/globaleaks`: configuration.

These directories are business-critical. Never delete, relocate or manually alter them without a supported change and verified backup.

The supplied example is:

```bash
sudo mkdir -p /backup/globaleaks
sudo tar -czf /backup/globaleaks-$(date +%F).tar.gz \
  /var/globaleaks /etc/globaleaks
```

Treat this as an unvalidated archive example, not a complete backup policy. A live database may require application-aware or database-native backup steps to guarantee consistency. Confirm GlobaLeaks-supported backup procedures for the installed version.

A production backup policy must define:
- backup frequency and recovery point objective (RPO);
- recovery time objective (RTO);
- application-consistent database backup;
- attachments and other persistent files;
- configuration and required encryption/recovery keys;
- encryption at rest and in transit;
- restricted backup access;
- off-host/off-site copy;
- retention and secure disposal;
- monitoring and failure alerts;
- regular isolated restore tests.

Do not publish the expected recovery time of 30–60 minutes as a service commitment until measured through a timed recovery exercise.

## 9. Restore and disaster recovery

The supplied guide's high-level sequence is:
1. Prepare a supported Ubuntu server.
2. Install the compatible GlobaLeaks package.
3. Stop the service.
4. Restore the application data and configuration using the validated backup procedure.
5. Restore the approved RizeON frontend build.
6. Start the service.
7. Validate the complete whistleblowing workflow.

Before declaring recovery complete, verify:
- package version compatibility;
- ownership and permissions;
- database integrity;
- required encryption keys and ability to decrypt historical reports/attachments;
- TLS and DNS/network configuration;
- administrator and recipient access;
- submission and notification workflows;
- monitoring and backup scheduling.

A restore must be tested on an isolated environment before it is relied upon for production.

## 10. Package update and rebranding procedure

The operator's update example is:

```bash
sudo apt update
sudo apt upgrade globaleaks
```

Before a production package update:
1. Review official release notes and security advisories.
2. Record current package version and RizeON frontend artifact.
3. Take and verify the coordinated backup.
4. Test the update in staging against a production-like data copy.
5. Review database migrations and historical report/attachment decryption.
6. Obtain approval and schedule the maintenance window.

After the package update:
1. Verify service health and listeners.
2. Verify the backend version.
3. Determine whether package update replaced the RizeON frontend.
4. Deploy the approved frontend build compatible with the new backend.
5. Test all critical workflows and inspect logs.
6. Record final versions and approval.

Do not blindly copy an old frontend build after a backend update. A frontend built for a previous API may be incompatible.

## 11. Daily and monthly operations

### Daily checks

```bash
sudo systemctl status globaleaks --no-pager
df -h
free -h
sudo journalctl -u globaleaks --no-pager -n 100
```

Use `htop` if installed to inspect process/resource usage. Confirm backup job success and alert status through the chosen backup platform.

### Monthly checks

- OS and GlobaLeaks security updates;
- disk and memory trends;
- service failures and error logs;
- backup completion and restore-test schedule;
- certificate validity and renewal;
- administrator/recipient account review;
- firewall and exposed-port review;
- dependency/security advisories;
- frontend source/build provenance;
- open vulnerabilities and operational incidents.

## 12. Network and firewall governance

The operator's intended public services are HTTP 80, HTTPS 443 and SSH 22. The firewall example is:

```bash
sudo ufw allow 22/tcp
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw enable
```

Before enabling or changing a firewall remotely, confirm SSH access is allowed from approved management sources and that console/out-of-band recovery exists. Prefer source-restricted SSH rules over unrestricted access. Do not open 8443 unless the verified production design requires it. Confirm IPv4 and IPv6 policy and any upstream network firewall.

## 13. Time synchronization

The operator records:

```bash
timedatectl
sudo timedatectl set-ntp true
```

Time synchronization supports reliable timestamps, certificate validation, log correlation and time-based authentication. Confirm the host's approved time source and monitoring.

## 14. Security and governance rules

**Never:**
- edit installed backend package files manually;
- delete or casually move `/var/globaleaks`;
- develop or test directly on production;
- store credentials, private keys or production data in Git;
- expose the WSL development service publicly;
- assume a backup is valid without restore testing;
- redeploy a frontend without backend compatibility testing.

**Always:**
- use approved change control;
- back up before package, data or frontend changes;
- test on staging;
- record package version and frontend source commit;
- protect configuration, keys and backups;
- verify service, network and user workflows after change;
- keep rollback artifacts;
- document incidents and lessons learned.

## 15. Management roles and approvals

| Role | Responsibility |
|---|---|
| Business/system owner | Owns service purpose, risk acceptance, availability and go-live approval |
| Application owner | Owns GlobaLeaks configuration, workflow and functional acceptance |
| Development team | Owns RizeON frontend source, builds, tests and release artifacts |
| IT operations | Owns OS, package lifecycle, service, storage, backup and restore |
| Security | Reviews access, privacy, network, vulnerabilities, logs and incidents |
| Data/privacy owner | Defines retention, access to reports, disclosure and deletion requirements |
| Change approver | Authorizes production package/frontend changes and rollback decisions |

For a small team, one person may hold multiple roles, but approvals and evidence should remain explicit.

## 16. Operational KPIs

Management should review:
- service availability and incident duration;
- successful backup percentage;
- latest successful restore-test date;
- unresolved critical/high vulnerabilities;
- package and frontend version currency;
- failed submissions/attachment errors;
- unauthorized access alerts;
- disk capacity and growth;
- time to deploy a security update;
- time to restore service in exercises.

Do not set numerical targets until service requirements and baseline measurements are agreed.

## 17. Outstanding actions before production assurance

- [ ] Verify actual package version and official package source.
- [ ] Resolve the 443 versus 8443 listener/topology question.
- [ ] Confirm TLS certificate and reverse-proxy configuration.
- [ ] Confirm the deployed RizeON frontend source commit and artifact.
- [ ] Replace illustrative copy commands with a tested deployment script.
- [ ] Validate application-consistent backup method.
- [ ] Encrypt backups and store an off-host copy.
- [ ] Perform and document full restore/decryption exercise.
- [ ] Define RPO, RTO, retention and incident responsibilities.
- [ ] Complete security, privacy and workflow acceptance before go-live.

## 18. Related technical documents

- [Architecture and Codebase Map](01-architecture-and-codebase-map.md)
- [Customization Register](02-customization-register.md)
- [Upstream Compatibility Matrix](03-upstream-compatibility-matrix.md)
- [Security and Cryptography Register](04-security-and-cryptography-register.md)
- [WSL2 Development Environment Guide](06-wsl2-development-environment.md)
- [Architecture Evolution and Enhancement Roadmap](07-architecture-evolution-roadmap.md)
