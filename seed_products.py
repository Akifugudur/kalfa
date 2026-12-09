"""Load demo products into a running Kalfa API from a CSV file.

Usage:
    python seed_products.py path/to/products.csv --username USER --password PASS
        [--api http://localhost:8000/api]

Credentials can also come from the KALFA_USERNAME / KALFA_PASSWORD environment
variables. The CSV needs the columns Part_Name, Price (USD) and Stock_Quantity.
Prices are converted to TRY; the sale price gets a 30% margin.
"""
import argparse
import csv
import os
import sys

import requests

USD_TO_TRY = float(os.environ.get("USD_TO_TRY", "53"))
MARGIN = 1.30
MAX_STOCK = 999


def login(api: str, username: str, password: str) -> str:
    resp = requests.post(
        f"{api}/auth/login",
        json={"username": username, "password": password},
        timeout=10,
    )
    if resp.status_code != 200:
        try:
            detail = resp.json().get("detail", resp.text)
        except ValueError:
            detail = resp.text
        raise SystemExit(f"login failed ({resp.status_code}): {detail}")
    return resp.json()["access_token"]


def seed(csv_path: str, api: str, token: str) -> int:
    headers = {"Authorization": f"Bearer {token}"}
    added = skipped = 0
    with open(csv_path, newline="", encoding="utf-8") as f:
        for row in csv.DictReader(f):
            name = row.get("Part_Name", "?")
            try:
                purchase = round(float(row["Price"]) * USD_TO_TRY, 2)
                payload = {
                    "name": name,
                    "purchase_price": purchase,
                    "sale_price": round(purchase * MARGIN, 2),
                    "stock_quantity": min(int(row["Stock_Quantity"]), MAX_STOCK),
                    "unit": "adet",
                    "low_stock_threshold": 5,
                }
                resp = requests.post(
                    f"{api}/products/", json=payload, headers=headers, timeout=10
                )
                resp.raise_for_status()
                added += 1
            except Exception as exc:  # keep going, report at the end
                skipped += 1
                print(f"skipped {name}: {exc}", file=sys.stderr)

    print(f"{added} products added, {skipped} skipped")
    return 0 if skipped == 0 else 1


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("csv_path", help="CSV file with Part_Name, Price, Stock_Quantity")
    parser.add_argument("--api", default="http://localhost:8000/api", help="Kalfa API base URL")
    parser.add_argument(
        "--username", default=os.environ.get("KALFA_USERNAME"), help="or KALFA_USERNAME"
    )
    parser.add_argument(
        "--password", default=os.environ.get("KALFA_PASSWORD"), help="or KALFA_PASSWORD"
    )
    args = parser.parse_args()
    if not args.username or not args.password:
        parser.error(
            "credentials required: --username/--password or KALFA_USERNAME/KALFA_PASSWORD"
        )
    api = args.api.rstrip("/")
    sys.exit(seed(args.csv_path, api, login(api, args.username, args.password)))
