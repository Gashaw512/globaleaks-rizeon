"""Investigation endpoints with a strict boundary between original and disclosed reports."""
import json
import os

from twisted.internet.defer import inlineCallbacks
from twisted.internet.threads import deferToThread

from globaleaks import models
from globaleaks.handlers.base import BaseHandler, open_tip_file
from globaleaks.handlers.recipient import rtip
from globaleaks.orm import db_log, transact
from globaleaks.rest import errors, requests
from globaleaks.utils.crypto import GCE
from globaleaks.utils.utility import datetime_now, datetime_null, uuid4


MAX_DISCLOSURE_LENGTH = 100000
MAX_SUMMARY_LENGTH = 4000
MAX_NOTE_LENGTH = 10000
MAX_FINDINGS_LENGTH = 20000
INVESTIGATION_STATUSES = {'assigned', 'in_progress', 'awaiting_review', 'completed'}
ENCRYPTED_VALUE_PREFIX = 'GCE1:'


def _encrypt_for_users(value, users, kind='text'):
    """Encrypt a case value separately to each authorized user's existing key."""
    encrypted = {}
    for user in users:
        if not user or not user.crypto_pub_key:
            raise errors.ForbiddenOperation
        encrypted[user.id] = GCE.content_encrypt_b64(user.crypto_pub_key, value)
    return ENCRYPTED_VALUE_PREFIX + json.dumps({'__kind': kind, 'recipients': encrypted}, separators=(',', ':'))


def _decrypt_for_user(value, user_id, crypto_key):
    """Read legacy v70 plaintext while decrypting all newly written values."""
    if not value.startswith(ENCRYPTED_VALUE_PREFIX):
        return value
    encrypted = json.loads(value[len(ENCRYPTED_VALUE_PREFIX):])
    ciphertext = encrypted.get('recipients', {}).get(user_id)
    if not ciphertext:
        raise errors.ResourceNotFound
    return GCE.content_decrypt_b64(crypto_key, ciphertext).decode('utf-8')


def _encrypted_for_user(value, user_id):
    if not value.startswith(ENCRYPTED_VALUE_PREFIX):
        return True
    try:
        return user_id in json.loads(value[len(ENCRYPTED_VALUE_PREFIX):]).get('recipients', {})
    except (TypeError, ValueError):
        return False


def _encrypted_value_kind(value):
    if not value.startswith(ENCRYPTED_VALUE_PREFIX):
        return 'note'
    try:
        payload = json.loads(value[len(ENCRYPTED_VALUE_PREFIX):])
        return payload.get('__kind', 'note')
    except (TypeError, ValueError):
        return 'note'


def _investigator(session, tid, investigator_id):
    investigator = session.query(models.User).filter(
        models.User.id == investigator_id,
        models.User.tid == tid,
        models.User.role == 'investigator',
        models.User.enabled.is_(True),
        models.User.crypto_pub_key != ''
    ).one_or_none()
    if investigator is None:
        raise errors.ResourceNotFound
    return investigator


def _receiver_investigation(session, tid, receiver_id, investigation_id):
    # A case relationship must never outlive the receiver's access to its
    # source report.  Transfers and revocations remove ReceiverTip rows; use
    # that authoritative ACL on every case operation, not just at assignment.
    investigation = session.query(models.Investigation).join(
        models.ReceiverTip,
        models.ReceiverTip.internaltip_id == models.Investigation.internaltip_id
    ).filter(
        models.Investigation.id == investigation_id,
        models.Investigation.tid == tid,
        models.Investigation.receiver_id == receiver_id,
        models.ReceiverTip.receiver_id == receiver_id
    ).one_or_none()
    if investigation is None:
        raise errors.ResourceNotFound
    receiver = session.query(models.User.id).filter(
        models.User.id == receiver_id,
        models.User.tid == tid,
        models.User.role == 'receiver',
        models.User.enabled.is_(True)
    ).one_or_none()
    if receiver is None:
        raise errors.ResourceNotFound
    return investigation


