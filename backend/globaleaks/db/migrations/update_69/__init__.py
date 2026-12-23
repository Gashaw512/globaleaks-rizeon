from globaleaks.db.migrations.update import MigrationBase


class MigrationScript(MigrationBase):
    """Rebuild the database using the current schema, including investigator role constraints."""
