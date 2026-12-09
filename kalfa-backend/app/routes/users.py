import uuid

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.db import get_db
from app.deps import require_owner
from app.models.user import User, UserRole
from app.schemas.auth import UserCreate, UserResponse, UserUpdate
from app.services import auth_service

# Every endpoint here is owner-only (enforced where the router is mounted).
router = APIRouter()

USERNAME_TAKEN = "Bu kullanıcı adı zaten kullanılıyor"
USER_NOT_FOUND = "Kullanıcı bulunamadı"
SELF_CHANGE = "Kendi hesabınızı pasifleştiremez veya yetkinizi düşüremezsiniz"
LAST_OWNER = "Son aktif mağaza sahibi pasifleştirilemez veya yetkisi düşürülemez"


@router.get("/", response_model=list[UserResponse])
async def list_users(db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(User).order_by(User.created_at, User.username))
    return list(result.scalars().all())


@router.post("/", response_model=UserResponse, status_code=status.HTTP_201_CREATED)
async def create_user(data: UserCreate, db: AsyncSession = Depends(get_db)):
    if await auth_service.get_user_by_username(db, data.username):
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=USERNAME_TAKEN)
    user = User(
        username=data.username,
        full_name=data.full_name,
        password_hash=await auth_service.hash_password(data.password),
        role=data.role,
        is_active=True,
    )
    db.add(user)
    try:
        await db.flush()
    except IntegrityError:  # lost a race for the same username
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=USERNAME_TAKEN)
    await db.refresh(user)
    return user


@router.patch("/{user_id}", response_model=UserResponse)
async def update_user(
    user_id: uuid.UUID,
    data: UserUpdate,
    current: User = Depends(require_owner),
    db: AsyncSession = Depends(get_db),
):
    changes = data.model_dump(exclude_none=True)
    # Serialise with other user changes so two owners cannot demote each other
    # at the same time and leave the shop without an active owner.
    await auth_service.lock_users(db)
    user = await db.get(User, user_id, populate_existing=True)
    if user is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=USER_NOT_FOUND)

    deactivating = changes.get("is_active") is False and user.is_active
    demoting = (
        changes.get("role", user.role) != UserRole.OWNER.value
        and user.role == UserRole.OWNER.value
    )
    if deactivating or demoting:
        if user.id == current.id:
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=SELF_CHANGE)
        if (
            user.role == UserRole.OWNER.value
            and user.is_active
            and await auth_service.count_active_owners(db, exclude=user.id) == 0
        ):
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=LAST_OWNER)

    if "full_name" in changes:
        user.full_name = changes["full_name"]
    if "role" in changes:
        user.role = changes["role"]
    if "is_active" in changes:
        user.is_active = changes["is_active"]
    if "password" in changes:
        user.password_hash = await auth_service.hash_password(changes["password"])
    if deactivating or "password" in changes:
        await auth_service.revoke_user_tokens(db, user.id)
    await db.flush()
    await db.refresh(user)
    return user