def _assigned_investigation(session, tid, investigator_id, investigation_id):
    # Check the live account as well as the session role.  Sessions created
    # before account deactivation/role changes must not retain case access.
    investigator = session.query(models.User.id).filter(
        models.User.id == investigator_id,
        models.User.tid == tid,
        models.User.role == 'investigator',
        models.User.enabled.is_(True)
    ).one_or_none()
    if investigator is None:
        raise errors.ResourceNotFound

    investigation = session.query(models.Investigation).filter(
        models.Investigation.id == investigation_id,
        models.Investigation.tid == tid,
        models.Investigation.investigator_id == investigator_id
    ).one_or_none()
    if investigation is None:
        raise errors.ResourceNotFound

    disclosure = session.query(models.InvestigationDisclosure).filter(
        models.InvestigationDisclosure.investigation_id == investigation.id,
        models.InvestigationDisclosure.approved.is_(True)
    ).one_or_none()
    if disclosure is None:
        raise errors.ResourceNotFound

    return investigation, disclosure


@transact
def db_list_investigators(session, tid):
    return [
        {'id': user.id, 'name': user.public_name or user.name}
        for user in session.query(models.User).filter(
            models.User.tid == tid,
            models.User.role == 'investigator',
            models.User.enabled.is_(True),
            models.User.crypto_pub_key != ''
        ).order_by(models.User.public_name, models.User.name)
    ]


@transact
def db_receiver_investigations(session, tid, receiver_id, receiver_cc):
    result = []
    for investigation in session.query(models.Investigation).join(
        models.ReceiverTip,
        models.ReceiverTip.internaltip_id == models.Investigation.internaltip_id
    ).filter(
        models.Investigation.tid == tid,
        models.Investigation.receiver_id == receiver_id,
        models.ReceiverTip.receiver_id == receiver_id
    ).order_by(models.Investigation.assigned_at.desc()):
        disclosure = session.query(models.InvestigationDisclosure).filter_by(
            investigation_id=investigation.id
        ).one_or_none()
        result.append({
            'id': investigation.id,
            'internaltip_id': investigation.internaltip_id,
            'investigator_id': investigation.investigator_id,
            'assignment_reason': _decrypt_for_user(investigation.assignment_reason, receiver_id, receiver_cc),
            'assigned_at': investigation.assigned_at,
            'status': investigation.status,
            'disclosure_approved': bool(disclosure and disclosure.approved),
            'summary': _decrypt_for_user(disclosure.summary, receiver_id, receiver_cc) if disclosure else ''
        })
    return result


@transact
def db_receiver_investigation(session, tid, receiver_id, investigation_id, receiver_cc):
    investigation = _receiver_investigation(session, tid, receiver_id, investigation_id)
    disclosure = session.query(models.InvestigationDisclosure).filter_by(
        investigation_id=investigation.id
    ).one()
    assignments = session.query(models.InvestigationAssignment).filter_by(
        investigation_id=investigation.id
    ).order_by(models.InvestigationAssignment.assigned_at).all()
    messages = []
    for message in session.query(models.InvestigationNote).filter_by(investigation_id=investigation.id).order_by(models.InvestigationNote.creation_date):
        if _encrypted_value_kind(message.content) == 'message' and _encrypted_for_user(message.content, receiver_id):
            messages.append({
                'author_id': message.author_id,
                'content': _decrypt_for_user(message.content, receiver_id, receiver_cc),
                'creation_date': message.creation_date
            })
    review = session.query(models.AuditLog).filter(
        models.AuditLog.object_id == investigation.id,
        models.AuditLog.type == 'investigation_review'
    ).order_by(models.AuditLog.id.desc()).first()
    disclosure_versions = _receiver_disclosure_versions(session, investigation.id, receiver_id, receiver_cc)
    return {
        'id': investigation.id,
        'investigator_id': investigation.investigator_id,
        'assignment_reason': _decrypt_for_user(investigation.assignment_reason, receiver_id, receiver_cc),
        'assigned_at': investigation.assigned_at,
        'status': investigation.status,
        'summary': _decrypt_for_user(disclosure.summary, receiver_id, receiver_cc),
        'content': _decrypt_for_user(disclosure.content, receiver_id, receiver_cc),
        # Receiver editing selects source report files, not investigator copy
        # IDs. Preserve this mapping in the encrypted-content version event.
        'attachment_ids': disclosure_versions[-1]['source_attachment_ids'] if disclosure_versions else [],
        'approved': disclosure.approved,
        'assignment_history': [{
            'investigator_id': item.investigator_id,
            'assigned_by': item.assigned_by,
            'reason': _decrypt_for_user(item.assignment_reason, receiver_id, receiver_cc)
                     if _encrypted_for_user(item.assignment_reason, receiver_id) else '',
            'assigned_at': item.assigned_at
        } for item in assignments],
        'findings': _decrypt_for_user(investigation.findings, receiver_id, receiver_cc),
        'finding_history': [
            {'author_id': item.author_id,
             'content': _decrypt_for_user(item.content, receiver_id, receiver_cc),
             'creation_date': item.creation_date}
            for item in session.query(models.InvestigationNote).filter_by(investigation_id=investigation.id).order_by(models.InvestigationNote.creation_date)
            if _encrypted_value_kind(item.content) == 'findings' and _encrypted_for_user(item.content, receiver_id)
        ],
        'review_decision': (review.data or {}).get('action') if review else '',
        'messages': messages,
        'disclosure_versions': disclosure_versions
    }


