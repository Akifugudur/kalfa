"""Who may call what.

Owner-only endpoints are listed explicitly (that list is the contract); every
other /api route is checked automatically for the 401 without a token.
"""
import re
import uuid

import pytest
from fastapi.routing import APIRoute

from app.main import app

FORBIDDEN = {"detail": "Bu işlem için yetkiniz yok"}
PUBLIC_API = {
    ("GET", "/api/auth/status"),
    ("POST", "/api/auth/setup"),
    ("POST", "/api/auth/login"),
    ("POST", "/api/auth/refresh"),
}
SOME_ID = "00000000-0000-0000-0000-000000000001"

OWNER_ONLY = [
    ("PATCH", "/products/{id}"),
    ("DELETE", "/products/{id}"),
    ("POST", "/transactions/expense"),
    ("PATCH", "/debts/{id}"),
    ("DELETE", "/debts/{id}"),
    ("GET", "/analytics/dashboard"),
    ("POST", "/shop/"),
    ("PATCH", "/shop/"),
    ("POST", "/shop/onboarding"),
    ("GET", "/shop/employees"),
    ("POST", "/shop/employees"),
    ("POST", "/reminders/"),
    ("PATCH", "/reminders/{id}"),
    ("DELETE", "/reminders/{id}"),
    ("GET", "/users/"),
    ("POST", "/users/"),
    ("PATCH", "/users/{id}"),
]


def _protected_api_routes():
    for route in app.routes:
        if not isinstance(route, APIRoute) or not route.path.startswith("/api"):
            continue
        for method in sorted(route.methods):
            if (method, route.path) not in PUBLIC_API:
                yield method, re.sub(r"\{[^}]+\}", SOME_ID, route.path)


PROTECTED = list(_protected_api_routes())


def test_route_inventory_is_complete():
    # Guards against the parametrised list below silently becoming empty.
    assert len(PROTECTED) >= 35


@pytest.mark.parametrize(("method", "path"), PROTECTED)
async def test_api_requires_a_token(anon_client, method, path):
    res = await anon_client.request(method, path.removeprefix("/api"), json={})
    assert res.status_code == 401, (method, path, res.text)
    assert res.headers["www-authenticate"] == "Bearer"


async def test_root_and_health_stay_public(anon_client):
    assert (await anon_client.get("http://test/")).status_code == 200
    assert (await anon_client.get("http://test/health")).status_code == 200
    assert (await anon_client.get("/auth/status")).status_code == 200


@pytest.mark.parametrize(("method", "path"), OWNER_ONLY)
async def test_staff_gets_403_on_owner_endpoints(staff_client, method, path):
    res = await staff_client.request(method, path.replace("{id}", SOME_ID), json={})
    assert res.status_code == 403, (method, path, res.text)
    assert res.json() == FORBIDDEN


async def test_owner_passes_owner_checks(client, staff):
    # Not a full feature test: just that the owner is not stopped at the door.
    assert (await client.get("/analytics/dashboard")).status_code == 200
    assert (await client.get("/shop/employees")).status_code == 200
    assert (await client.get("/users/")).status_code == 200
    res = await client.post("/transactions/expense", json={"amount": 10, "category": "other"})
    assert res.status_code == 201, res.text


async def test_staff_can_do_daily_work(staff_client):
    c = staff_client

    res = await c.post(
        "/products/",
        json={"name": "Buji", "stock_quantity": 5, "purchase_price": 50, "sale_price": 80},
    )
    assert res.status_code == 201, res.text
    product_id = res.json()["id"]
    assert (await c.get("/products/")).status_code == 200
    assert (await c.get(f"/products/{product_id}")).status_code == 200
    assert (await c.post(f"/products/{product_id}/add-stock", json={"quantity": 3})).status_code == 200
    sold = await c.post(f"/products/{product_id}/sell", json={"quantity": 1, "sale_price": 80})
    assert sold.status_code == 201, sold.text

    sale = await c.post(
        "/transactions/sale", json={"product_id": product_id, "quantity": 1, "sale_price": 80}
    )
    assert sale.status_code == 201, sale.text
    collection = await c.post("/transactions/collection", json={"amount": 20, "related_person": "Veli"})
    assert collection.status_code == 201, collection.text
    assert (await c.get("/transactions/")).status_code == 200
    assert (await c.get(f"/transactions/{sale.json()['id']}")).status_code == 200

    debt = await c.post("/debts/", json={"direction": "they_owe", "person_name": "Veli", "amount": 100})
    assert debt.status_code == 201, debt.text
    debt_id = debt.json()["id"]
    assert (await c.get("/debts/")).status_code == 200
    assert (await c.get(f"/debts/{debt_id}")).status_code == 200
    assert (await c.post(f"/debts/{debt_id}/pay", json={"paid_amount": 10})).status_code == 200

    assert (await c.get("/shop/")).status_code == 200
    assert (await c.get("/analytics/home")).status_code == 200
    assert (await c.get("/reminders/")).status_code == 200
    me = await c.get("/auth/me")
    assert me.json()["role"] == "staff"


async def test_user_ids_in_paths_are_uuids(client):
    res = await client.patch(f"/users/{uuid.uuid4()}", json={"full_name": "X"})
    assert res.status_code == 404
