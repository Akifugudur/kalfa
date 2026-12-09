"""Migration tests.

They run inside a throw-away PostgreSQL schema on one connection that is rolled
back at the end, so the migrated schema used by the other tests is untouched.
"""
import pytest
from alembic.autogenerate import compare_metadata
from alembic.migration import MigrationContext
from sqlalchemy import inspect, text

from app.db import Base, engine
from app.migrate import upgrade_database

pytestmark = pytest.mark.asyncio(loop_scope="session")


@pytest.fixture
async def scratch_conn():
    async with engine.connect() as conn:
        await conn.execute(text("CREATE SCHEMA scratch"))
        await conn.execute(text("SET LOCAL search_path TO scratch"))
        yield conn
        await conn.rollback()


def _diff(sync_conn):
    ctx = MigrationContext.configure(sync_conn, opts={"compare_type": True})
    return compare_metadata(ctx, Base.metadata)


async def test_migrated_schema_matches_models(scratch_conn):
    await upgrade_database(scratch_conn)

    assert await scratch_conn.run_sync(_diff) == []


async def test_legacy_database_is_stamped_and_upgraded(scratch_conn):
    # A database built by the old create_all(), before payment_method existed.
    await scratch_conn.run_sync(Base.metadata.create_all)
    await scratch_conn.execute(text("ALTER TABLE transactions DROP COLUMN payment_method"))

    await upgrade_database(scratch_conn)

    def inspect_db(sync_conn):
        insp = inspect(sync_conn)
        return insp.get_table_names(), {c["name"] for c in insp.get_columns("transactions")}

    tables, columns = await scratch_conn.run_sync(inspect_db)
    assert "payment_method" in columns
    version = (await scratch_conn.execute(text("SELECT version_num FROM alembic_version"))).scalar_one()
    assert version == "0001"
    assert await scratch_conn.run_sync(_diff) == []
