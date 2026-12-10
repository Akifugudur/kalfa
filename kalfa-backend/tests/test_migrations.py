"""Migration tests.

They run inside a throw-away PostgreSQL schema on one connection that is rolled
back at the end, so the migrated schema used by the other tests is untouched.
"""
import pytest
from alembic.autogenerate import compare_metadata
from alembic.migration import MigrationContext
from sqlalchemy import inspect, text

from app.db import Base, engine
from app.migrate import head_revision, upgrade_database

pytestmark = pytest.mark.asyncio(loop_scope="session")

# Tables that existed when the app still used create_all() (revision 0001).
LEGACY_TABLES = [
    t
    for t in Base.metadata.sorted_tables
    if t.name not in {"users", "refresh_tokens"}
]


@pytest.fixture
async def scratch_conn():
    async with engine.connect() as conn:
        await conn.execute(text("CREATE SCHEMA scratch"))
        await conn.execute(text("SET LOCAL search_path TO scratch"))
        yield conn
        await conn.rollback()


def _diff(sync_conn):
    ctx = MigrationContext.configure(
        sync_conn, opts={"compare_type": True, "compare_server_default": True}
    )
    return compare_metadata(ctx, Base.metadata)


def _create_legacy_tables(sync_conn):
    Base.metadata.create_all(sync_conn, tables=LEGACY_TABLES)


async def _version(conn) -> str:
    return (await conn.execute(text("SELECT version_num FROM alembic_version"))).scalar_one()


async def test_migrated_schema_matches_models(scratch_conn):
    await upgrade_database(scratch_conn)

    assert await scratch_conn.run_sync(_diff) == []
    assert await _version(scratch_conn) == head_revision()


async def test_legacy_database_is_stamped_and_upgraded(scratch_conn):
    # A database built by the old create_all(), before payment_method existed.
    await scratch_conn.run_sync(_create_legacy_tables)
    await scratch_conn.execute(text("ALTER TABLE transactions DROP COLUMN payment_method"))

    await upgrade_database(scratch_conn)

    def inspect_db(sync_conn):
        insp = inspect(sync_conn)
        return insp.get_table_names(), {c["name"] for c in insp.get_columns("transactions")}

    tables, columns = await scratch_conn.run_sync(inspect_db)
    assert "payment_method" in columns
    assert {"users", "refresh_tokens"} <= set(tables)
    assert await _version(scratch_conn) == head_revision()
    assert await scratch_conn.run_sync(_diff) == []


async def test_legacy_database_with_payment_method_is_upgraded(scratch_conn):
    # A later create_all() database: payment_method already there, no alembic_version.
    await scratch_conn.run_sync(_create_legacy_tables)

    await upgrade_database(scratch_conn)

    assert await _version(scratch_conn) == head_revision()
    assert await scratch_conn.run_sync(_diff) == []


async def test_migrate_command_adopts_a_legacy_database():
    """``python -m app.migrate`` runs without the app imported (as in the
    container), so it must still recognise a create_all() database."""
    import os
    import subprocess
    import sys

    from sqlalchemy.engine import make_url
    from sqlalchemy.ext.asyncio import create_async_engine

    db_name = "kalfa_legacy_cli"
    url = make_url(os.environ["DATABASE_URL"])
    admin = create_async_engine(url, isolation_level="AUTOCOMMIT")
    async with admin.connect() as conn:
        await conn.execute(text(f"DROP DATABASE IF EXISTS {db_name}"))
        await conn.execute(text(f"CREATE DATABASE {db_name}"))
    legacy_url = url.set(database=db_name)
    legacy = create_async_engine(legacy_url)
    try:
        async with legacy.begin() as conn:
            await conn.run_sync(_create_legacy_tables)
        env = {**os.environ, "DATABASE_URL": legacy_url.render_as_string(hide_password=False)}
        result = subprocess.run(
            [sys.executable, "-m", "app.migrate"], env=env, capture_output=True, text=True
        )
        assert result.returncode == 0, result.stderr[-2000:]
        async with legacy.connect() as conn:
            assert await _version(conn) == head_revision()
    finally:
        await legacy.dispose()
        async with admin.connect() as conn:
            await conn.execute(text(f"DROP DATABASE IF EXISTS {db_name}"))
        await admin.dispose()
