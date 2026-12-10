import asyncio
from datetime import datetime, timedelta, timezone

import jwt
import pytest
from sqlalchemy import update

from app.config import InsecureSettingsError, Settings, check_settings, settings
from app.db import AsyncSessionLocal
from app.models.user import RefreshToken
from app.security import ALGORITHM, create_access_token
from app.services.login_throttle import WINDOW_SECONDS, LoginThrottle, login_throttle
from tests.conftest import PASSWORD, auth_headers, create_user

BAD_LOGIN = "Kullanıcı adı veya şifre hatalı"
TOO_MANY = "Çok fazla deneme. 15 dakika sonra tekrar deneyin."
SETUP_BODY = {"username": "Mehmet", "full_name": "Mehmet Usta", "password": PASSWORD}


async def login(c, username, password=PASSWORD):
    return await c.post("/auth/login", json={"username": username, "password": password})


async def refresh(c, token):
    return await c.post("/auth/refresh", json={"refresh_token": token})


def bearer(token):
    return {"Authorization": f"Bearer {token}"}


class FakeClock:
    def __init__(self):
        self.now = 1000.0

    def __call__(self):
        return self.now


# ---- setup -----------------------------------------------------------------


async def test_setup_creates_first_owner_once(anon_client):
    assert (await anon_client.get("/auth/status")).json() == {
        "setup_required": True,
        "setup_token_required": False,
    }

    res = await anon_client.post("/auth/setup", json=SETUP_BODY)
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["token_type"] == "bearer"
    assert body["expires_in"] == 15 * 60
    assert body["refresh_token"]
    assert body["user"]["username"] == "mehmet"  # stored lower-case
    assert body["user"]["role"] == "owner"
    assert "password_hash" not in body["user"]

    me = await anon_client.get("/auth/me", headers=bearer(body["access_token"]))
    assert me.status_code == 200
    assert me.json()["id"] == body["user"]["id"]

    assert (await anon_client.get("/auth/status")).json() == {
        "setup_required": False,
        "setup_token_required": False,
    }
    again = await anon_client.post("/auth/setup", json=SETUP_BODY | {"username": "baska"})
    assert again.status_code == 409


@pytest.fixture
def setup_token(monkeypatch):
    monkeypatch.setattr(settings, "SETUP_TOKEN", "kurulum-anahtari-123")
    return "kurulum-anahtari-123"


async def test_status_reports_when_a_setup_token_is_required(anon_client, setup_token):
    body = (await anon_client.get("/auth/status")).json()
    assert body == {"setup_required": True, "setup_token_required": True}


@pytest.mark.parametrize("token", [None, "", "yanlis-anahtar", "kurulum-anahtari-12"])
async def test_setup_rejects_a_missing_or_wrong_setup_token(anon_client, setup_token, token):
    body = SETUP_BODY if token is None else SETUP_BODY | {"setup_token": token}
    res = await anon_client.post("/auth/setup", json=body)
    assert res.status_code == 403
    assert res.json() == {"detail": "Kurulum anahtarı hatalı"}
    assert (await anon_client.get("/auth/status")).json()["setup_required"] is True


async def test_setup_accepts_the_correct_setup_token(anon_client, setup_token):
    res = await anon_client.post("/auth/setup", json=SETUP_BODY | {"setup_token": setup_token})
    assert res.status_code == 200, res.text
    assert res.json()["user"]["role"] == "owner"


async def test_setup_ignores_the_token_field_when_none_is_configured(anon_client):
    assert settings.SETUP_TOKEN == ""
    res = await anon_client.post("/auth/setup", json=SETUP_BODY | {"setup_token": "her-neyse"})
    assert res.status_code == 200, res.text


async def test_concurrent_setup_creates_a_single_owner(anon_client):
    bodies = [SETUP_BODY | {"username": f"sahip{i}"} for i in range(5)]
    results = await asyncio.gather(*[anon_client.post("/auth/setup", json=b) for b in bodies])

    assert sorted(r.status_code for r in results) == [200, 409, 409, 409, 409]


@pytest.mark.parametrize(
    "override",
    [
        {"password": "kisa"},
        {"username": "ab"},
        {"username": "boşluk var"},
        {"full_name": "   "},
    ],
)
async def test_setup_validates_input(anon_client, override):
    res = await anon_client.post("/auth/setup", json=SETUP_BODY | override)
    assert res.status_code == 422


# ---- login -----------------------------------------------------------------


async def test_login_returns_tokens(anon_client):
    await create_user("ali", role="staff")

    res = await login(anon_client, "  ALI ")
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["user"]["username"] == "ali"
    assert body["user"]["role"] == "staff"
    assert "password_hash" not in body["user"]
    payload = jwt.decode(body["access_token"], options={"verify_signature": False})
    assert payload["type"] == "access"
    assert payload["role"] == "staff"
    assert payload["sub"] == body["user"]["id"]


