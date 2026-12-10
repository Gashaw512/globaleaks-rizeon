# RizeON Architecture Evolution and Enhancement Roadmap

**Audience:** Executive management, product owner, application owner, security, operations and development  
**Status:** Strategic proposal based on the documented production model; not an approved implementation plan  
**Prepared:** 2026-12-10

## 1. Executive direction

The recommended direction is to preserve GlobaLeaks as the trusted whistleblowing intake and secure reporting foundation while evolving RizeON into a governed enterprise workflow platform around it.

The current production model has a valuable separation:
- official package-managed backend;
- RizeON-controlled frontend;
- application data/configuration managed in defined server locations.

Preserve this boundary unless a concrete business requirement cannot be delivered through supported configuration or a frontend-level change. Backend changes should be introduced only when justified, documented, tested and supportable through upstream upgrades.

## 2. Target architecture principles

1. **Protect the reporting channel first.** Anonymous submission, confidentiality, report access and secure communication are foundational controls, not optional modules.
2. **Keep the core stable.** Avoid modifying GlobaLeaks submission, identity, authentication, cryptography and attachment internals without a strong requirement and security review.
3. **Separate workflow enhancements.** Investigation management, assignment, SLA and management reporting should be designed as clearly bounded capabilities.
4. **Use supported interfaces.** Prefer documented APIs, configuration and integration points; verify API stability and authentication before depending on them.
5. **Keep data ownership explicit.** Define which system is authoritative for whistleblower reports, investigation records, evidence metadata, organizational units and audit events.
6. **Make security measurable.** Every capability must have authorization tests, audit requirements, retention rules and operational ownership.
7. **Maintain upgradeability.** Track upstream version, RizeON frontend version, API compatibility and any backend patch set.

## 3. Proposed logical capability model

```text
                    Users and Organization
                             |
                      RizeON Experience
                  (branding, forms, navigation)
                             |
                GlobaLeaks secure reporting core
             (submission, identity, communication,
                recipient access, attachments)
                             |
                  Controlled integration boundary
                             |
          +------------------+-------------------+
          |                  |                   |
   Case / Investigation  Organization &      Reporting /
       Workflow           Assignment          Management
          |                  |                   |
          +------------------+-------------------+
                             |
                 Audit, policy and security
                             |
             Operations, backup, monitoring, DR
```

This is a target capability model, not a claim that all modules currently exist. The integration boundary must be selected after reviewing the installed GlobaLeaks version and supported APIs.

## 4. Future capability roadmap

### Phase 0 — operational foundation

**Objective:** Make the existing platform supportable and recoverable.

Deliverables:
- production package/version inventory;
- frontend build provenance;
- API compatibility test set;
- approved frontend deployment script;
- encrypted and off-host backups;
- tested restore including historical report decryption;
- TLS/network exposure review;
- administrator and recipient access review;
- documented RPO/RTO and incident ownership.

**Exit gate:** Operations can reproduce a frontend release and restore the platform from a tested backup.

### Phase 1 — enterprise workflow requirements

**Objective:** Define business requirements before extending the data model.

Potential capabilities:
- department and organizational-unit mapping;
- report assignment and ownership;
- investigator work queues;
- status and sub-status governance;
- conflict-of-interest declaration and reassignment;
- escalation rules;
- configurable SLA clocks and breach alerts;
- action history and accountable audit trail.

Deliverables:
- process maps;
- role/permission matrix;
- data classification and retention schedule;
- workflow state model;
- integration/API feasibility assessment;
- acceptance criteria and measurable KPIs.

**Exit gate:** Business owner, security and technical owner approve requirements and authorization model.

### Phase 2 — controlled investigation workflow

**Objective:** Add investigation operations without weakening anonymous intake.

Possible implementation boundaries:
- separate investigation records linked to an internal report reference;
- assignment and department ownership;
- controlled investigator notes and actions;
- escalation and SLA tracking;
- immutable or tamper-evident audit events where justified;
- explicit access separation between intake recipients and investigation teams.

Security requirements:
- least privilege and separation of duties;
- access checks at every API operation;
- no accidental disclosure of whistleblower identity;
- conflict-of-interest handling;
- retention and legal-hold policy;
- audit of view, export, assignment and disclosure events.

Do not assume the existing platform's roles automatically satisfy the enterprise authorization model.

### Phase 3 — enterprise integration and management insight

