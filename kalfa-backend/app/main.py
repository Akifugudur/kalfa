from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import settings
from app.deps import get_current_user, require_owner
from app.routes import (
    analytics,
    auth,
    debts,
    products,
    reminders,
    shop,
    transactions,
    users,
)


app = FastAPI(
    title="Kalfa API",
    description="Esnaf için basit iş yönetimi uygulaması",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    # Tokens travel in the Authorization header, never in cookies.
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Public auth endpoints; /logout and /me check the token themselves.
app.include_router(auth.router, prefix="/api/auth", tags=["Auth"])

# Every business endpoint needs a logged-in user; owner-only endpoints add
# require_owner on the route itself.
logged_in = [Depends(get_current_user)]
app.include_router(shop.router, prefix="/api/shop", tags=["Mağaza"], dependencies=logged_in)
app.include_router(
    products.router, prefix="/api/products", tags=["Ürünler"], dependencies=logged_in
)
app.include_router(
    transactions.router, prefix="/api/transactions", tags=["İşlemler"], dependencies=logged_in
)
app.include_router(
    debts.router, prefix="/api/debts", tags=["Borç & Alacak"], dependencies=logged_in
)
app.include_router(
    reminders.router, prefix="/api/reminders", tags=["Hatırlatıcılar"], dependencies=logged_in
)
app.include_router(
    analytics.router, prefix="/api/analytics", tags=["Analiz"], dependencies=logged_in
)
app.include_router(
    users.router,
    prefix="/api/users",
    tags=["Kullanıcılar"],
    dependencies=[Depends(require_owner)],
)


@app.get("/", tags=["Genel"])
async def root():
    return {"message": "Kalfa API çalışıyor", "version": "1.0.0"}


@app.get("/health", tags=["Genel"])
async def health():
    return {"status": "ok"}
