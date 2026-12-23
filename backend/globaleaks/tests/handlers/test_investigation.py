from twisted.internet.defer import inlineCallbacks

from globaleaks import models
from globaleaks.handlers import investigation
from globaleaks.handlers.recipient import rtip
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
def stored_disclosure_text(session, investigation_id):
    disclosure = session.query(models.InvestigationDisclosure).filter_by(investigation_id=investigation_id).one()
    return disclosure.summary, disclosure.content


@transact
def has_comment_content(session, internaltip_id, content):
    return session.query(models.Comment).filter_by(internaltip_id=internaltip_id, content=content).count() > 0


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

        investigator_case = yield investigation.db_investigator_case(1, investigator_id, assigned['id'], helpers.USER_PRV_KEY)
        receiver_case = yield investigation.db_receiver_investigation(1, self.dummyReceiver_1['id'], assigned['id'], helpers.USER_PRV_KEY)
        attachment = yield investigation.db_investigator_attachment(1, investigator_id, assigned['id'], attachment_id)
        stored_summary, stored_content = yield stored_disclosure_text(assigned['id'])

        self.assertEqual(attachment['name'], 'evidence.txt')
        self.assertEqual(investigator_case['summary'], 'Test disclosure')
        self.assertEqual(investigator_case['disclosure'], 'Approved test information')
        self.assertEqual(receiver_case['disclosure_versions'][0]['version'], 1)
        self.assertTrue(receiver_case['disclosure_versions'][0]['approved'])
        self.assertEqual(receiver_case['disclosure_versions'][0]['content'], 'Approved test information')
        self.assertNotIn('Test disclosure', stored_summary)
        self.assertNotIn('Approved test information', stored_content)
        events = yield get_investigation_audit_events(assigned['id'])
        self.assertIn('investigation_access', events)
        self.assertIn('investigation_attachment_access', events)

    @inlineCallbacks
    def test_internal_messages_are_separate_from_whistleblower_comments(self):
        report = (yield self.get_rtips())[0]
        investigator_id = self.dummyInvestigator['id']
        receiver_id = self.dummyReceiver_1['id']
        assigned = yield investigation.db_assign_investigation(1, receiver_id, {
            'internaltip_id': report['id'],
            'investigator_id': investigator_id,
            'reason': 'Internal communication test'
        })
        yield investigation.db_save_disclosure(1, receiver_id, assigned['id'], {
            'summary': 'Internal communication test',
            'content': 'Only disclosed information',
            'attachment_ids': [],
            'approved': True
        }, [])
        yield investigation.db_investigation_message(1, investigator_id, 'investigator', assigned['id'], 'Please clarify the timeline.')

        receiver_case = yield investigation.db_receiver_investigation(1, receiver_id, assigned['id'], helpers.USER_PRV_KEY)
        investigator_case = yield investigation.db_investigator_case(1, investigator_id, assigned['id'], helpers.USER_PRV_KEY)
        self.assertEqual(receiver_case['messages'][0]['content'], 'Please clarify the timeline.')
        self.assertEqual(investigator_case['messages'][0]['content'], 'Please clarify the timeline.')
        self.assertFalse((yield has_comment_content(report['id'], 'Please clarify the timeline.')))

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
            investigation.db_receiver_investigation(1, self.dummyReceiver_1['id'], assigned['id'], helpers.USER_PRV_KEY),
            errors.ResourceNotFound
        )

    @inlineCallbacks
    def test_report_transfer_moves_case_owner_and_revokes_old_receiver(self):
        report = (yield self.get_rtips())[0]
        receiver_id = self.dummyReceiver_1['id']
        successor_id = self.dummyReceiver_2['id']
        assigned = yield investigation.db_assign_investigation(1, receiver_id, {
            'internaltip_id': report['id'],
            'investigator_id': self.dummyInvestigator['id'],
            'reason': 'Transfer ownership test'
        })
        yield investigation.db_save_disclosure(1, receiver_id, assigned['id'], {
            'summary': 'Transfer summary', 'content': 'Transfer content', 'attachment_ids': [], 'approved': True
        }, [])
        yield rtip.revoke_tip_access(1, receiver_id, report['id'], successor_id)
        yield rtip.transfer_tip_access(1, receiver_id, helpers.USER_PRV_KEY, report['id'], successor_id)

        successor_case = yield investigation.db_receiver_investigation(1, successor_id, assigned['id'], helpers.USER_PRV_KEY)
        self.assertEqual(successor_case['content'], 'Transfer content')
        self.assertFalse(successor_case['approved'])
        self.assertEqual(successor_case['status'], 'assigned')
        yield self.assertFailure(
            investigation.db_receiver_investigation(1, receiver_id, assigned['id'], helpers.USER_PRV_KEY),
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
            investigation.db_investigator_case(1, self.dummyInvestigator['id'], assigned['id'], helpers.USER_PRV_KEY),
            errors.ResourceNotFound
        )

    @inlineCallbacks
    def test_findings_require_receiver_review_before_completion(self):
        report = (yield self.get_rtips())[0]
        investigator_id = self.dummyInvestigator['id']
        receiver_id = self.dummyReceiver_1['id']
        assigned = yield investigation.db_assign_investigation(1, receiver_id, {
            'internaltip_id': report['id'], 'investigator_id': investigator_id, 'reason': 'Review test'
        })
        yield investigation.db_save_disclosure(1, receiver_id, assigned['id'], {
            'summary': 'Review test', 'content': 'Disclosed detail', 'attachment_ids': [], 'approved': True
        }, [])

        result = yield investigation.db_update_investigation(1, investigator_id, assigned['id'], {
            'status': 'completed', 'findings': 'Findings ready for review'
        })
        self.assertEqual(result['status'], 'awaiting_review')

        review = yield investigation.db_review_investigation(1, receiver_id, assigned['id'], 'accept', 'Accepted by receiver')
        self.assertEqual(review['status'], 'completed')
        receiver_case = yield investigation.db_receiver_investigation(1, receiver_id, assigned['id'], helpers.USER_PRV_KEY)
        self.assertEqual(receiver_case['findings'], 'Findings ready for review')
        self.assertEqual(receiver_case['review_decision'], 'accept')

    @inlineCallbacks
    def test_disclosure_revocation_immediately_denies_investigator_access(self):
        report = (yield self.get_rtips())[0]
        investigator_id = self.dummyInvestigator['id']
        receiver_id = self.dummyReceiver_1['id']
        assigned = yield investigation.db_assign_investigation(1, receiver_id, {
            'internaltip_id': report['id'], 'investigator_id': investigator_id, 'reason': 'Revocation test'
        })
        yield investigation.db_save_disclosure(1, receiver_id, assigned['id'], {
            'summary': 'Revocation test', 'content': 'Disclosed detail', 'attachment_ids': [], 'approved': True
        }, [])
        yield investigation.db_save_disclosure(1, receiver_id, assigned['id'], {
            'summary': 'Revocation test', 'content': 'Revoked detail', 'attachment_ids': [], 'approved': False
        }, [])
        yield self.assertFailure(
            investigation.db_investigator_case(1, investigator_id, assigned['id'], helpers.USER_PRV_KEY),
            errors.ResourceNotFound
        )
