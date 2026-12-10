import re
import uuid
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field, field_validator

USERNAME_RE = re.compile(r"^[a-z0-9._-]{3,50}$")
USERNAME_ERROR = (
    "Kullanıcı adı 3-50 karakter olmalı; yalnızca harf (a-z), rakam, "
    "'.', '_' ve '-' içerebilir"
)
PASSWORD_MIN = 8
# bcrypt only looks at the first 72 bytes of a password.
PASSWORD_MAX_BYTES = 72

Role = Literal["owner", "staff"]


def normalize_username(value: str) -> str:
    return value.strip().lower()


def _valid_username(value: str) -> str:
    value = normalize_username(value)
    if not USERNAME_RE.fullmatch(value):
        raise ValueError(USERNAME_ERROR)
    return value


def _valid_password(value: str) -> str:
    if len(value.encode("utf-8")) > PASSWORD_MAX_BYTES:
        raise ValueError("Şifre çok uzun (en fazla 72 bayt)")
    return value


def _valid_full_name(value: str) -> str:
    value = value.strip()
    if not value:
        raise ValueError("Ad soyad boş olamaz")
    return value


class UserResponse(BaseModel):
    model_config = {"from_attributes": True}

    id: uuid.UUID
    username: str
    full_name: str
    role: Role
    is_active: bool
    created_at: datetime


class TokenResponse(BaseModel):
    access_token: str
    refresh_token: str
    token_type: Literal["bearer"] = "bearer"
    expires_in: int
    user: UserResponse


class AuthStatus(BaseModel):
    setup_required: bool
    # True when POST /auth/setup needs the server's SETUP_TOKEN.
    setup_token_required: bool = False


class _NewUserFields(BaseModel):
    username: str
    full_name: str = Field(..., min_length=1, max_length=200)
    password: str = Field(..., min_length=PASSWORD_MIN)

    @field_validator("username")
    @classmethod
    def _check_username(cls, v: str) -> str:
        return _valid_username(v)

    @field_validator("password")
    @classmethod
    def _check_password(cls, v: str) -> str:
        return _valid_password(v)

    @field_validator("full_name")
    @classmethod
    def _check_full_name(cls, v: str) -> str:
        return _valid_full_name(v)


class SetupRequest(_NewUserFields):
    # Only checked when the server has a SETUP_TOKEN configured.
    setup_token: str | None = Field(None, max_length=200)


class LoginRequest(BaseModel):
    # Not validated against the username rules: a malformed name simply fails
    # with the same 401 as any other wrong username.
    username: str = Field(..., max_length=200)
    password: str = Field(..., max_length=200)


class RefreshRequest(BaseModel):
    refresh_token: str = Field(..., max_length=200)


class UserCreate(_NewUserFields):
    role: Role


class UserUpdate(BaseModel):
    full_name: str | None = Field(None, min_length=1, max_length=200)
    role: Role | None = None
    is_active: bool | None = None
    password: str | None = Field(None, min_length=PASSWORD_MIN)

    @field_validator("password")
    @classmethod
    def _check_password(cls, v: str | None) -> str | None:
        return None if v is None else _valid_password(v)

    @field_validator("full_name")
    @classmethod
    def _check_full_name(cls, v: str | None) -> str | None:
        return None if v is None else _valid_full_name(v)
