import uuid
from datetime import datetime, timedelta, timezone

from fastapi.concurrency import run_in_threadpool
from sqlalchemy import exists, func, select, text, update
from sqlalchemy.ext.asyncio import AsyncSession

from app import security
from app.config import settings
from app.models.user import RefreshToken, User, UserRole
from app.schemas.auth import TokenResponse, UserResponse

# Transaction-scoped advisory lock serialising changes to the set of users
# (first-owner setup, role/active changes guarded by the last-owner rule).
USERS_LOCK_KEY = 4_811_001


async def lock_users(db: AsyncSession) -> None:
    await db.execute(text("SELECT pg_advisory_xact_lock(:k)"), {"k": USERS_LOCK_KEY})


async def any_user_exists(db: AsyncSession) -> bool:
    return bool(await db.scalar(select(exists().select_from(User))))


async def get_user_by_username(db: AsyncSession, username: str) -> User | None:
    result = await db.execute(select(User).where(User.username == username))
    return result.scalar_one_or_none()


async def count_active_owners(db: AsyncSession, exclude: uuid.UUID | None = None) -> int:
    q = select(func.count()).select_from(User).where(
        User.role == UserRole.OWNER.value, User.is_active.is_(True)
    )
    if exclude is not None:
        q = q.where(User.id != exclude)
    return await db.scalar(q)


async def hash_password(password: str) -> str:
    # bcrypt is deliberately slow; keep it off the event loop.
    return await run_in_threadpool(security.hash_password, password)


async def authenticate(db: AsyncSession, username: str, password: str) -> User | None:
    """Return the user for valid credentials of an active account, else None.

    Unknown usernames still pay for a bcrypt check so response times do not
    reveal which usernames exist.
    """
    user = await get_user_by_username(db, username)
    if user is None:
        await run_in_threadpool(security.burn_password_check, password)
        return None
    ok = await run_in_threadpool(security.verify_password, password, user.password_hash)
    if not ok or not user.is_active:
        return None
    return user


async def issue_tokens(db: AsyncSession, user: User) -> TokenResponse:
    now = datetime.now(timezone.utc)
    refresh = security.new_refresh_token()
    db.add(
        RefreshToken(
            user_id=user.id,
            token_hash=security.hash_refresh_token(refresh),
            expires_at=now + timedelta(days=settings.REFRESH_TOKEN_DAYS),
            created_at=now,
        )
    )
    await db.flush()
    return TokenResponse(
        access_token=security.create_access_token(user.id, user.role, now=now),
        refresh_token=refresh,
        expires_in=settings.ACCESS_TOKEN_MINUTES * 60,
        user=UserResponse.model_validate(user),
    )


async def find_refresh_token(
    db: AsyncSession, token: str, for_update: bool = False
) -> RefreshToken | None:
    q = select(RefreshToken).where(
        RefreshToken.token_hash == security.hash_refresh_token(token)
    )
    if for_update:
        q = q.with_for_update()
    result = await db.execute(q)
    return result.scalar_one_or_none()


async def revoke_user_tokens(db: AsyncSession, user_id: uuid.UUID) -> None:
    await db.execute(
        update(RefreshToken)
        .where(RefreshToken.user_id == user_id, RefreshToken.revoked_at.is_(None))
        .values(revoked_at=datetime.now(timezone.utc))
    )
