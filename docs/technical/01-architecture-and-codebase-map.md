# RizeON Architecture and Codebase Map

**Status:** Architecture baseline incorporating the supplied production and WSL2 operating guide  
**Repository baseline:** `main` at `7e39533823d747451d7f94936d816046466f4e0a`  
**Prepared:** 2026-12-10  
**Assurance:** Production topology is based on the operator-provided deployment guide; source/runtime version matching is not yet independently verified.

## 1. Executive architecture statement

RizeON currently has two distinct operating environments:

1. **Production:** Ubuntu 24.04.4 LTS, using the official GlobaLeaks APT package for the backend/runtime, service management and application data. RizeON branding is built from the repository's client source and deployed as frontend static assets into the package-managed client directory.
2. **Development:** a source checkout on a Windows workstation using Ubuntu WSL2. The developer starts the GlobaLeaks backend from the repository's Python environment and builds/tests the client separately.

The production backend is therefore **not described as a custom backend deployment**. The current documented customization boundary is primarily the frontend. The Git repository contains backend source, but that alone does not prove the production server runs that backend source or that it matches the installed APT package version.

The frontend and backend are separate deployable layers, but not independent applications: the frontend depends on compatible backend APIs, authentication/session behavior, response schemas and static asset conventions.

## 2. Production logical architecture

```text
                 Whistleblowers / Recipients / Administrators
                                  |
                                HTTPS
                                  |
                       Ubuntu 24.04.4 LTS
                           172.16.23.22
                                  |
                       Official GlobaLeaks APT
                    +-----------------------------+
                    | GlobaLeaks service/runtime   |
                    | Python backend and APIs     |
                    | Database integration        |
                    | Background services/jobs   |
                    | Packaged client directory  |
                    +-----------------------------+
                                  |
                     RizeON frontend static assets
                     deployed into packaged client
                                  |
                 /var/globaleaks + /etc/globaleaks
                  reports, attachments, DB, config,
                    logs, temporary and key material
```

### 2.1 Production facts supplied by the operator

| Item | Documented value |
|---|---|
| OS | Ubuntu 24.04.4 LTS |
| Server address | 172.16.23.22 |
| Installation model | Official GlobaLeaks APT package |
| Service name | `globaleaks` |
| Backend package path | `/usr/lib/python3/dist-packages/globaleaks` |
| Packaged frontend path | `/usr/share/globaleaks/client` |
| Application data | `/var/globaleaks` |
| Configuration | `/etc/globaleaks` |
| Documented external ports | 80/TCP and 443/TCP |
| SSH management | 22/TCP |
| First-initialization URL in guide | `https://172.16.23.22:8443` |

**Port clarification required:** the deployment notes identify 80/443 as production web ports but also identify 8443 for first initialization. These may describe different phases or a different listener arrangement. Confirm actual listeners, reverse-proxy/TLS topology and firewall policy on the server before treating all of these as current production exposure.

### 2.2 Production component responsibilities

| Component | Responsibility | Ownership/update source |
|---|---|---|
| GlobaLeaks backend/runtime | REST API, business logic, authentication, report handling, database access and background processing | Official APT package, per supplied deployment guide |
| Database and application state | Stores application data and report-related records | Managed by GlobaLeaks under application data |
| RizeON frontend | Browser UI, branding, client-side workflows and presentation | Built from RizeON repository's `client/` |
| Configuration | Runtime settings and deployment configuration | `/etc/globaleaks` |
| Persistent application data | Database, reports, attachments, logs, temporary data and encryption material as described by operator | `/var/globaleaks` |
| TLS/network edge | HTTPS entry and HTTP redirect/serving, exact topology to verify | Production host/proxy/package configuration |

## 3. Development architecture: Windows + WSL2

The development environment is separate from production:

```text
Windows workstation
       |
       +-- Browser: https://localhost:8443
       |
       +-- Windows Firewall / WSL networking
                    |
              Ubuntu WSL2
                    |
       ~/globaleaks-whistleblowing-software
                    |
          backend/ Python environment
          bin/globaleaks -z -n --ip 0.0.0.0
                    |
             local test backend
                    |
          client/ frontend source
                    |
             Grunt build
                    |
             build/ output
```

The documented WSL startup command is:

```bash
cd ~/globaleaks-whistleblowing-software/backend
source env/bin/activate
bin/globaleaks -z -n --ip 0.0.0.0
```

The `--ip 0.0.0.0` binding makes the process listen on all IPv4 interfaces available in that environment. It is useful for Windows-to-WSL access but is broader than loopback-only binding. Use it only in the trusted development environment, and restrict Windows Firewall exposure to the intended interface/source. Do not copy this development binding into production without an explicit network design.

The optional launcher described by the operator is `~/start-globaleaks.sh`; it activates the backend virtual environment and starts the same command. Its hard-coded home path must be adjusted if the Linux username or checkout path changes.

## 4. Repository code map

The GitHub repository `Gashaw512/globaleaks-rizeon` contains both backend and frontend source. Production deployment notes currently describe only the frontend as the customized layer.

| Repository path | Role | Production relationship |
|---|---|---|
| `backend/` | Python backend source, handlers, models, utilities and migrations | Present in repo; not established as the source installed on production |
| `client/` | Browser application source and build configuration | Source for RizeON frontend build, per operator guide |
| `brand/` | Brand assets | Inspect whether included by the frontend build |
| `documentation/` | Product/developer documentation | Documentation source |
| `debian/` | Debian packaging material | Not necessarily used by the production APT install |
| `docker/` | Container build/runtime material | Not the documented production installation model |
| `scripts/` | Development/build/maintenance scripts | Inspect before use |
| `keys/` | Key-related repository material | Inspect contents and provenance; never assume production secrets belong here |
| `.github/` | CI and repository automation | Source quality/release automation |

