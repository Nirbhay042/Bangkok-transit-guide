#!/usr/bin/env python3
"""Safely copy Replit development PostgreSQL data to an empty Neon dev database."""

from __future__ import annotations

import csv
import os
import re
import subprocess
import sys
import tempfile
from dataclasses import dataclass
from pathlib import Path
from urllib.parse import parse_qsl, quote, unquote, urlencode, urlsplit, urlunsplit


PRODUCTION_HOST = "ep-falling-haze-bi1h5qi3.c-5.ap-southeast-1.aws.neon.tech"
USER_OBJECTS_SQL = """
SELECT count(*)
FROM pg_class AS c
JOIN pg_namespace AS n ON n.oid = c.relnamespace
WHERE n.nspname NOT IN ('pg_catalog', 'information_schema', 'neon')
  AND n.nspname NOT LIKE 'pg_%'
  AND c.relkind IN ('r', 'p', 'v', 'm', 'S', 'f')
"""
TABLES_SQL = """
SELECT table_schema, table_name
FROM information_schema.tables
WHERE table_type = 'BASE TABLE'
  AND table_schema NOT IN ('pg_catalog', 'information_schema', 'neon')
  AND table_schema NOT LIKE 'pg_%'
ORDER BY table_schema, table_name
"""


class MigrationError(Exception):
    pass


@dataclass(frozen=True)
class Connection:
    host: str
    port: int
    database: str
    username: str
    password: str
    safe_url: str


def parse_connection_url(value: str) -> Connection:
    try:
        parsed = urlsplit(value.strip())
        port = parsed.port or 5432
    except ValueError as error:
        raise MigrationError("A PostgreSQL connection URL is invalid.") from error

    if parsed.scheme not in {"postgres", "postgresql"}:
        raise MigrationError("A connection URL must use PostgreSQL.")
    if not parsed.hostname or parsed.username is None or parsed.password is None:
        raise MigrationError("A full PostgreSQL connection URL is required.")

    host = parsed.hostname.lower()
    if "-pooler" in host:
        host = host.replace("-pooler", "", 1)
    username = unquote(parsed.username)
    password = unquote(parsed.password)
    database = unquote(parsed.path.lstrip("/"))
    if not database:
        raise MigrationError("A PostgreSQL URL must include a database name.")

    host_for_url = f"[{host}]" if ":" in host and not host.startswith("[") else host
    safe_netloc = f"{quote(username, safe='')}@{host_for_url}:{port}"
    safe_query = [
        (key, item)
        for key, item in parse_qsl(parsed.query, keep_blank_values=True)
        if key.lower() not in {"password", "passfile", "sslpassword"}
    ]
    safe_url = urlunsplit(
        (
            parsed.scheme,
            safe_netloc,
            f"/{quote(database, safe='')}",
            urlencode(safe_query),
            "",
        )
    )
    return Connection(host, port, database, username, password, safe_url)


def validate_connections(source: Connection, target: Connection) -> None:
    if not target.host.endswith(".neon.tech"):
        raise MigrationError("The development destination must be a Neon endpoint.")
    if target.host == PRODUCTION_HOST:
        raise MigrationError("The destination is the production Neon endpoint.")
    if source.host == target.host and source.database == target.database:
        raise MigrationError("Source and destination must be different databases.")


def escape_pgpass(value: str) -> str:
    return value.replace("\\", "\\\\").replace(":", "\\:")


def pgpass_line(connection: Connection) -> str:
    fields = (
        connection.host,
        str(connection.port),
        connection.database,
        connection.username,
        connection.password,
    )
    return ":".join(escape_pgpass(field) for field in fields)


def postgres_client_env(passfile: Path) -> dict[str, str]:
    env = os.environ.copy()
    env.pop("PGPASSWORD", None)
    env["PGPASSFILE"] = str(passfile)
    return env


def run_tool(args: list[str], env: dict[str, str], label: str) -> str:
    result = subprocess.run(args, check=False, capture_output=True, text=True, env=env)
    if result.returncode != 0:
        raise MigrationError(f"{label} failed (exit code {result.returncode}).")
    return result.stdout.strip()


def client_major_version(command: str) -> int:
    result = subprocess.run(
        [command, "--version"],
        check=True,
        capture_output=True,
        text=True,
    )
    match = re.search(r"\(PostgreSQL\)\s+(\d+)", result.stdout)
    if not match:
        raise MigrationError(f"Could not determine the {command} version.")
    return int(match.group(1))


def psql(
    connection: Connection,
    env: dict[str, str],
    sql: str,
    *,
    csv_output: bool = False,
) -> str:
    args = [
        "psql",
        "--no-psqlrc",
        "--no-password",
        "--tuples-only",
        "--no-align",
    ]
    if csv_output:
        args.append("--csv")
    args.extend(["--dbname", connection.safe_url, "--command", sql])
    return run_tool(args, env, "PostgreSQL query")


def database_info(connection: Connection, env: dict[str, str]) -> tuple[str, int, int]:
    output = psql(
        connection,
        env,
        "SELECT current_database(), current_setting('server_version_num'), "
        "pg_database_size(current_database())",
        csv_output=True,
    )
    rows = list(csv.reader(output.splitlines()))
    if len(rows) != 1 or len(rows[0]) != 3:
        raise MigrationError("Could not verify a database identity and version.")
    try:
        version_num = int(rows[0][1])
        size_bytes = int(rows[0][2])
    except ValueError as error:
        raise MigrationError("The database returned invalid identity metadata.") from error
    return rows[0][0], version_num // 10000, size_bytes


