"""Test setup.

Tests run against a real PostgreSQL database (row locks and Numeric types
behave differently on SQLite). Point TEST_DATABASE_URL at an empty database:

    docker run -d --rm -p 55432:5432 -e POSTGRES_PASSWORD=test postgres:16-alpine
    TEST_DATABASE_URL=postgresql+asyncpg://postgres:test@localhost:55432/postgres pytest

The schema is dropped and rebuilt with the Alembic migrations once per run;
every table is emptied before each test, users included: each test creates the
users it needs (the ``client`` fixture logs in as a fresh owner).
"""
import os

import pytest
import pytest_asyncio

TEST_DB = os.environ.get("TEST_DATABASE_URL")
if not TEST_DB:
    pytest.exit("Set TEST_DATABASE_URL to an empty PostgreSQL database.", returncode=2)
os.environ["DATABASE_URL"] = TEST_DB
os.environ["ENVIRONMENT"] = "test"
os.environ["BCRYPT_ROUNDS"] = "4"  # fast hashing; the algorithm is the same

from httpx import ASGITransport, AsyncClient  # noqa: E402
from sqlalchemy import text  # noqa: E402

from app.db import AsyncSessionLocal, Base, engine  # noqa: E402
from app.main import app  # noqa: E402
from app.migrate import upgrade_database  # noqa: E402
from app.models.user import User  # noqa: E402
from app.security import create_access_token, hash_password  # noqa: E402
from app.services.login_throttle import login_throttle  # noqa: E402

PASSWORD = "gizli-sifre-123"


def pytest_collection_modifyitems(items):
    # The engine's pooled asyncpg connections belong to the session event loop
    # (where the fixtures run), so every async test must run on that loop too.
    session_loop = pytest.mark.asyncio(loop_scope="session")
    for item in items:
        if pytest_asyncio.is_async_test(item):
            item.add_marker(session_loop, append=False)


@pytest.fixture(scope="session", autouse=True)
async def _schema():
    # Start from an empty database, then build it the way production does.
    # Later revisions need no change here: upgrade_database() runs up to head.
    async with engine.begin() as conn:
        await conn.execute(text("DROP SCHEMA public CASCADE"))
        await conn.execute(text("CREATE SCHEMA public"))
    await upgrade_database()
    yield
    await engine.dispose()


@pytest.fixture(autouse=True)
async def _clean_tables():
    names = ", ".join(t.name for t in Base.metadata.sorted_tables)
    async with engine.begin() as conn:
        await conn.execute(text(f"TRUNCATE {names} CASCADE"))
    yield


@pytest.fixture(autouse=True)
def _reset_login_throttle():
    clock = login_throttle.clock
    login_throttle.clear()
    yield
    login_throttle.clear()
    login_throttle.clock = clock


async def create_user(
    username: str, role: str = "owner", password: str = PASSWORD, is_active: bool = True
) -> User:
    """Insert a user straight into the database."""
    async with AsyncSessionLocal() as session:
        user = User(
            username=username,
            full_name=username.title(),
            password_hash=hash_password(password),
            role=role,
            is_active=is_active,
        )
        session.add(user)
        await session.commit()
        return user


def auth_headers(user: User) -> dict[str, str]:
    return {"Authorization": f"Bearer {create_access_token(user.id, user.role)}"}


def _api_client(headers: dict[str, str] | None = None) -> AsyncClient:
    transport = ASGITransport(app=app)
    return AsyncClient(transport=transport, base_url="http://test/api", headers=headers)


@pytest.fixture
async def anon_client():
    async with _api_client() as c:
        yield c


@pytest.fixture
async def owner():
    return await create_user("sahip", role="owner")


@pytest.fixture
async def staff():
    return await create_user("calisan", role="staff")


@pytest.fixture
async def client(owner):
    """API client logged in as the shop owner."""
    async with _api_client(auth_headers(owner)) as c:
        yield c


@pytest.fixture
async def staff_client(staff):
    async with _api_client(auth_headers(staff)) as c:
        yield c


@pytest.fixture
def make_product(client):
    async def _make(**overrides):
        body = {
            "name": "Yağ Filtresi",
            "stock_quantity": 10,
            "purchase_price": 100,
            "sale_price": 150,
        } | overrides
        res = await client.post("/products/", json=body)
        assert res.status_code == 201, res.text
        return res.json()

    return _make