### 4.1 Backend source areas

- `backend/globaleaks/backend.py`: application lifecycle and service startup/shutdown.
- `backend/globaleaks/settings.py`: runtime defaults and paths.
- `backend/globaleaks/db/`: database initialization and migrations.
- `backend/globaleaks/models/`: database/domain models and serializers.
- `backend/globaleaks/rest/`: REST infrastructure.
- `backend/globaleaks/handlers/`: role- and feature-oriented API handlers.
- `backend/globaleaks/utils/crypto.py`: cryptographic helpers and streaming formats.
- `backend/globaleaks/utils/securetempfile.py`: temporary-file abstraction.
- `backend/globaleaks/jobs/` and `services/`: background work and services.

### 4.2 Frontend source areas

The inspected client manifest identifies an Angular/TypeScript frontend with Grunt-based build workflow in the operator's deployment notes. Verify current package scripts and build output before changing commands. The operator reports that `grunt build` produces deployable files under a build directory.

Frontend build inputs and generated output must be distinguished:
- Source: tracked client files in the repository.
- Dependencies: package manifests and lockfiles.
- Generated output: build directory, not the authoritative source.
- Production target: `/usr/share/globaleaks/client`, package-managed and therefore liable to be replaced by package upgrades.

## 5. Interface boundary and compatibility

The main contract between the RizeON frontend and the official GlobaLeaks backend is the backend's HTTP API and its expected static-client integration. Frontend-only customization is lower risk than backend modification, but it can still fail if upstream changes:
- API paths, request/response schemas or validation rules;
- authentication, session or CSRF behavior;
- role/permission semantics;
- translation keys, route names or frontend runtime configuration;
- asset paths, service-worker behavior or build conventions.

Therefore, every frontend release must be tested against the exact backend package version installed in production, not merely against whichever backend happens to be in the developer checkout.

## 6. Production paths and handling rules

| Path | Documented contents | Handling rule |
|---|---|---|
| `/usr/lib/python3/dist-packages/globaleaks` | Package-installed backend | Do not patch manually; package updates may overwrite changes |
| `/usr/share/globaleaks/client` | Packaged client static files | Backup before replacing; package upgrades may overwrite branding |
| `/var/globaleaks` | Database, reports, attachments, files, logs, temporary data and encryption material (operator description) | Critical persistent data; never delete casually; backup/restore as a coordinated set |
| `/etc/globaleaks` | Configuration | Protect permissions and secrets; include in protected backup |
| `/backup/globaleaks` | Operator's proposed backup location | Verify access controls, retention, encryption and off-host copy |

## 7. Deployment lifecycle

### Frontend-only release

1. Develop and review client changes on the workstation.
2. Install dependencies using the repository's documented/locked process.
3. Run the frontend build and tests.
4. Confirm generated output is complete and matches the target backend version.
5. Back up the currently deployed client directory.
6. Deploy the new static assets.
7. Restart the service only if required by the tested deployment procedure.
8. Verify HTTPS, login, submission, recipient workflows and browser console/network errors.
9. Retain a rollback copy until acceptance.

### Backend or package update

Backend changes are not part of the current documented frontend-only deployment. Use the official package update process and a separate controlled change plan. Do not deploy a locally modified backend by copying files into the Python package directory.

## 8. Key architectural risks

| Risk | Consequence | Management control |
|---|---|---|
| Frontend/backend version mismatch | Broken workflows or security controls | Record exact APT package version and test client against it |
| Package upgrade overwrites branding | RizeON UI disappears or reverts | Rebuild/redeploy reviewed frontend after upgrade |
| Backend source differs from production package | Incorrect assumptions during development | Record package version, source tag/commit and build provenance |
| Backup omits keys or attachments | Permanent data loss or unreadable reports | Coordinated backup and restore test |
| 8443/443 topology misunderstood | Exposure or service outage | Verify listeners, proxy and firewall on host |
| WSL binds to all interfaces | Unintended development service exposure | Restrict firewall and avoid public/LAN exposure |
| Manual production backend edits | Unmanaged drift and failed package upgrades | Keep production backend package-managed |

## 9. Open verification items

- [ ] Record installed GlobaLeaks package version and package origin on production.
- [ ] Establish the exact upstream source tag/commit corresponding to that package.
- [ ] Record the RizeON frontend source commit and build artifact hash deployed to production.
- [ ] Verify actual listening ports and whether a reverse proxy is present.
- [ ] Verify whether the package's own frontend is replaced entirely or selectively overlaid.
- [ ] Confirm whether production uses the same backend configuration as the WSL test environment.
- [ ] Map the complete frontend API usage against the production backend version.
- [ ] Verify backup encryption, off-host storage, retention and restore procedure.

## 10. Related documents

- [Production Deployment and Operations Guide](05-production-deployment-and-operations.md)
- [WSL2 Development Environment Guide](06-wsl2-development-environment.md)
- [Customization Register](02-customization-register.md)
- [Upstream Compatibility Matrix](03-upstream-compatibility-matrix.md)
- [Security and Cryptography Register](04-security-and-cryptography-register.md)