def _receiver_disclosure_versions(session, investigation_id, receiver_id, receiver_cc):
    versions = []
    entries = session.query(models.AuditLog).filter(
        models.AuditLog.object_id == investigation_id,
        models.AuditLog.type == 'investigation_disclosure_version'
    ).order_by(models.AuditLog.id).all()
    for entry in entries:
        data = entry.data or {}
        if not _encrypted_for_user(data.get('summary', ''), receiver_id) or not _encrypted_for_user(data.get('content', ''), receiver_id):
            continue
        versions.append({
            'version': data.get('version'),
            'approved': data.get('approved', False),
            'approved_at': data.get('approved_at'),
            'created_at': entry.date,
            'summary': _decrypt_for_user(data.get('summary', ''), receiver_id, receiver_cc),
            'content': _decrypt_for_user(data.get('content', ''), receiver_id, receiver_cc),
            'attachment_ids': data.get('attachment_ids', []),
            'source_attachment_ids': data.get('source_attachment_ids', [])
        })
    return versions


@transact
def db_assign_investigation(session, tid, receiver_id, request):
    receiver_tip = session.query(models.ReceiverTip).join(
        models.InternalTip, models.InternalTip.id == models.ReceiverTip.internaltip_id
    ).filter(
        models.ReceiverTip.internaltip_id == request['internaltip_id'],
        models.ReceiverTip.receiver_id == receiver_id,
        models.InternalTip.tid == tid
    ).one_or_none()
    if receiver_tip is None:
        raise errors.ResourceNotFound

    investigator = _investigator(session, tid, request['investigator_id'])
    investigation = session.query(models.Investigation).filter_by(
        tid=tid, internaltip_id=request['internaltip_id']
    ).one_or_none()
    if investigation:
        raise errors.InputValidationError('An investigation already exists for this report')

    receiver = session.query(models.User).filter_by(id=receiver_id, tid=tid, enabled=True).one_or_none()
    if receiver is None or not receiver.crypto_pub_key or not investigator.crypto_pub_key:
        raise errors.ForbiddenOperation

    reason = _encrypt_for_users(request['reason'][:MAX_NOTE_LENGTH], [receiver])
    investigation = models.Investigation({
        'tid': tid,
        'internaltip_id': request['internaltip_id'],
        'receiver_id': receiver_id,
        'investigator_id': investigator.id,
        'assignment_reason': reason
    })
    session.add(investigation)
    session.flush()
    session.add(models.InvestigationAssignment({
        'investigation_id': investigation.id,
        'investigator_id': investigator.id,
        'assigned_by': receiver_id,
        'assignment_reason': reason
    }))
    session.add(models.InvestigationDisclosure({'investigation_id': investigation.id}))
    db_log(session, tid=tid, type='investigation_assignment', user_id=receiver_id,
           object_id=investigation.id, data={'investigator_id': investigator.id})
    return {'id': investigation.id, 'status': investigation.status}


