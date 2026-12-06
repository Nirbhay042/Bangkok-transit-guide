#!/usr/bin/env python3
"""Copy the live Replit PostgreSQL database to this app's empty Neon target."""

from __future__ import annotations

import getpass
import os
import re
import subprocess
import sys
import tempfile
from dataclasses import dataclass
from pathlib import Path
from urllib.parse import parse_qsl, quote, unquote, urlencode, urlsplit, urlunsplit


# This one-time migration must never write to the staging Neon project.
TARGET_HOST = "ep-falling-haze-bi1h5qi3.c-5.ap-southeast-1.aws.neon.tech"
TARGET_DATABASE = "neondb"
EMPTY_TARGET_SQL = """
SELECT count(*)
FROM pg_class AS c
JOIN pg_namespace AS n ON n.oid = c.relnamespace
WHERE n.nspname NOT IN ('pg_catalog', 'information_schema', 'neon')
  AND n.nspname NOT LIKE 'pg_%'
  AND c.relkind IN ('r', 'p', 'v', 'm', 'S', 'f')
"""
OBJECT_COUNT_SQL = EMPTY_TARGET_SQL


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
    parsed = urlsplit(value.strip())
    if parsed.scheme not in {"postgres", "postgresql"}:
        raise MigrationError("A connection URL must use PostgreSQL.")
    if not parsed.hostname or parsed.username is None or parsed.password is None:
        raise MigrationError("A full connection URL with a password is required.")

    try:
        port = parsed.port or 5432
    except ValueError as error:
        raise MigrationError("A connection URL has an invalid port.") from error

    host = parsed.hostname
    username = unquote(parsed.username)
    password = unquote(parsed.password)
    database = unquote(parsed.path.lstrip("/"))
    if not database:
        raise MigrationError("A connection URL must include a database name.")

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


def postgres_client_env(
    passfile: Path, base_env: dict[str, str] | None = None
) -> dict[str, str]:
    env = os.environ.copy() if base_env is None else base_env.copy()
    # Replit may expose PGPASSWORD for its managed DB; libpq prefers it over PGPASSFILE.
    env.pop("PGPASSWORD", None)
    env["PGPASSFILE"] = str(passfile)
    return env


def validate_target(connection: Connection) -> None:
    if "-pooler" in connection.host:
        raise MigrationError("Use the direct Neon URL without the -pooler host.")
    if connection.host != TARGET_HOST or connection.database != TARGET_DATABASE:
        raise MigrationError(
            "The destination is not this app's verified Neon production database."
        )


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


def run_tool(args: list[str], env: dict[str, str], label: str) -> str:
    result = subprocess.run(args, check=False, capture_output=True, text=True, env=env)
    if result.stdout:
        print(result.stdout, end="")
    if result.stderr:
        print(result.stderr, end="", file=sys.stderr)
    if result.returncode != 0:
        raise MigrationError(f"{label} failed (exit code {result.returncode}).")
    return result.stdout.strip()


def main() -> int:
    if not sys.stdin.isatty():
        raise MigrationError("Run this from an interactive Replit Shell terminal.")

    print("Connection strings are hidden while typing and are not written to the project.")
    source = parse_connection_url(
        getpass.getpass("Replit PRODUCTION database URL (hidden): ")
    )
    target = parse_connection_url(
        getpass.getpass("Neon DIRECT database URL (hidden): ")
    )

    validate_target(target)
    if source.host == target.host:
        raise MigrationError("Source and destination must be different databases.")

    print(f"Destination verified: {TARGET_DATABASE} on this app's Neon production endpoint.")
    pause_confirmation = input(
        "Confirm the public site is in maintenance mode. Type SITE PAUSED: "
    )
    if pause_confirmation != "SITE PAUSED":
        raise MigrationError("Maintenance was not confirmed; nothing was copied.")
    confirmation = input("Type COPY TO NEON PRODUCTION to continue: ")
    if confirmation != "COPY TO NEON PRODUCTION":
        raise MigrationError("The confirmation did not match; nothing was copied.")

    if client_major_version("pg_dump") < 18 or client_major_version("pg_restore") < 18:
        raise MigrationError("PostgreSQL 18 or newer client tools are required.")

    with tempfile.TemporaryDirectory(prefix="bangkok-neon-migration-") as temp_dir:
        temp_path = Path(temp_dir)
        passfile = temp_path / "pgpass"
        dump_file = temp_path / "production.dump"
        passfile.write_text(
            f"{pgpass_line(source)}\n{pgpass_line(target)}\n",
            encoding="utf-8",
        )
        passfile.chmod(0o600)

        env = postgres_client_env(passfile)
        target_objects = run_tool(
            [
                "psql",
                "--no-psqlrc",
                "--no-password",
                "--tuples-only",
                "--no-align",
                "--dbname",
                target.safe_url,
                "--command",
                EMPTY_TARGET_SQL,
            ],
            env,
            "Checking the Neon destination",
        )
        if not target_objects.isdigit() or int(target_objects) != 0:
            raise MigrationError(
                "The Neon destination is not empty; it was left unchanged."
            )

        print("Exporting the Replit production database to a temporary file...")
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
            "Exporting the source database",
        )
        if not dump_file.is_file() or dump_file.stat().st_size == 0:
            raise MigrationError("The database export was empty; nothing was restored.")

        print("Restoring the snapshot to the verified Neon production database...")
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
            "Restoring the database",
        )
        restored_objects = run_tool(
            [
                "psql",
                "--no-psqlrc",
                "--no-password",
                "--tuples-only",
                "--no-align",
                "--dbname",
                target.safe_url,
                "--command",
                OBJECT_COUNT_SQL,
            ],
            env,
            "Verifying restored database objects",
        )
        print(f"Restore finished. Neon now has {restored_objects} user database objects.")
        print("The temporary dump and password file will now be deleted.")

    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except MigrationError as error:
        print(f"Migration stopped safely: {error}", file=sys.stderr)
        raise SystemExit(1)
