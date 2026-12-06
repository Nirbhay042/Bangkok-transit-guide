import importlib.util
import sys
import unittest
from pathlib import Path


SCRIPT_PATH = Path(__file__).with_name("migrate-replit-production-to-neon.py")
SPEC = importlib.util.spec_from_file_location("neon_migration", SCRIPT_PATH)
assert SPEC and SPEC.loader
MIGRATION = importlib.util.module_from_spec(SPEC)
sys.modules[SPEC.name] = MIGRATION
SPEC.loader.exec_module(MIGRATION)


class NeonMigrationUrlTests(unittest.TestCase):
    def test_client_env_ignores_inherited_database_password(self):
        env = MIGRATION.postgres_client_env(
            Path("/tmp/migration-pgpass"),
            {"PGPASSWORD": "workspace-password", "PGHOST": "workspace-host"},
        )

        self.assertNotIn("PGPASSWORD", env)
        self.assertEqual(env["PGPASSFILE"], "/tmp/migration-pgpass")
        self.assertEqual(env["PGHOST"], "workspace-host")

    def test_connection_url_password_is_removed_from_safe_url(self):
        connection = MIGRATION.parse_connection_url(
            "postgresql://user:p%40ss%3Aword@db.example:5432/neondb"
            "?sslmode=require&channel_binding=require"
        )

        self.assertEqual(connection.password, "p@ss:word")
        self.assertNotIn(connection.password, connection.safe_url)
        self.assertIn("sslmode=require", connection.safe_url)
        self.assertIn("channel_binding=require", connection.safe_url)

    def test_pgpass_escapes_delimiters(self):
        connection = MIGRATION.parse_connection_url(
            "postgresql://user:p%3Aass@db.example:5432/neondb"
        )

        self.assertTrue(MIGRATION.pgpass_line(connection).endswith("p\\:ass"))

    def test_wrong_target_is_not_a_valid_migration_destination(self):
        connection = MIGRATION.parse_connection_url(
            "postgresql://user:pass@other.example:5432/neondb"
        )

        with self.assertRaises(MIGRATION.MigrationError):
            MIGRATION.validate_target(connection)

    def test_pooled_target_is_rejected(self):
        connection = MIGRATION.parse_connection_url(
            "postgresql://user:pass@ep-falling-haze-bi1h5qi3-pooler.c-5."
            "ap-southeast-1.aws.neon.tech/neondb"
        )

        with self.assertRaisesRegex(MIGRATION.MigrationError, "without the -pooler"):
            MIGRATION.validate_target(connection)


if __name__ == "__main__":
    unittest.main()
