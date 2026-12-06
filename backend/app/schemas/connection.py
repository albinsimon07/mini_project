from datetime import datetime

from pydantic import BaseModel, Field, SecretStr, model_validator
from sqlalchemy.engine import URL

from app.db.dialects import normalize_backend


class ConnectionCreate(BaseModel):
    """Give either a full SQLAlchemy `url`, or `dialect` plus the individual fields."""

    name: str | None = Field(default=None, description="Display name for this connection.")
    url: SecretStr | None = Field(
        default=None,
        description="e.g. postgresql://user:pass@localhost:5432/shop, mysql://..., sqlite:///C:/data/shop.db",
    )
    dialect: str | None = Field(default=None, description="sqlite, postgresql, mysql, mariadb, mssql, oracle")
    host: str | None = None
    port: int | None = None
    username: str | None = None
    password: SecretStr | None = None
    database: str | None = Field(default=None, description="Database name (or file path for SQLite).")

    @model_validator(mode="after")
    def _require_target(self):
        if not self.url and not self.dialect:
            raise ValueError("Provide either 'url' or 'dialect' (with host/database fields).")
        return self

    def to_url(self) -> str | URL:
        if self.url:
            return self.url.get_secret_value()
        return URL.create(
            drivername=normalize_backend(self.dialect or ""),
            username=self.username,
            password=self.password.get_secret_value() if self.password else None,
            host=self.host,
            port=self.port,
            database=self.database,
        )


class ConnectionOut(BaseModel):
    id: str
    name: str
    dialect: str
    dialect_label: str
    url: str = Field(description="Connection URL with the password hidden.")
    created_at: datetime


class ColumnOut(BaseModel):
    name: str
    type: str
    nullable: bool
    primary_key: bool


class ForeignKeyOut(BaseModel):
    columns: list[str]
    references_table: str
    references_columns: list[str]


class TableOut(BaseModel):
    name: str
    type: str
    columns: list[ColumnOut]
    foreign_keys: list[ForeignKeyOut]


class SchemaOut(BaseModel):
    connection_id: str
    tables: list[TableOut]


class SupportedDatabase(BaseModel):
    dialect: str
    label: str
    driver: str
    installed: bool
    install_hint: str | None
    requires_password: bool = False
