"""Encrypt investigation values that were stored as plaintext in schema v70."""
import json

from globaleaks.db.migrations.update import MigrationBase
from globaleaks.utils.crypto import GCE


PREFIX = 'GCE1:'


class MigrationScript(MigrationBase):
    def _user(self, user_id):
        User = self.model_from['User']
        user = self.session_old.query(User).filter(User.id == user_id).one_or_none()
        if user is None or not user.crypto_pub_key:
            raise RuntimeError('Cannot encrypt legacy investigation data for an account without an application key')
        return user

    def _encrypt(self, value, users, kind='text'):
        if not value or value.startswith(PREFIX):
            return value
        recipients = {}
        for user in users:
            if not user.crypto_pub_key:
                raise RuntimeError('Cannot encrypt legacy investigation data for an account without an application key')
            recipients[user.id] = GCE.content_encrypt_b64(user.crypto_pub_key, value)
        return PREFIX + json.dumps({'__kind': kind, 'recipients': recipients}, separators=(',', ':'))

    def mapping(self, model_name, old_obj):
        mapping = super().mapping(model_name, old_obj)

        if model_name == 'Investigation':
            needs_receiver = any(value and not value.startswith(PREFIX)
                                 for value in (old_obj.assignment_reason, old_obj.findings))
            receiver = self._user(old_obj.receiver_id) if needs_receiver else None
            investigator = self._user(old_obj.investigator_id) if old_obj.findings and not old_obj.findings.startswith(PREFIX) else None
            mapping['assignment_reason'] = self._encrypt(old_obj.assignment_reason, [receiver] if receiver else [])
            findings_recipients = [user for user in (receiver, investigator) if user]
            mapping['findings'] = self._encrypt(old_obj.findings, findings_recipients, 'findings')

        elif model_name == 'InvestigationAssignment':
            assigned_by = self._user(old_obj.assigned_by) if old_obj.assignment_reason and not old_obj.assignment_reason.startswith(PREFIX) else None
            mapping['assignment_reason'] = self._encrypt(old_obj.assignment_reason, [assigned_by] if assigned_by else [])

        elif model_name == 'InvestigationDisclosure':
            Investigation = self.model_from['Investigation']
            investigation = self.session_old.query(Investigation).filter(
                Investigation.id == old_obj.investigation_id
            ).one()
            values_need_encryption = any(value and not value.startswith(PREFIX)
                                         for value in (old_obj.summary, old_obj.content))
            users = [self._user(investigation.receiver_id), self._user(investigation.investigator_id)] if values_need_encryption else []
            mapping['summary'] = self._encrypt(old_obj.summary, users)
            mapping['content'] = self._encrypt(old_obj.content, users)

        elif model_name == 'InvestigationNote' and old_obj.content and not old_obj.content.startswith(PREFIX):
            mapping['content'] = self._encrypt(old_obj.content, [self._user(old_obj.author_id)], 'note')

        return mapping