@transact
def db_reassign_investigation(session, tid, receiver_id, investigation_id, request):
    investigation = _receiver_investigation(session, tid, receiver_id, investigation_id)
    investigator = _investigator(session, tid, request['investigator_id'])
    previous_investigator_id = investigation.investigator_id
    if investigation.findings.startswith(ENCRYPTED_VALUE_PREFIX):
        # Keep previous results available to the receiver without granting the
        # next investigator a key that can decrypt the prior assignee's work.
        session.add(models.InvestigationNote({
            'investigation_id': investigation.id,
            'author_id': previous_investigator_id,
            'content': investigation.findings
        }))
    receiver = session.query(models.User).filter_by(id=receiver_id, tid=tid, enabled=True).one_or_none()
    if receiver is None or not receiver.crypto_pub_key or not investigator.crypto_pub_key:
        raise errors.ForbiddenOperation
    reason = _encrypt_for_users(request['reason'][:MAX_NOTE_LENGTH], [receiver])
    investigation.investigator_id = investigator.id
    investigation.assignment_reason = reason
    investigation.assigned_at = datetime_now()
    investigation.status = 'assigned'
    investigation.findings = ''
    session.add(models.InvestigationAssignment({
        'investigation_id': investigation.id,
        'investigator_id': investigator.id,
        'assigned_by': receiver_id,
        'assignment_reason': reason
    }))
    disclosure = session.query(models.InvestigationDisclosure).filter_by(investigation_id=investigation.id).one()
    disclosure.approved = False
    disclosure.approved_at = datetime_null()
    db_log(session, tid=tid, type='investigation_reassignment', user_id=receiver_id,
           object_id=investigation.id, data={'investigator_id': investigator.id})
    return {'id': investigation.id, 'investigator_id': investigator.id, 'status': investigation.status}


@transact
def db_investigation_attachment_context(session, tid, receiver_id, investigation_id, source_file_id):
    investigation = _receiver_investigation(session, tid, receiver_id, investigation_id)
    source = session.query(models.WhistleblowerFile.id).join(
        models.ReceiverTip, models.ReceiverTip.id == models.WhistleblowerFile.receivertip_id
    ).join(
        models.InternalTip, models.InternalTip.id == models.ReceiverTip.internaltip_id
    ).filter(
        models.WhistleblowerFile.id == source_file_id,
        models.ReceiverTip.receiver_id == receiver_id,
        models.ReceiverTip.internaltip_id == investigation.internaltip_id,
        models.InternalTip.tid == tid
    ).one_or_none()
    investigator = _investigator(session, tid, investigation.investigator_id)
    if source is None or not investigator.crypto_pub_key:
        raise errors.ResourceNotFound
    return investigation.internaltip_id, investigator.id, investigator.crypto_pub_key


@transact
def db_save_disclosure(session, tid, receiver_id, investigation_id, request, attachments):
    investigation = _receiver_investigation(session, tid, receiver_id, investigation_id)
    if any(item['investigator_id'] != investigation.investigator_id for item in attachments):
        raise errors.ResourceNotFound

    disclosure = session.query(models.InvestigationDisclosure).filter_by(investigation_id=investigation.id).one()
    old_attachment_ids = list(disclosure.attachment_ids or [])
    session.query(models.InvestigationAttachment).filter(
        models.InvestigationAttachment.investigation_id == investigation.id
    ).delete(synchronize_session=False)

    new_attachment_ids = []
    for item in attachments:
        new_attachment_ids.append(item['id'])
        session.add(models.InvestigationAttachment({
            'id': item['id'],
            'investigation_id': investigation.id,
            'name': item['name'],
            'wrapped_file_key': item['wrapped_file_key']
        }))

    if len(request['summary']) > MAX_SUMMARY_LENGTH or len(request['content']) > MAX_DISCLOSURE_LENGTH:
        raise errors.InputValidationError
    if request['approved'] and (not request['summary'].strip() or not request['content'].strip()):
        raise errors.InputValidationError

    receiver = session.query(models.User).filter_by(id=receiver_id, tid=tid, enabled=True).one_or_none()
    investigator = _investigator(session, tid, investigation.investigator_id)
    if receiver is None:
        raise errors.ResourceNotFound

    encrypted_summary = _encrypt_for_users(request['summary'], [receiver, investigator])
    encrypted_content = _encrypt_for_users(request['content'], [receiver, investigator])

    disclosure.summary = encrypted_summary
    disclosure.content = encrypted_content
    disclosure.attachment_ids = new_attachment_ids
    disclosure.approved = request['approved']
    disclosure.approved_at = datetime_now() if request['approved'] else datetime_null()
    disclosure.update_date = datetime_now()
    version = session.query(models.AuditLog).filter(
        models.AuditLog.object_id == investigation.id,
        models.AuditLog.type == 'investigation_disclosure_version'
    ).count() + 1
    db_log(session, tid=tid, type='investigation_disclosure_version', user_id=receiver_id,
           object_id=investigation.id, data={
               'version': version,
               'approved': disclosure.approved,
               'approved_at': disclosure.approved_at.isoformat() if disclosure.approved else '',
               'summary': encrypted_summary,
               'content': encrypted_content,
               'attachment_ids': new_attachment_ids,
               'source_attachment_ids': request['attachment_ids']
           })
    db_log(session, tid=tid, type='investigation_disclosure_approval' if disclosure.approved else 'investigation_disclosure_update',
           user_id=receiver_id, object_id=investigation.id, data={'version': version, 'attachment_count': len(new_attachment_ids)})
    return {'id': investigation.id, 'approved': disclosure.approved, 'summary': request['summary'], 'version': version}, old_attachment_ids


