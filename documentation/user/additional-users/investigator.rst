Investigator
============

Investigator is a separate user role for investigation staff. An investigator account does not receive recipient access to original submissions, reporter identity, or report attachments. Access to recipient report APIs is denied by the backend.

Investigator-specific HTTPS and IP access restrictions can be configured by an administrator under Network settings.

Receivers can assign a report to an investigator and prepare a separate investigation disclosure. Investigators can access only cases assigned to their account after the disclosure is approved. The investigator workspace can display the approved summary, disclosed content, and selected investigation attachments, and supports investigator notes and progress updates.

The backend checks the current assignment and disclosure approval for investigator case and attachment requests. It does not grant investigator access to recipient report APIs. A receiver's case access is also checked against the current report access relationship; transferring the report transfers its investigation ownership to the receiving user, and revoking report access removes the former receiver's case access.

Investigation disclosure and note text are currently stored in the database using the investigation model's text fields. This documentation does not assert field-level encryption at rest. Deployments must protect the database and backups using their approved storage controls until investigation data receives application-level encryption.

Investigator findings and progress are recorded separately from the whistleblower conversation. The current workflow does not provide a receiver approval/reopening stage for findings, immutable disclosure versions, or investigator-to-receiver questions. Case records linked to an investigator, receiver, assignment, or note author cannot be deleted through administrator user deletion; deactivate the account or reassign the investigation instead.
