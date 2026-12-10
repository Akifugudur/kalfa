import hmac
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
from app.db import get_db
from app.deps import get_current_user
from app.models.user import User, UserRole
from app.schemas.auth import (
    AuthStatus,
    LoginRequest,
    RefreshRequest,
    SetupRequest,
    TokenResponse,
    UserResponse,
    normalize_username,
)
from app.services import auth_service
from app.services.login_throttle import login_throttle

router = APIRouter()

INVALID_CREDENTIALS = "Kullanıcı adı veya şifre hatalı"
TOO_MANY_ATTEMPTS = "Çok fazla deneme. 15 dakika sonra tekrar deneyin."
SETUP_DONE = "Kurulum zaten tamamlanmış"
BAD_SETUP_TOKEN = "Kurulum anahtarı hatalı"
INVALID_REFRESH = "Oturumun süresi doldu, lütfen tekrar giriş yapın"


def _invalid_refresh() -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail=INVALID_REFRESH,
        headers={"WWW-Authenticate": "Bearer"},
    )


@router.get("/status", response_model=AuthStatus)
async def auth_status(db: AsyncSession = Depends(get_db)):
    return AuthStatus(
        setup_required=not await auth_service.any_user_exists(db),
        setup_token_required=bool(settings.SETUP_TOKEN),
    )


def _setup_token_ok(given: str | None) -> bool:
    expected = settings.SETUP_TOKEN
    if not expected:
        return True
    return hmac.compare_digest((given or "").encode("utf-8"), expected.encode("utf-8"))


@router.post("/setup", response_model=TokenResponse)
async def setup(data: SetupRequest, db: AsyncSession = Depends(get_db)):
    """İlk kullanıcıyı (mağaza sahibi) oluşturur; yalnızca hiç kullanıcı yokken."""
    if not _setup_token_ok(data.setup_token):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=BAD_SETUP_TOKEN)
    # The lock is held until the request's transaction ends, so two concurrent
    # setup calls cannot both see an empty users table.
    await auth_service.lock_users(db)
    if await auth_service.any_user_exists(db):
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=SETUP_DONE)
    user = User(
        username=data.username,
        full_name=data.full_name,
        password_hash=await auth_service.hash_password(data.password),
        role=UserRole.OWNER.value,
        is_active=True,
    )
    db.add(user)
    await db.flush()
    return await auth_service.issue_tokens(db, user)


@router.post("/login", response_model=TokenResponse)
async def login(data: LoginRequest, db: AsyncSession = Depends(get_db)):
    username = normalize_username(data.username)
    # Reserve the attempt before any await (see LoginThrottle.try_acquire).
    if not login_throttle.try_acquire(username):
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS, detail=TOO_MANY_ATTEMPTS
        )
    user = await auth_service.authenticate(db, username, data.password)
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED, detail=INVALID_CREDENTIALS
        )
    login_throttle.reset(username)
    return await auth_service.issue_tokens(db, user)


@router.post("/refresh", response_model=TokenResponse)
async def refresh(data: RefreshRequest, db: AsyncSession = Depends(get_db)):
    # Row lock: two concurrent refreshes with one token cannot both rotate it.
    stored = await auth_service.find_refresh_token(db, data.refresh_token, for_update=True)
    if stored is None:
        raise _invalid_refresh()
    if stored.revoked_at is not None:
        # A rotated-away token came back: assume it was stolen and end every
        # session of that user. Commit now; raising would roll it back.
        await auth_service.revoke_user_tokens(db, stored.user_id)
        await db.commit()
        raise _invalid_refresh()
    now = datetime.now(timezone.utc)
    if stored.expires_at <= now:
        raise _invalid_refresh()
    user = await db.get(User, stored.user_id)
    if user is None or not user.is_active:
        raise _invalid_refresh()
    stored.revoked_at = now
    return await auth_service.issue_tokens(db, user)


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
async def logout(
    data: RefreshRequest,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    stored = await auth_service.find_refresh_token(db, data.refresh_token)
    if stored is not None and stored.user_id == user.id and stored.revoked_at is None:
        stored.revoked_at = datetime.now(timezone.utc)
        await db.flush()


@router.get("/me", response_model=UserResponse)
async def me(user: User = Depends(get_current_user)):
    return user