def write_disclosure_attachment(receiver_cc, wrapped_tip_key, wrapped_files_key, name, source_path, file_key, destination):
    if wrapped_tip_key:
        name, source = open_tip_file(receiver_cc, wrapped_tip_key, name, source_path, wrapped_files_key)
    else:
        source = open(source_path, 'rb')

    try:
        with GCE.streaming_encryption_open('ENCRYPT', file_key, destination) as output:
            while True:
                chunk = source.read(65536)
                if not chunk:
                    break
                output.encrypt_chunk(chunk)
            output.encrypt_chunk(b'', 1)
    finally:
        source.close()
    return name


@transact
def db_investigator_investigations(session, tid, investigator_id, investigator_cc):
    _investigator(session, tid, investigator_id)
    rows = session.query(models.Investigation, models.InvestigationDisclosure).join(
        models.InvestigationDisclosure,
        models.InvestigationDisclosure.investigation_id == models.Investigation.id
    ).filter(
        models.Investigation.tid == tid,
        models.Investigation.investigator_id == investigator_id,
        models.InvestigationDisclosure.approved.is_(True)
    ).order_by(models.Investigation.assigned_at.desc()).all()
    return [{
        'id': case.id,
        'assigned_at': case.assigned_at,
        'status': case.status,
        'summary': _decrypt_for_user(disclosure.summary, investigator_id, investigator_cc),
        'attachments': [item.id for item in session.query(models.InvestigationAttachment).filter_by(investigation_id=case.id)
                        if item.id in (disclosure.attachment_ids or [])]
    } for case, disclosure in rows]


@transact
def db_investigator_case(session, tid, investigator_id, investigation_id, investigator_cc):
    case, disclosure = _assigned_investigation(session, tid, investigator_id, investigation_id)
    db_log(session, tid=tid, type='investigation_access', user_id=investigator_id, object_id=case.id)
    notes = session.query(models.InvestigationNote).filter_by(
        investigation_id=case.id
    ).order_by(models.InvestigationNote.creation_date).all()
    investigator_notes = []
    messages = []
    for note in notes:
        kind = _encrypted_value_kind(note.content)
        if kind == 'message':
            # Messages from a previous assignment are receiver-visible history,
            # but must not become visible to a newly assigned investigator.
            if _encrypted_for_user(note.content, investigator_id):
                messages.append({'author_id': note.author_id,
                                 'content': _decrypt_for_user(note.content, investigator_id, investigator_cc),
                                 'creation_date': note.creation_date})
        elif kind == 'note' and note.author_id == investigator_id:
            investigator_notes.append({'content': _decrypt_for_user(note.content, investigator_id, investigator_cc),
                                       'creation_date': note.creation_date})
    return {
        'id': case.id,
        'investigator_id': case.investigator_id,
        'assigned_at': case.assigned_at,
        'status': case.status,
        'summary': _decrypt_for_user(disclosure.summary, investigator_id, investigator_cc),
        'disclosure': _decrypt_for_user(disclosure.content, investigator_id, investigator_cc),
        'findings': _decrypt_for_user(case.findings, investigator_id, investigator_cc),
        'notes': investigator_notes,
        'messages': messages,
        'attachments': [{'id': item.id, 'name': item.name} for item in session.query(models.InvestigationAttachment).filter_by(investigation_id=case.id)
                        if item.id in (disclosure.attachment_ids or [])]
    }