async def test_login_failures_share_one_message(anon_client):
    await create_user("ali", role="staff")
    await create_user("pasif", role="staff", is_active=False)

    responses = [
        await login(anon_client, "ali", "yanlis-sifre"),
        await login(anon_client, "yok-boyle-biri"),
        await login(anon_client, "pasif"),
    ]

    for res in responses:
        assert res.status_code == 401
        assert res.json() == {"detail": BAD_LOGIN}


async def test_login_is_throttled_after_five_failures(anon_client):
    clock = FakeClock()
    login_throttle.clock = clock
    await create_user("ali", role="staff")

    for _ in range(5):
        assert (await login(anon_client, "ali", "yanlis-sifre")).status_code == 401

    blocked = await login(anon_client, "ali")  # even the right password
    assert blocked.status_code == 429
    assert blocked.json() == {"detail": TOO_MANY}
    assert (await login(anon_client, "ALI")).status_code == 429

    clock.now += WINDOW_SECONDS - 1
    assert (await login(anon_client, "ali")).status_code == 429

    clock.now += 2
    assert (await login(anon_client, "ali")).status_code == 200


async def test_concurrent_failures_cannot_bypass_the_throttle(anon_client):
    login_throttle.clock = FakeClock()
    await create_user("ali", role="staff")

    results = await asyncio.gather(
        *[login(anon_client, "ali", "yanlis-sifre") for _ in range(10)]
    )

    codes = [r.status_code for r in results]
    assert codes.count(401) == 5
    assert codes.count(429) == 5
    assert (await login(anon_client, "ali")).status_code == 429


async def test_successful_login_resets_the_failure_count(anon_client):
    login_throttle.clock = FakeClock()
    await create_user("ali", role="staff")

    for _ in range(4):
        await login(anon_client, "ali", "yanlis-sifre")
    assert (await login(anon_client, "ali")).status_code == 200
    for _ in range(4):
        await login(anon_client, "ali", "yanlis-sifre")

    assert (await login(anon_client, "ali")).status_code == 200


def test_throttle_store_is_capped_and_evicts_the_oldest_username():
    clock = FakeClock()
    throttle = LoginThrottle(max_failures=2, clock=clock, max_keys=3)
    for name in ("a", "b", "c"):
        assert throttle.try_acquire(name)
        assert throttle.try_acquire(name)
        assert not throttle.try_acquire(name)
        clock.now += 1

    assert throttle.try_acquire("d")  # store full: "a" is evicted
    assert len(throttle._failures) == 3
    assert list(throttle._failures) == ["b", "c", "d"]
    assert not throttle.try_acquire("b")  # still blocked


def test_throttle_drops_expired_usernames_without_a_full_scan():
    clock = FakeClock()
    throttle = LoginThrottle(clock=clock)
    for name in ("a", "b"):
        throttle.try_acquire(name)
    clock.now += WINDOW_SECONDS + 1
    throttle.try_acquire("c")
    assert list(throttle._failures) == ["c"]


# ---- refresh / logout ------------------------------------------------------


async def test_refresh_rotates_the_token_pair(anon_client):
    await create_user("ali", role="staff")
    first = (await login(anon_client, "ali")).json()

    res = await refresh(anon_client, first["refresh_token"])
    assert res.status_code == 200, res.text
    second = res.json()
    assert second["refresh_token"] != first["refresh_token"]
    assert (await anon_client.get("/auth/me", headers=bearer(second["access_token"]))).status_code == 200

    third = await refresh(anon_client, second["refresh_token"])
    assert third.status_code == 200


async def test_reused_refresh_token_revokes_the_whole_family(anon_client):
    await create_user("ali", role="staff")
    first = (await login(anon_client, "ali")).json()
    other_device = (await login(anon_client, "ali")).json()
    second = (await refresh(anon_client, first["refresh_token"])).json()

    reuse = await refresh(anon_client, first["refresh_token"])
    assert reuse.status_code == 401
    assert reuse.headers["www-authenticate"] == "Bearer"

    assert (await refresh(anon_client, second["refresh_token"])).status_code == 401
    assert (await refresh(anon_client, other_device["refresh_token"])).status_code == 401


async def test_refresh_rejects_unknown_and_expired_tokens(anon_client):
    await create_user("ali", role="staff")
    tokens = (await login(anon_client, "ali")).json()
    assert (await refresh(anon_client, "uydurma-token")).status_code == 401

    async with AsyncSessionLocal() as session:
        await session.execute(
            update(RefreshToken).values(
                expires_at=datetime.now(timezone.utc) - timedelta(seconds=1)
            )
        )
        await session.commit()

    assert (await refresh(anon_client, tokens["refresh_token"])).status_code == 401


async def test_logout_revokes_the_refresh_token(anon_client):
    await create_user("ali", role="staff")
    tokens = (await login(anon_client, "ali")).json()
    body = {"refresh_token": tokens["refresh_token"]}

    assert (await anon_client.post("/auth/logout", json=body)).status_code == 401

    res = await anon_client.post("/auth/logout", json=body, headers=bearer(tokens["access_token"]))
    assert res.status_code == 204
    assert (await refresh(anon_client, tokens["refresh_token"])).status_code == 401