def user_object_count(connection: Connection, env: dict[str, str]) -> int:
    output = psql(connection, env, USER_OBJECTS_SQL)
    try:
        return int(output)
    except ValueError as error:
        raise MigrationError("Could not verify the destination object count.") from error


def table_names(connection: Connection, env: dict[str, str]) -> list[tuple[str, str]]:
    output = psql(connection, env, TABLES_SQL, csv_output=True)
    return [
        (row[0], row[1])
        for row in csv.reader(output.splitlines())
        if len(row) == 2
    ]


def quote_identifier(value: str) -> str:
    return '"' + value.replace('"', '""') + '"'


def quote_literal(value: str) -> str:
    return "'" + value.replace("'", "''") + "'"


def table_row_counts(
    connection: Connection,
    env: dict[str, str],
    tables: list[tuple[str, str]],
) -> dict[tuple[str, str], int]:
    if not tables:
        return {}
    statements = [
        "SELECT "
        f"{quote_literal(schema_name)} AS table_schema, "
        f"{quote_literal(table_name)} AS table_name, "
        f"count(*)::bigint AS row_count FROM "
        f"{quote_identifier(schema_name)}.{quote_identifier(table_name)}"
        for schema_name, table_name in tables
    ]
    output = psql(connection, env, " UNION ALL ".join(statements), csv_output=True)
    counts: dict[tuple[str, str], int] = {}
    try:
        for row in csv.reader(output.splitlines()):
            if len(row) == 3:
                counts[(row[0], row[1])] = int(row[2])
    except ValueError as error:
        raise MigrationError("A table returned an invalid row count.") from error
    return counts


def main() -> int:
    copy_mode = "--copy" in sys.argv[1:]
    if any(argument not in {"--copy", "--check"} for argument in sys.argv[1:]):
        raise MigrationError("Use --check to inspect or --copy to migrate.")
    if copy_mode and "--check" in sys.argv[1:]:
        raise MigrationError("Choose either --check or --copy.")

    source_value = os.environ.get("DATABASE_URL", "").strip()
    target_value = os.environ.get("NEON_DEVELOPMENT_DATABASE_URL", "").strip()
    if not source_value:
        raise MigrationError("DATABASE_URL is not configured for the source.")
    if not target_value:
        raise MigrationError("NEON_DEVELOPMENT_DATABASE_URL is not configured.")

    source = parse_connection_url(source_value)
    target = parse_connection_url(target_value)
    validate_connections(source, target)

    with tempfile.TemporaryDirectory(prefix="bangkok-neon-development-migration-") as temp_dir:
        temp_path = Path(temp_dir)
        passfile = temp_path / "pgpass"
        dump_file = temp_path / "development.dump"
        passfile.write_text(
            f"{pgpass_line(source)}\n{pgpass_line(target)}\n",
            encoding="utf-8",
        )
        passfile.chmod(0o600)
        env = postgres_client_env(passfile)

        source_name, source_major, source_size = database_info(source, env)
        target_name, target_major, _ = database_info(target, env)
        if target_major < source_major:
            raise MigrationError(
                "The Neon destination PostgreSQL version is older than the source."
            )

        target_objects = user_object_count(target, env)
        if target_objects != 0:
            raise MigrationError(
                "The Neon development destination is not empty; it was left unchanged."
            )

        dump_major = client_major_version("pg_dump")
        restore_major = client_major_version("pg_restore")
        if dump_major < source_major or restore_major < source_major:
            raise MigrationError(
                "PostgreSQL dump tools must match or exceed the source major version."
            )

        source_tables = table_names(source, env)
        source_rows = table_row_counts(source, env, source_tables)
        source_objects = user_object_count(source, env)
        print(
            f"Source verified: {source_name}, PostgreSQL {source_major}, "
            f"{source_size} bytes, {len(source_tables)} tables, "
            f"{sum(source_rows.values())} rows, {source_objects} database objects."
        )
        print(
            f"Neon development destination verified: {target_name}, "
            f"PostgreSQL {target_major}, empty."
        )

        if not copy_mode:
            print("Check only; no data was copied.")
            return 0

        run_tool(
            [
                "pg_dump",
                "--no-password",
                "--format=custom",
                "--no-owner",
                "--no-privileges",
                "--dbname",
                source.safe_url,
                "--file",
                str(dump_file),
            ],
            env,
            "Exporting the development database",
        )
        if not dump_file.is_file() or dump_file.stat().st_size == 0:
            raise MigrationError("The development database export was empty.")

        run_tool(
            [
                "pg_restore",
                "--no-password",
                "--exit-on-error",
                "--single-transaction",
                "--no-owner",
                "--no-privileges",
                "--dbname",
                target.safe_url,
                str(dump_file),
            ],
            env,
            "Restoring the development database to Neon",
        )

        target_tables = table_names(target, env)
        target_rows = table_row_counts(target, env, target_tables)
        restored_objects = user_object_count(target, env)
        if source_tables != target_tables:
            raise MigrationError("The restored table list does not match the source.")
        if source_rows != target_rows:
            raise MigrationError("The restored table row counts do not match the source.")
        if source_objects != restored_objects:
            raise MigrationError("The restored database object count does not match the source.")

        print(
            f"Migration verified: {len(target_tables)} tables, "
            f"{sum(target_rows.values())} rows, {restored_objects} database objects."
        )
        print("The Replit development source database was not changed.")

    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except MigrationError as error:
        print(f"Migration stopped safely: {error}", file=sys.stderr)
        raise SystemExit(1)