@transact
def db_add_investigation_note(session, tid, investigator_id, investigation_id, content):
    case, _ = _assigned_investigation(session, tid, investigator_id, investigation_id)
    if case.status == 'completed':
        raise errors.ForbiddenOperation
    if not content.strip() or len(content) > MAX_NOTE_LENGTH:
        raise errors.InputValidationError
    investigator = _investigator(session, tid, investigator_id)
    session.add(models.InvestigationNote({
        'investigation_id': case.id,
        'author_id': investigator_id,
        'content': _encrypt_for_users(content, [investigator], kind='note')
    }))
    db_log(session, tid=tid, type='investigation_note', user_id=investigator_id, object_id=case.id)
    return {'id': case.id}


@transact
def db_update_investigation(session, tid, investigator_id, investigation_id, request):
    case, _ = _assigned_investigation(session, tid, investigator_id, investigation_id)
    if request['status'] not in INVESTIGATION_STATUSES or len(request['findings']) > MAX_FINDINGS_LENGTH:
        raise errors.InputValidationError
    if request['status'] == 'completed':
        # Only the receiver may accept or close a submitted investigation.
        request['status'] = 'awaiting_review'
    if case.status == 'completed':
        raise errors.ForbiddenOperation
    if request['status'] == 'awaiting_review' and not request['findings'].strip():
        raise errors.InputValidationError
    receiver = session.query(models.User).filter_by(id=case.receiver_id, tid=tid, enabled=True).one_or_none()
    investigator = _investigator(session, tid, investigator_id)
    if receiver is None:
        raise errors.ResourceNotFound
    case.status = request['status']
    case.findings = _encrypt_for_users(request['findings'], [receiver, investigator], kind='findings')
    db_log(session, tid=tid, type='investigation_update', user_id=investigator_id,
           object_id=case.id, data={'status': case.status})
    return {'id': case.id, 'status': case.status}


@transact
def db_review_investigation(session, tid, receiver_id, investigation_id, action, comment):
    case = _receiver_investigation(session, tid, receiver_id, investigation_id)
    if action not in {'request_changes', 'clarification', 'accept', 'close', 'reopen'}:
        raise errors.InputValidationError
    if action in {'request_changes', 'clarification', 'accept'} and case.status != 'awaiting_review':
        raise errors.ForbiddenOperation
    if action == 'reopen' and case.status != 'completed':
        raise errors.ForbiddenOperation
    if len(comment) > MAX_NOTE_LENGTH:
        raise errors.InputValidationError
    if action in {'request_changes', 'clarification', 'reopen'}:
        case.status = 'in_progress'
    else:
        case.status = 'completed'
    db_log(session, tid=tid, type='investigation_review', user_id=receiver_id,
           object_id=case.id, data={'action': action, 'status': case.status, 'has_comment': bool(comment)})
    if comment.strip():
        receiver = session.query(models.User).filter_by(id=receiver_id, tid=tid, enabled=True).one()
        investigator = _investigator(session, tid, case.investigator_id)
        session.add(models.InvestigationNote({
            'investigation_id': case.id,
            'author_id': receiver_id,
            'content': _encrypt_for_users(comment, [receiver, investigator], kind='message')
        }))
        db_log(session, tid=tid, type='investigation_message', user_id=receiver_id,
               object_id=case.id, data={'direction': 'receiver'})
    return {'id': case.id, 'status': case.status, 'review_decision': action}


