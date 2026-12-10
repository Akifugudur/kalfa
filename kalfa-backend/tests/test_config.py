import pytest

from app.config import Settings, normalize_database_url

ASYNC = "postgresql+asyncpg://u:p@host:5432/db"


@pytest.mark.parametrize(
    "url",
    ["postgres://u:p@host:5432/db", "postgresql://u:p@host:5432/db", ASYNC],
)
def test_scheme_is_normalised(url):
    assert normalize_database_url(url) == ASYNC


def test_sslmode_require_becomes_ssl():
    assert normalize_database_url("postgres://u:p@h/db?sslmode=require") == (
        "postgresql+asyncpg://u:p@h/db?ssl=require"
    )


@pytest.mark.parametrize("mode", ["disable", "allow", "prefer"])
def test_sslmode_without_encryption_is_dropped(mode):
    assert normalize_database_url(f"postgres://u:p@h/db?sslmode={mode}") == (
        "postgresql+asyncpg://u:p@h/db"
    )


def test_other_query_params_are_kept():
    out = normalize_database_url("postgres://u:p@h/db?sslmode=verify-full&application_name=x")
    assert out == "postgresql+asyncpg://u:p@h/db?ssl=verify-full&application_name=x"


def test_settings_applies_normalisation():
    s = Settings(DATABASE_URL="postgres://u:p@h/db", _env_file=None)
    assert s.DATABASE_URL == "postgresql+asyncpg://u:p@h/db"