# ---- access tokens ---------------------------------------------------------


async def test_expired_access_token_is_rejected(anon_client):
    user = await create_user("ali", role="staff")
    old = datetime.now(timezone.utc) - timedelta(hours=1)
    token = create_access_token(user.id, user.role, now=old)

    res = await anon_client.get("/auth/me", headers=bearer(token))
    assert res.status_code == 401
    assert res.headers["www-authenticate"] == "Bearer"


async def test_forged_or_wrong_type_tokens_are_rejected(anon_client):
    user = await create_user("ali", role="owner")
    now = datetime.now(timezone.utc)
    claims = {
        "sub": str(user.id),
        "role": "owner",
        "type": "access",
        "iat": now,
        "exp": now + timedelta(minutes=5),
    }
    wrong_key = jwt.encode(claims, "x" * 40, algorithm=ALGORITHM)
    wrong_type = jwt.encode(
        claims | {"type": "refresh"}, "change_me_in_production", algorithm=ALGORITHM
    )
    unsigned = jwt.encode(claims, None, algorithm="none")

    for token in (wrong_key, wrong_type, unsigned, "not-a-jwt"):
        assert (await anon_client.get("/auth/me", headers=bearer(token))).status_code == 401


async def test_inactive_user_cannot_log_in_or_use_an_old_token(client, anon_client, staff):
    old_tokens = (await login(anon_client, staff.username)).json()

    res = await client.patch(f"/users/{staff.id}", json={"is_active": False})
    assert res.status_code == 200
    assert res.json()["is_active"] is False

    assert (await login(anon_client, staff.username)).status_code == 401
    assert (await anon_client.get("/auth/me", headers=auth_headers(staff))).status_code == 401
    assert (await refresh(anon_client, old_tokens["refresh_token"])).status_code == 401


# ---- user management -------------------------------------------------------


async def test_owner_manages_users(client, anon_client):
    res = await client.post(
        "/users/",
        json={"username": "Ayse", "full_name": "Ayşe", "password": PASSWORD, "role": "staff"},
    )
    assert res.status_code == 201, res.text
    ayse = res.json()
    assert ayse["username"] == "ayse"
    assert "password_hash" not in ayse

    dup = await client.post(
        "/users/",
        json={"username": "AYSE", "full_name": "Ayşe 2", "password": PASSWORD, "role": "staff"},
    )
    assert dup.status_code == 409

    names = [u["username"] for u in (await client.get("/users/")).json()]
    assert sorted(names) == ["ayse", "sahip"]

    res = await client.patch(f"/users/{ayse['id']}", json={"full_name": "Ayşe Kaya", "role": "owner"})
    assert res.json()["full_name"] == "Ayşe Kaya"
    assert res.json()["role"] == "owner"


async def test_password_change_revokes_sessions(client, anon_client, staff):
    old = (await login(anon_client, staff.username)).json()

    res = await client.patch(f"/users/{staff.id}", json={"password": "yeni-sifre-456"})
    assert res.status_code == 200

    assert (await refresh(anon_client, old["refresh_token"])).status_code == 401
    assert (await login(anon_client, staff.username)).status_code == 401
    assert (await login(anon_client, staff.username, "yeni-sifre-456")).status_code == 200


async def test_owner_cannot_deactivate_or_demote_themselves(client, owner):
    for change in ({"is_active": False}, {"role": "staff"}):
        res = await client.patch(f"/users/{owner.id}", json=change)
        assert res.status_code == 409

    me = (await client.get("/auth/me")).json()
    assert me["role"] == "owner" and me["is_active"] is True


async def test_last_active_owner_is_protected(client, owner):
    second = await create_user("ikinci", role="owner")

    # With two owners, one may demote the other ...
    res = await client.patch(f"/users/{second.id}", json={"role": "staff"})
    assert res.status_code == 200
    # ... but the remaining owner can never be demoted or deactivated.
    for change in ({"is_active": False}, {"role": "staff"}):
        assert (await client.patch(f"/users/{owner.id}", json=change)).status_code == 409
    active_owners = [
        u for u in (await client.get("/users/")).json() if u["role"] == "owner" and u["is_active"]
    ]
    assert [u["username"] for u in active_owners] == ["sahip"]


async def test_patch_unknown_user_is_404(client):
    res = await client.patch("/users/00000000-0000-0000-0000-000000000000", json={"full_name": "X"})
    assert res.status_code == 404


# ---- settings --------------------------------------------------------------


@pytest.mark.parametrize("key", ["change_me_in_production", "kisa-anahtar"])
def test_production_requires_a_real_secret_key(key):
    with pytest.raises(InsecureSettingsError, match="SECRET_KEY") as err:
        check_settings(Settings(_env_file=None, ENVIRONMENT="production", SECRET_KEY=key))
    assert key not in str(err.value)


def test_production_accepts_a_long_secret_key():
    s = Settings(_env_file=None, ENVIRONMENT="production", SECRET_KEY="k" * 32)
    assert check_settings(s) is s