@transact
def db_investigation_message(session, tid, user_id, role, investigation_id, content):
    if not content.strip() or len(content) > MAX_NOTE_LENGTH:
        raise errors.InputValidationError
    if role == 'receiver':
        case = _receiver_investigation(session, tid, user_id, investigation_id)
        investigator = _investigator(session, tid, case.investigator_id)
        author = session.query(models.User).filter_by(id=user_id, tid=tid, enabled=True).one_or_none()
    else:
        case, _ = _assigned_investigation(session, tid, user_id, investigation_id)
        if case.status == 'completed':
            raise errors.ForbiddenOperation
        investigator = _investigator(session, tid, user_id)
        author = session.query(models.User).filter_by(id=case.receiver_id, tid=tid, enabled=True).one_or_none()
    if author is None:
        raise errors.ResourceNotFound
    encrypted_content = _encrypt_for_users(content, [author, investigator], kind='message')
    session.add(models.InvestigationNote({
        'investigation_id': case.id,
        'author_id': user_id,
        'content': encrypted_content
    }))
    db_log(session, tid=tid, type='investigation_message', user_id=user_id,
           object_id=case.id, data={'direction': role})
    return {'id': case.id}


class ReceiverInvestigators(BaseHandler):
    check_roles = 'receiver'

    def get(self):
        return db_list_investigators(self.request.tid)


class ReceiverInvestigations(BaseHandler):
    check_roles = 'receiver'

    def get(self):
        return db_receiver_investigations(self.request.tid, self.session.user_id, self.session.cc)

    def post(self):
        request = self.validate_request(self.request.content.read(), requests.InvestigationAssignmentDesc)
        return db_assign_investigation(self.request.tid, self.session.user_id, request)


class ReceiverInvestigationInstance(BaseHandler):
    check_roles = 'receiver'

    def get(self, investigation_id):
        return db_receiver_investigation(self.request.tid, self.session.user_id, investigation_id, self.session.cc)

    def put(self, investigation_id):
        request = self.validate_request(self.request.content.read(), requests.InvestigationReassignmentDesc)
        return db_reassign_investigation(self.request.tid, self.session.user_id, investigation_id, request)


class ReceiverDisclosureInstance(BaseHandler):
    check_roles = 'receiver'

    def put(self, investigation_id):
        request = self.validate_request(self.request.content.read(), requests.InvestigationDisclosureDesc)

        if len(request['attachment_ids']) > 30 or len(set(request['attachment_ids'])) != len(request['attachment_ids']):
            raise errors.InputValidationError

        return self.prepare_disclosure(investigation_id, request)

    @inlineCallbacks
    def prepare_disclosure(self, investigation_id, request):
        receiver_file_handler = rtip.WhistleblowerFileDownload(self.state, self.request)
        prepared = []
        saved_paths = []
        internal_tip_id = None
        locked = False

        try:
            for source_file_id in request['attachment_ids']:
                case_tip_id, investigator_id, investigator_pub_key = yield db_investigation_attachment_context(
                    self.request.tid, self.session.user_id, investigation_id, source_file_id
                )
                if internal_tip_id and internal_tip_id != case_tip_id:
                    raise errors.ResourceNotFound
                internal_tip_id = case_tip_id
                if not locked:
                    rtip.use_tip_files(internal_tip_id, receiver_file_handler)
                    locked = True
                name, internal_file_id, wbfile_id, wrapped_tip_key, wrapped_files_key = yield receiver_file_handler.download_wbfile(
                    self.request.tid, self.session.user_id, source_file_id
                )
                source_path = os.path.join(self.state.settings.attachments_path, wbfile_id)
                if not os.path.exists(source_path):
                    source_path = os.path.join(self.state.settings.attachments_path, internal_file_id)
                receiver_file_handler.check_file_presence(source_path)

                attachment_id = uuid4()
                destination = os.path.join(self.state.settings.attachments_path, attachment_id)
                file_key = GCE.generate_key()
                name = yield deferToThread(write_disclosure_attachment, self.session.cc, wrapped_tip_key, wrapped_files_key,
                                           name, source_path, file_key, destination)
                saved_paths.append(destination)
                # Do not disclose whistleblower-supplied filenames or path-like
                # metadata to investigators. The receiver still sees the source
                # filename in the original report and chooses the evidence.
                prepared.append({
                    'id': attachment_id,
                    'name': 'Evidence %d' % (len(prepared) + 1),
                    'wrapped_file_key': GCE.asymmetric_encrypt_b64(investigator_pub_key, file_key),
                    'investigator_id': investigator_id
                })

            if request['attachment_ids'] and not locked:
                rtip.use_tip_files(internal_tip_id, receiver_file_handler)
                locked = True
            result, old_attachment_ids = yield db_save_disclosure(
                self.request.tid, self.session.user_id, investigation_id, request, prepared
            )
            for attachment_id in old_attachment_ids:
                old_path = os.path.join(self.state.settings.attachments_path, attachment_id)
                if os.path.exists(old_path):
                    os.unlink(old_path)
            return result
        except Exception:
            for path in saved_paths:
                if os.path.exists(path):
                    os.unlink(path)
            raise
        finally:
            if locked:
                rtip.release_tip_files(receiver_file_handler)


