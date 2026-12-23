"""
Test database migrations.

for each version one an empty and a populated db must be sessiond in directories:
 - db/empty
 - db/populated
"""
import os
import json
import shutil
import sqlite3
from types import SimpleNamespace

from sqlalchemy import create_engine, event
from sqlalchemy.engine import Engine
from twisted.internet.defer import inlineCallbacks
from twisted.trial import unittest

from globaleaks import DATABASE_VERSION, FIRST_DATABASE_VERSION_SUPPORTED
from globaleaks.db import get_db_file, update_db
from globaleaks.jobs.delivery import get_files_to_deliver
from globaleaks.models import Base
from globaleaks.settings import Settings
from globaleaks.tests import helpers
from globaleaks.db.migrations.update_71 import MigrationScript as InvestigationDataMigration
from globaleaks.utils.crypto import GCE


class TestMigrationRoutines(unittest.TestCase):
    def _test(self, path, version):
        helpers.init_state()
        srcpath = os.path.join(path, 'globaleaks-%d.db' % version)
        dstpath = os.path.join(Settings.working_path, 'globaleaks.db')
        shutil.copyfile(srcpath, dstpath)

        # TESTS PRECONDITIONS
        # Run preconditions if they exist, otherwise, run a no-op function
        getattr(self, f'preconditions_{version}', lambda: None)()

        ret = update_db()

        # TESTS POSTCONDITIONS
        # Run postconditions if they exist, otherwise, run a no-op function
        getattr(self, f'postconditions_{version}', lambda: None)()

        self.assertNotEqual(ret, -1)

        # the connections opened on the replaced database file are not reused
        self.assertEqual(get_db_file(Settings.working_path)[0], DATABASE_VERSION)


    def _execute(self, sql):
        connection = sqlite3.connect(os.path.join(Settings.working_path, 'globaleaks.db'))
        try:
            result = connection.execute(sql).fetchall()
            connection.commit()
            return result
        finally:
            connection.close()

    def preconditions_68(self):
        # A copy of the key of the users of the root tenant held by the escrow
        # key of a secondary tenant, as written by the previous versions
        self._execute("UPDATE config SET value = '\"5.0.100\"' WHERE var_name = 'version'")
        self._execute("UPDATE user SET crypto_escrow_bkp2_key = 'key' WHERE tid = 1")
        self.assertTrue(self._execute("SELECT count(*) FROM user WHERE tid = 1 AND crypto_escrow_bkp2_key = 'key'")[0][0])

    def postconditions_68(self):
        self.assertFalse(self._execute("SELECT count(*) FROM user WHERE tid = 1 AND crypto_escrow_bkp2_key != ''")[0][0])
        user_table = self._execute("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'user'")[0][0]
        self.assertIn('investigator', user_table)
        tables = {row[0] for row in self._execute("SELECT name FROM sqlite_master WHERE type = 'table'")}
        self.assertTrue({'investigation', 'investigationassignment', 'investigationdisclosure', 'investigationnote', 'investigationattachment'} <= tables)
        expected_references = {
            'investigation': {'internaltip', 'user', 'tenant'},
            'investigationassignment': {'investigation', 'user'},
            'investigationdisclosure': {'investigation'},
            'investigationnote': {'investigation', 'user'},
            'investigationattachment': {'investigation'}
        }
        for table, expected in expected_references.items():
            references = {row[2] for row in self._execute('PRAGMA foreign_key_list("%s")' % table)}
            self.assertTrue(expected <= references, '%s foreign keys: %s' % (table, references))
        investigation_schema = self._execute("SELECT sql FROM sqlite_master WHERE type='table' AND name='investigation'")[0][0]
        self.assertIn('CHECK', investigation_schema)
        unique_investigation_indexes = [row[1] for row in self._execute('PRAGMA index_list("investigation")') if row[2]]
        unique_columns = {tuple(row[2] for row in self._execute('PRAGMA index_info("%s")' % index))
                          for index in unique_investigation_indexes}
        self.assertIn(('internaltip_id',), unique_columns)
        disclosure_schema = self._execute("SELECT sql FROM sqlite_master WHERE type='table' AND name='investigationdisclosure'")[0][0]
        self.assertIn('UNIQUE (investigation_id)', disclosure_schema)


class TestInvestigationDataMigration(unittest.TestCase):
    def test_legacy_case_text_is_encrypted_for_the_authorized_account(self):
        migration = InvestigationDataMigration.__new__(InvestigationDataMigration)
        receiver = SimpleNamespace(id='receiver-id', crypto_pub_key=helpers.USER_PUB_KEY)

        value = migration._encrypt('Confidential investigation finding', [receiver], 'findings')

        self.assertNotIn('Confidential investigation finding', value)
        envelope = json.loads(value[len('GCE1:'):])
        self.assertEqual(envelope['__kind'], 'findings')
        plaintext = GCE.content_decrypt_b64(helpers.USER_PRV_KEY, envelope['recipients']['receiver-id'])
        self.assertEqual(plaintext.decode(), 'Confidential investigation finding')

    def test_legacy_case_text_migration_fails_closed_without_a_user_key(self):
        migration = InvestigationDataMigration.__new__(InvestigationDataMigration)
        receiver = SimpleNamespace(id='receiver-id', crypto_pub_key='')

        with self.assertRaises(RuntimeError):
            migration._encrypt('Confidential investigation finding', [receiver], 'findings')


def test(path, version):
    return lambda self: self._test(path, version)


path = os.path.join(os.path.dirname(os.path.realpath(__file__)), 'db', 'populated')


# The migration fixtures end at database version 68. Each case upgrades through
# the current schema; no duplicate current-version database is needed.
for i in range(FIRST_DATABASE_VERSION_SUPPORTED, DATABASE_VERSION - 1):
    setattr(TestMigrationRoutines, "test_db_migration_%d" % i, test(path, i))


class TestIndexes(helpers.TestGL):
    @inlineCallbacks
    def test_the_jobs_look_for_the_rows_to_deliver_through_the_indexes(self):
        # The indexes are created with the tables, on a new database: the
        # one archived for the tests is older than them
        statements = []

        def record(conn, cursor, statement, parameters, context, executemany):
            statements.append((statement, parameters))

        event.listen(Engine, 'before_cursor_execute', record)
        self.addCleanup(event.remove, Engine, 'before_cursor_execute', record)
        yield get_files_to_deliver()

        statement, parameters = [x for x in statements if 'FROM internalfile' in x[0]][0]

        engine = create_engine('sqlite://')
        Base.metadata.create_all(engine)
        with engine.connect() as conn:
            plan = ' '.join(row[-1] for row in conn.exec_driver_sql('EXPLAIN QUERY PLAN ' + statement, parameters))

        self.assertIn('ix_internalfile_new', plan)