Potential capabilities:
- enterprise identity/SSO integration if supported and justified;
- SIEM export with privacy-aware event filtering;
- email/SMS notification integration with content minimization;
- management dashboards based on aggregate/non-identifying data;
- controlled data export and reporting;
- organizational directory synchronization.

Each integration requires a threat model, data-sharing agreement, authentication design and failure-mode handling.

### Phase 4 — scale, resilience and assurance

Potential work:
- capacity and load testing;
- high availability and disaster recovery design;
- storage lifecycle and archival strategy;
- formal security assessment and penetration testing;
- dependency and vulnerability management;
- release automation and artifact signing;
- periodic access recertification;
- independent recovery exercises.

Do not claim HA, immutable evidence, end-to-end key governance or compliance certification until designed, implemented and tested.

## 5. Architecture decision rules

| Decision | Default position | When to deviate |
|---|---|---|
| Frontend branding | Keep in RizeON client source | Only if package architecture requires another supported method |
| Backend behavior | Prefer official GlobaLeaks behavior/configuration | A documented business requirement cannot be met otherwise |
| Investigation data | Separate bounded module where feasible | If official supported extension/API requires a different design |
| Database changes | Avoid direct production/manual changes | Only through reviewed application migrations |
| Identity and crypto | Preserve upstream security behavior | Only after threat model, compatibility tests and security approval |
| Integrations | API/service boundary with least privilege | When supported native integration is demonstrably safer |
| Reporting | Aggregate and minimize identifying data | Identifiable reporting only with explicit lawful purpose and access controls |

## 6. Governance and decision rights

| Decision | Accountable role |
|---|---|
| Product scope and business priority | Executive sponsor / product owner |
| Whistleblowing workflow and acceptance | Business/system owner |
| Architecture and technical standards | Technical lead / architect |
| Security/privacy acceptance | Security and privacy owner |
| Production infrastructure and recovery | IT operations |
| Source changes and release artifacts | Development lead |
| Production release/rollback | Change approver with operations and application owner |

High-risk changes involving anonymity, authentication, report access, encryption, key handling, attachments or migrations require security review before release.

## 7. Management KPIs

Agree measurable baselines before setting targets:
- service availability;
- submission completion/error rate;
- time from report receipt to assignment;
- SLA compliance and overdue case count;
- unauthorized access incidents;
- backup success and restore-test success;
- time to deploy critical security updates;
- unresolved high/critical vulnerabilities;
- frontend/backend compatibility test pass rate;
- time to recover service in exercises.

Management dashboards should avoid exposing whistleblower identity or unnecessary report details.

## 8. Key risks and mitigations

| Risk | Business impact | Mitigation |
|---|---|---|
| Upstream package update breaks custom frontend | Service disruption | Compatibility tests and controlled re-overlay |
| Frontend built against wrong backend version | Workflow failures | Pin backend version in frontend release record |
| Custom backend fork grows without register | Delayed security updates | Minimize patches and maintain compatibility matrix |
| Weak department/role boundaries | Confidentiality breach | Formal permission matrix and negative tests |
| Lost keys or incomplete backups | Historical reports inaccessible | Coordinated backup and restore/decryption exercise |
| Uncontrolled integrations | Data leakage | API threat model and least-privilege credentials |
| Premature feature expansion | Increased complexity and cost | Phase-gated roadmap and business acceptance |

## 9. Architecture decision record template

For every material architecture decision, record:
- decision ID and date;
- problem/business requirement;
- options considered;
- selected approach and rationale;
- security/privacy impact;
- upstream compatibility impact;
- data migration impact;
- owner and approver;
- tests and rollout plan;
- rollback strategy;
- review date.

## 10. Immediate management priorities

1. Confirm exact production GlobaLeaks package version.
2. Confirm the actual public listener/TLS topology (80, 443 and whether 8443 is active).
3. Record the deployed frontend commit and artifact checksum.
4. Validate backup consistency, encryption, off-host retention and restore.
5. Approve a frontend/backend compatibility test checklist.
6. Define business requirements for investigation ownership, department assignment, escalation and SLA.
7. Keep new backend modifications out of production until their business need, security impact and upgrade cost are approved.

## 11. Final recommendation

Keep the official GlobaLeaks backend package as the stable secure-reporting foundation while RizeON owns the frontend experience and develops enterprise workflow capabilities in controlled stages. Expand into backend customization only when requirements, supported interfaces and security review demonstrate that it is necessary.

This approach preserves upstream security-update benefits, reduces operational divergence and gives management a staged path from a branded whistleblowing platform toward an enterprise case-management capability.