class ReceiverInvestigationReview(BaseHandler):
    check_roles = 'receiver'

    def put(self, investigation_id):
        request = self.validate_request(self.request.content.read(), requests.InvestigationReviewDesc)
        return db_review_investigation(self.request.tid, self.session.user_id, investigation_id,
                                       request['action'], request['comment'])


class ReceiverInvestigationMessages(BaseHandler):
    check_roles = 'receiver'

    def post(self, investigation_id):
        request = self.validate_request(self.request.content.read(), requests.InvestigationMessageDesc)
        return db_investigation_message(self.request.tid, self.session.user_id, 'receiver',
                                        investigation_id, request['content'])


class InvestigatorInvestigations(BaseHandler):
    check_roles = 'investigator'

    def get(self):
        return db_investigator_investigations(self.request.tid, self.session.user_id, self.session.cc)


class InvestigatorInvestigationInstance(BaseHandler):
    check_roles = 'investigator'

    def get(self, investigation_id):
        return db_investigator_case(self.request.tid, self.session.user_id, investigation_id, self.session.cc)

    def put(self, investigation_id):
        request = self.validate_request(self.request.content.read(), requests.InvestigationUpdateDesc)
        return db_update_investigation(self.request.tid, self.session.user_id, investigation_id, request)


class InvestigatorInvestigationNotes(BaseHandler):
    check_roles = 'investigator'

    def post(self, investigation_id):
        request = self.validate_request(self.request.content.read(), requests.InvestigationNoteDesc)
        return db_add_investigation_note(self.request.tid, self.session.user_id, investigation_id, request['content'])


class InvestigatorInvestigationMessages(BaseHandler):
    check_roles = 'investigator'

    def post(self, investigation_id):
        request = self.validate_request(self.request.content.read(), requests.InvestigationMessageDesc)
        return db_investigation_message(self.request.tid, self.session.user_id, 'investigator',
                                        investigation_id, request['content'])


@transact
def db_investigator_attachment(session, tid, investigator_id, investigation_id, attachment_id):
    _assigned_investigation(session, tid, investigator_id, investigation_id)
    disclosure = session.query(models.InvestigationDisclosure).filter(
        models.InvestigationDisclosure.investigation_id == investigation_id,
        models.InvestigationDisclosure.approved.is_(True)
    ).one_or_none()
    if disclosure is None or attachment_id not in (disclosure.attachment_ids or []):
        raise errors.ResourceNotFound
    attachment = session.query(models.InvestigationAttachment).filter(
        models.InvestigationAttachment.id == attachment_id,
        models.InvestigationAttachment.investigation_id == investigation_id
    ).one_or_none()
    if attachment is None:
        raise errors.ResourceNotFound
    db_log(session, tid=tid, type='investigation_attachment_access', user_id=investigator_id,
           object_id=investigation_id, data={'attachment_id': attachment_id})
    return {'name': attachment.name, 'wrapped_file_key': attachment.wrapped_file_key}


class InvestigatorAttachment(BaseHandler):
    check_roles = 'investigator'

    @inlineCallbacks
    def get(self, investigation_id, attachment_id):
        attachment = yield db_investigator_attachment(
            self.request.tid, self.session.user_id, investigation_id, attachment_id
        )
        file_key = GCE.asymmetric_decrypt_b64(self.session.cc, attachment['wrapped_file_key'])
        path = os.path.join(self.state.settings.attachments_path, attachment_id)
        if not os.path.exists(path):
            raise errors.ResourceNotFound
        decrypted = yield deferToThread(GCE.streaming_encryption_open, 'DECRYPT', file_key, path)
        yield self.write_file_as_download(attachment['name'], decrypted)
