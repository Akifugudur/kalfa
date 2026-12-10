"""Run database migrations: ``python -m app.migrate``."""
import asyncio
from pathlib import Path

from alembic import command
from alembic.config import Config
from alembic.script import ScriptDirectory
from sqlalchemy import inspect, text
from sqlalchemy.engine import Connection
from sqlalchemy.ext.asyncio import AsyncConnection

import app.models  # noqa: F401  (registers every table on Base.metadata)
from app.db import Base, engine

BASE_REVISION = "0001"
_ALEMBIC_INI = Path(__file__).resolve().parent.parent / "alembic.ini"


def alembic_config() -> Config:
    cfg = Config(str(_ALEMBIC_INI))
    cfg.set_main_option("script_location", str(_ALEMBIC_INI.parent / "migrations"))
    return cfg


def head_revision() -> str:
    return ScriptDirectory.from_config(alembic_config()).get_current_head()


def _upgrade(connection: Connection) -> None:
    cfg = alembic_config()
    cfg.attributes["connection"] = connection

    tables = set(inspect(connection).get_table_names())
    has_app_tables = bool(tables & {t.name for t in Base.metadata.tables.values()})
    if has_app_tables and "alembic_version" not in tables:
        # Database created by the old create_all(): bring it to the 0001 shape
        # and adopt it instead of trying to create the tables again.
        connection.execute(
            text(
                "ALTER TABLE transactions "
                "ADD COLUMN IF NOT EXISTS payment_method VARCHAR(20) NOT NULL DEFAULT 'cash'"
            )
        )
        command.stamp(cfg, BASE_REVISION)
    command.upgrade(cfg, "head")


async def upgrade_database(connection: AsyncConnection | None = None) -> None:
    """Bring the database to the latest revision.

    Pass an open connection to run inside the caller's transaction (the caller
    commits); otherwise the app engine is used and the work is committed.
    """
    if connection is not None:
        await connection.run_sync(_upgrade)
        return
    async with engine.begin() as conn:
        await conn.run_sync(_upgrade)


async def _main() -> None:
    await upgrade_database()
    await engine.dispose()


if __name__ == "__main__":
    asyncio.run(_main())
