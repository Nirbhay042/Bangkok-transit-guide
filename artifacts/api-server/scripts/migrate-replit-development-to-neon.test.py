import importlib.util
import sys
import unittest
from pathlib import Path


SCRIPT = Path(__file__).with_name("migrate-replit-development-to-neon.py")
SPEC = importlib.util.spec_from_file_location("dev_neon_migration", SCRIPT)
MIGRATION = importlib.util.module_from_spec(SPEC)
assert SPEC.loader is not None
sys.modules[SPEC.name] = MIGRATION
SPEC.loader.exec_module(MIGRATION)


class DevelopmentNeonMigrationTests(unittest.TestCase):
    def test_pooler_url_is_safely_normalized_to_direct_host(self):
        connection = MIGRATION.parse_connection_url(
            "postgresql://user:password@ep-dev-pooler.c-2.aws.neon.tech/neondb?sslmode=require"
        )
        self.assertEqual(connection.host, "ep-dev.c-2.aws.neon.tech")
        self.assertNotIn("password", connection.safe_url)
        self.assertIn("sslmode=require", connection.safe_url)

    def test_rejects_non_neon_target(self):
        source = MIGRATION.parse_connection_url(
            "postgresql://user:password@source.example.com:5432/source"
        )
        target = MIGRATION.parse_connection_url(
            "postgresql://user:password@target.example.com:5432/target"
        )
        with self.assertRaisesRegex(MIGRATION.MigrationError, "must be a Neon"):
            MIGRATION.validate_connections(source, target)

    def test_rejects_the_known_production_endpoint(self):
        source = MIGRATION.parse_connection_url(
            "postgresql://user:password@source.example.com:5432/source"
        )
        target = MIGRATION.parse_connection_url(
            "postgresql://user:password@ep-falling-haze-bi1h5qi3.c-5.ap-southeast-1.aws.neon.tech/neondb"
        )
        with self.assertRaisesRegex(MIGRATION.MigrationError, "production Neon"):
            MIGRATION.validate_connections(source, target)

    def test_rejects_the_same_source_and_destination_database(self):
        source = MIGRATION.parse_connection_url(
            "postgresql://user:password@ep-dev.c-2.aws.neon.tech/neondb"
        )
        target = MIGRATION.parse_connection_url(
            "postgresql://user:password@ep-dev-pooler.c-2.aws.neon.tech/neondb"
        )
        with self.assertRaisesRegex(MIGRATION.MigrationError, "different databases"):
            MIGRATION.validate_connections(source, target)


if __name__ == "__main__":
    unittest.main()
