# Kalfa
[![CI](https://github.com/Akifugudur/kalfa/actions/workflows/ci.yml/badge.svg)](https://github.com/Akifugudur/kalfa/actions/workflows/ci.yml)

Inventory, sales and cash-book app for small workshops and spare-parts shops. The shop owner records sales (cash or on credit), expenses and debts from the phone and sees the month's profit at a glance.

A React Native (Expo) app talks to a FastAPI + PostgreSQL backend that runs on a computer in the shop; phones on the shop Wi-Fi connect to it.

<p align="center">
  <img src="docs/screenshots/home.png" width="200" alt="Home: this month's net profit, receivables, debts and recent transactions">
  <img src="docs/screenshots/inventory.png" width="200" alt="Inventory list with stock levels">
  <img src="docs/screenshots/analytics.png" width="200" alt="Monthly analytics: top-selling products and expenses by category">
  <img src="docs/screenshots/expense.png" width="200" alt="Expense categories sheet">
</p>

## Features

- **Inventory** – products with purchase/sale price, stock and a low-stock threshold. Search, infinite scroll, restocking with an optional new purchase price.
- **Sales** – selling a product lowers its stock and books the profit from the purchase price at the time of sale. A sale can be paid in cash or put on the customer's tab (*veresiye*), which opens a receivable automatically.
- **Cash book** – collections, other income and expenses by category (rent, bills, salaries, material, …).
- **Debts and receivables** – who owes the shop and whom the shop owes, with partial payments. Money collected on a receivable is booked as income.
- **Analytics** – net profit per month, top-selling products, expense breakdown and low-stock list; earlier months can be browsed.
- **Invoices** – a sale can be turned into a PDF invoice and shared from the phone.
- **Onboarding** – first start asks for the shop details and monthly fixed costs and creates payment reminders for them.
- **User accounts and roles** – every request is authenticated; the owner manages staff accounts with limited access.
- **Web admin panel** – a desktop panel for the owner: monthly dashboard, products, transactions, debts and user management. Staff accounts see products, transactions and debts only.

## Architecture

```
┌──────────────────────┐   HTTP/JSON    ┌─────────────────────┐        ┌──────────────┐
│ kalfa-mobile         │ ─────────────▶ │ kalfa-backend       │ ─────▶ │ PostgreSQL 16│
│ React Native + Expo  │   shop Wi-Fi   │ FastAPI (async)     │ asyncpg│              │
└──────────────────────┘                └─────────────────────┘        └──────────────┘
┌──────────────────────┐   HTTP/JSON              ▲
│ kalfa-web            │ ─────────────────────────┘
│ React + Vite (admin) │
└──────────────────────┘
```

**Backend** (`kalfa-backend/`): routes → services → SQLAlchemy models, Pydantic v2 schemas for every request and response.

- One `transactions` table for sales, collections, other income and expenses (a `type` column), so monthly totals are a single query.
- A sale, its stock change and its receivable are written in one database transaction. The product row is locked (`SELECT … FOR UPDATE`) for the duration, so parallel sales can never oversell; debt payments lock the debt row the same way.
- A debt's remaining amount and paid flag only change through payments, so the numbers always add up.
- Business dates use the shop's time zone (`Europe/Istanbul`), not UTC, so a late-night sale lands on the right day.
- Money is stored as `NUMERIC(12,2)`.

**Mobile** (`kalfa-mobile/`): TypeScript, React Navigation (tabs + modal sheets), Axios. Long lists are paged from the API while scrolling. Colors and spacing live in one theme file.

**Web panel** (`kalfa-web/`): React, TypeScript and Vite. It talks to the same API as the app, refreshes expired access tokens automatically and hides pages the signed-in role may not use.

## Authentication and roles

- Sign-in with a username and password returns a short-lived **access token** (`ACCESS_TOKEN_MINUTES`, default 15) and a long-lived **refresh token** (`REFRESH_TOKEN_DAYS`, default 30). Clients send the access token as a bearer token and use the refresh token to get a new pair; refresh tokens are stored hashed and can be revoked.
- Passwords are hashed with bcrypt.
- **First owner:** while no user exists, the app (first start) or the web panel's setup screen creates the owner account. After that, only an owner can add users.
- **Setup token:** if the API has `SETUP_TOKEN` set, creating the first owner also requires that value, so a stranger cannot claim a freshly deployed server. The setup screens ask for it only when the server requires one; leave it unset on a LAN install.
- Failed sign-ins are throttled per username (5 failures in 15 minutes), so passwords cannot be guessed at speed. While a username is blocked, new sign-ins for it are refused, even with the right password, until the window passes; sessions already signed in keep working.

| Role | Can do |
|---|---|
| `owner` | everything: the monthly analytics dashboard, shop settings, employees, reminder management, users, product edits and deletion, expenses, debt edits and deletion |
| `staff` | day-to-day work: list and add products, add stock, record sales, collections and other income, create and pay debts, see the home summary (`/analytics/home`); no analytics dashboard, shop settings, expenses, edits or deletions, or user management |

## Tech stack

| | |
|---|---|
| Mobile | React Native 0.74, Expo SDK 51, TypeScript, React Navigation, Axios, expo-print |
| Web panel | React 18, TypeScript, Vite, React Router, Axios, Vitest + Testing Library |
| Backend | Python 3.12, FastAPI, SQLAlchemy 2 (async), asyncpg, Pydantic v2 |
| Database | PostgreSQL 16 |
| Tooling | Docker Compose, pytest + httpx, Ruff |

## Getting started

### Backend

Requires Docker.

```bash
cd kalfa-backend
cp .env.example .env          # set a real password and SECRET_KEY
docker compose up --build
```

With `ENVIRONMENT=production` the API refuses to start unless `SECRET_KEY` is a random value of at least 32 characters.

The API runs on `http://localhost:8000`; interactive docs are at `http://localhost:8000/docs`.
If port 5432 is already taken on your machine, set `DB_PORT` in `.env`.

The database schema is managed with Alembic. The container applies pending migrations
before starting the API (`python -m app.migrate`); run the same command yourself when
developing without Docker. After changing a model, create a migration with
`alembic revision --autogenerate -m "describe the change"`, review it, and commit it.

`DATABASE_URL` may be a plain `postgres://` or `postgresql://` URL (as hosting platforms provide it); the app converts it to the asyncpg form.

Optional demo data (the script logs in, so create the first user in the app first):

```bash
pip install requests
python seed_products.py path/to/products.csv --username USER --password PASS
```

### Mobile app

Requires Node.js 18+.

```bash
cd kalfa-mobile
npm install
npx expo start
```

On first start the app asks you to create the owner account; after that it shows a sign-in screen. The app finds the API automatically in the browser and in the Android emulator. On a real phone, point it at the computer running the backend:

```bash
EXPO_PUBLIC_API_URL=http://192.168.1.42:8000/api npx expo start
```

Release builds must also set `EXPO_PUBLIC_API_URL` to the deployed API (it is read at build time). Without it they fall back to `https://kalfa-api.onrender.com/api`, the placeholder address from `render.yaml`.

### Web admin panel

Requires Node.js 20+.

```bash
cd kalfa-web
npm install
VITE_API_URL=http://localhost:8000/api npm run dev   # http://localhost:5173
```

`VITE_API_URL` defaults to `http://localhost:8000/api` (see `kalfa-web/.env.example`); it is read at build time, so set it before `npm run build` too.
The browser calls the API from the panel's origin, so the backend must allow it through CORS: the default `CORS_ORIGINS=*` allows every origin, including the Vite dev server. When you restrict it, list the panel's address, e.g. `CORS_ORIGINS=http://localhost:5173,https://panel.example.com`.

Sign in with an account created in the app (or create the first owner account on the panel's setup screen). The access token is kept in memory only and the refresh token in `localStorage`; an expired access token is renewed automatically.

## Deployment

`render.yaml` is a [Render](https://render.com) blueprint with four resources: a PostgreSQL database (`kalfa-db`), the API as a Docker web service (`kalfa-api`, built from `kalfa-backend/`), the web panel as a static site (`kalfa-web`) and the main app for phones as a second static site (`kalfa-app`, the web build of `kalfa-mobile/` made with `npx expo export --platform web`).

1. Push the repository to GitHub, then in Render choose **New → Blueprint** and select it.
2. Render creates the database, generates `SECRET_KEY` and `SETUP_TOKEN`, and sets `ENVIRONMENT=production`. The container applies migrations on start and listens on the `PORT` Render provides; `/health` is the health check.
3. `CORS_ORIGINS` (API), `VITE_API_URL` (web panel) and `EXPO_PUBLIC_API_URL` (phone app) are set to placeholders: `https://kalfa-web.onrender.com,https://kalfa-app.onrender.com` for the API, and `https://kalfa-api.onrender.com/api` for both front ends. If Render gives your services different addresses, change them in the dashboard and redeploy `kalfa-web` and `kalfa-app`, since both API addresses are read at build time.
4. Right after the first deploy, create the owner account: open the panel's setup screen and enter the **setup token**, found in the Render dashboard under **kalfa-api → Environment → `SETUP_TOKEN`**. Until an owner exists, anyone who has the token can claim the server, so do this straight away and keep the token private.
5. On each phone, open the `kalfa-app` address (e.g. `https://kalfa-app.onrender.com`) in Chrome, sign in, then choose **⋮ → Ana ekrana ekle** (Add to Home screen). Kalfa then opens from its own icon, full screen like an installed app. The name, icon and colours come from `kalfa-mobile/public/manifest.json` and the `web` section of `app.json`.

The free database plan expires after a limited time and the free web service sleeps when idle; use paid plans for a real shop.

## Tests

The backend tests run against a real PostgreSQL database, because row locking and numeric types behave differently on SQLite.

```bash
cd kalfa-backend
pip install -r requirements-dev.txt
docker run -d --rm -p 55432:5432 -e POSTGRES_PASSWORD=test postgres:16-alpine
TEST_DATABASE_URL=postgresql+asyncpg://postgres:test@localhost:55432/postgres pytest
```

They cover sales and stock (including 20 parallel sales on 5 items in stock), credit sales, debt payments and edits, product paging, local business dates, authentication and role permissions, migrations and configuration.

The mobile app is type-checked:

```bash
cd kalfa-mobile
npx tsc --noEmit -p .
```

The web panel has its own unit tests (token refresh, route guards, Turkish number and date formatting):

```bash
cd kalfa-web
npm test
```

## Project structure

```
kalfa/
├── kalfa-backend/
│   ├── app/
│   │   ├── main.py            FastAPI app and routers
│   │   ├── models/            SQLAlchemy models
│   │   ├── migrate.py         applies Alembic migrations (python -m app.migrate)
│   │   ├── schemas/           Pydantic request/response models
│   │   ├── routes/            products, transactions, debts, reminders, analytics, shop
│   │   └── services/          sale, product and analytics logic
│   ├── migrations/            Alembic revisions
│   ├── tests/                 pytest suite
│   ├── Dockerfile
│   └── docker-compose.yml
├── kalfa-mobile/
│   ├── App.tsx
│   └── src/
│       ├── api/               typed API client
│       ├── screens/           Home, Inventory, Payments, Analytics, Settings, …
│       ├── modals/            sale, income, expense and collection sheets
│       ├── components/        shared UI pieces
│       ├── hooks/             data fetching and paging
│       └── theme/colors.ts    design tokens
├── kalfa-web/
│   └── src/
│       ├── api/               API client with token refresh
│       ├── auth/              session storage and auth context
│       ├── pages/             Login, Dashboard, Products, Transactions, Debts, Users
│       └── styles.css         Kalfa palette as CSS variables
├── render.yaml                Render blueprint (API, database, web panel)
└── seed_products.py           demo data loader
```

## Roadmap

- Barcode scanning for products
- Upgrade to the current Expo SDK

## Author

Mehmet Akif Üğüdür

Computer Engineering Graduate & Computer Science MSc Student
Focused on full-stack development, data science, and mobile applications.
