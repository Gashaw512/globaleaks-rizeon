from twisted.internet.defer import inlineCallbacks

from globaleaks import models
from globaleaks.handlers import investigation
from globaleaks.jobs.delivery import Delivery
from globaleaks.orm import transact
from globaleaks.rest import errors
from globaleaks.tests import helpers
from globaleaks.utils.utility import uuid4


@transact
def revoke_receiver_tip(session, receiver_id, internaltip_id):
    session.query(models.ReceiverTip).filter_by(
        receiver_id=receiver_id,
        internaltip_id=internaltip_id
    ).delete(synchronize_session=False)


@transact
def deactivate_user(session, user_id):
    session.query(models.User).filter_by(id=user_id).update({'enabled': False})


@transact
def get_investigation_audit_events(session, investigation_id):
    return [entry.type for entry in session.query(models.AuditLog).filter(
        models.AuditLog.object_id == investigation_id
    )]


class TestInvestigationAudit(helpers.TestHandlerWithPopulatedDB):
    @inlineCallbacks
    def setUp(self):
        yield helpers.TestHandlerWithPopulatedDB.setUp(self)
        yield self.perform_full_submission_actions()
        yield Delivery().run()

    @inlineCallbacks
    def test_investigator_case_and_attachment_access_are_audited(self):
        report = (yield self.get_rtips())[0]
        investigator_id = self.dummyInvestigator['id']
        assigned = yield investigation.db_assign_investigation(1, self.dummyReceiver_1['id'], {
            'internaltip_id': report['id'],
            'investigator_id': investigator_id,
            'reason': 'Audit test'
        })
        attachment_id = uuid4()
        yield investigation.db_save_disclosure(1, self.dummyReceiver_1['id'], assigned['id'], {
            'summary': 'Test disclosure',
            'content': 'Approved test information',
            'attachment_ids': [],
            'approved': True
        }, [{
            'id': attachment_id,
            'investigator_id': investigator_id,
            'name': 'evidence.txt',
            'wrapped_file_key': 'test-wrapped-key'
        }])

        yield investigation.db_investigator_case(1, investigator_id, assigned['id'])
        attachment = yield investigation.db_investigator_attachment(1, investigator_id, assigned['id'], attachment_id)

        self.assertEqual(attachment['name'], 'evidence.txt')
        events = yield get_investigation_audit_events(assigned['id'])
        self.assertIn('investigation_access', events)
        self.assertIn('investigation_attachment_access', events)

    @inlineCallbacks
    def test_receiver_loses_investigation_access_when_report_access_is_revoked(self):
        report = (yield self.get_rtips())[0]
        assigned = yield investigation.db_assign_investigation(1, self.dummyReceiver_1['id'], {
            'internaltip_id': report['id'],
            'investigator_id': self.dummyInvestigator['id'],
            'reason': 'Revocation test'
        })

        yield revoke_receiver_tip(self.dummyReceiver_1['id'], report['id'])
        yield self.assertFailure(
            investigation.db_receiver_investigation(1, self.dummyReceiver_1['id'], assigned['id']),
            errors.ResourceNotFound
        )

    @inlineCallbacks
    def test_deactivated_investigator_loses_existing_case_access(self):
        report = (yield self.get_rtips())[0]
        assigned = yield investigation.db_assign_investigation(1, self.dummyReceiver_1['id'], {
            'internaltip_id': report['id'],
            'investigator_id': self.dummyInvestigator['id'],
            'reason': 'Deactivation test'
        })
        yield investigation.db_save_disclosure(1, self.dummyReceiver_1['id'], assigned['id'], {
            'summary': 'Approved summary',
            'content': 'Approved content',
            'attachment_ids': [],
            'approved': True
        }, [])

        yield deactivate_user(self.dummyInvestigator['id'])
        yield self.assertFailure(
            investigation.db_investigator_case(1, self.dummyInvestigator['id'], assigned['id']),
            errors.ResourceNotFound
        )
