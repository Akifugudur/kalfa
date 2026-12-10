from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

DEFAULT_SECRET_KEY = "change_me_in_production"
# Placeholders shipped in the repo; never acceptable in production.
_PLACEHOLDER_SECRET_KEYS = {
    DEFAULT_SECRET_KEY,
    "change_me_in_production_use_a_long_random_string",
}
MIN_SECRET_KEY_LENGTH = 32


_SSLMODE_TO_ASYNCPG = {"require": "require", "verify-ca": "verify-ca", "verify-full": "verify-full"}


def normalize_database_url(url: str) -> str:
    """Return a SQLAlchemy asyncpg URL from a plain PostgreSQL URL.

    Hosting platforms hand out ``postgres://`` or ``postgresql://`` URLs. The
    scheme becomes ``postgresql+asyncpg://``. asyncpg rejects the libpq
    ``sslmode`` query parameter, so it is translated to ``ssl`` (or dropped
    for modes that do not require encryption).
    """
    for prefix in ("postgres://", "postgresql://"):
        if url.startswith(prefix):
            url = "postgresql+asyncpg://" + url[len(prefix):]
            break
    parts = urlsplit(url)
    if parts.scheme != "postgresql+asyncpg" or "sslmode" not in parts.query:
        return url
    query = []
    for key, value in parse_qsl(parts.query, keep_blank_values=True):
        if key == "sslmode":
            if value in _SSLMODE_TO_ASYNCPG:
                query.append(("ssl", _SSLMODE_TO_ASYNCPG[value]))
        else:
            query.append((key, value))
    return urlunsplit(parts._replace(query=urlencode(query)))


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",  # .env'deki fazladan değişkenleri yoksay
    )

    DATABASE_URL: str = "postgresql+asyncpg://kalfa:kalfa_secret@localhost:5432/kalfa_db"
    SECRET_KEY: str = DEFAULT_SECRET_KEY
    ENVIRONMENT: str = "development"
    # Business dates (sales, expenses, "this month") use the shop's local time.
    TIMEZONE: str = "Europe/Istanbul"

    ACCESS_TOKEN_MINUTES: int = 15
    REFRESH_TOKEN_DAYS: int = 30
    # Comma-separated list of allowed browser origins, or "*".
    CORS_ORIGINS: str = "*"
    # bcrypt work factor; tests lower it to keep the suite fast.
    BCRYPT_ROUNDS: int = 12
    # When set, creating the first owner (POST /auth/setup) requires this
    # value. Leave empty on a LAN/local install; set it on a public deploy so
    # a stranger cannot claim the shop before its owner does.
    SETUP_TOKEN: str = ""

    @field_validator("DATABASE_URL")
    @classmethod
    def _normalize_database_url(cls, v: str) -> str:
        return normalize_database_url(v)

    @property
    def is_dev(self) -> bool:
        return self.ENVIRONMENT == "development"

    @property
    def cors_origins(self) -> list[str]:
        return [o.strip() for o in self.CORS_ORIGINS.split(",") if o.strip()]


class InsecureSettingsError(RuntimeError):
    pass


def check_settings(s: Settings) -> Settings:
    # A plain exception rather than a pydantic validator: pydantic's error text
    # would echo every setting (secret key, database password) into the logs.
    if s.ENVIRONMENT == "production" and (
        s.SECRET_KEY in _PLACEHOLDER_SECRET_KEYS or len(s.SECRET_KEY) < MIN_SECRET_KEY_LENGTH
    ):
        raise InsecureSettingsError(
            "SECRET_KEY must be set to a random value of at least "
            f"{MIN_SECRET_KEY_LENGTH} characters when ENVIRONMENT=production "
            '(e.g. python -c "import secrets; print(secrets.token_urlsafe(48))")'
        )
    if not 4 <= s.BCRYPT_ROUNDS <= 31:
        raise InsecureSettingsError("BCRYPT_ROUNDS must be between 4 and 31")
    return s


settings = check_settings(Settings())
