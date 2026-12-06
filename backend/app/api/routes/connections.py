from typing import Annotated

import json

from fastapi import APIRouter, Depends, Request, status

from app.api.deps import get_connections
from app.db.dialects import driver_status
from app.db.manager import ConnectionManager, DatabaseConnection
from app.schemas.connection import ConnectionCreate, ConnectionOut, SchemaOut, SupportedDatabase

router = APIRouter(prefix="/api", tags=["connections"])
Connections = Annotated[ConnectionManager, Depends(get_connections)]


def _out(conn: DatabaseConnection) -> ConnectionOut:
    return ConnectionOut(
        id=conn.id,
        name=conn.name,
        dialect=conn.dialect.name,
        dialect_label=conn.dialect.label,
        url=conn.safe_url,
        created_at=conn.created_at,
    )


@router.get("/databases/supported", response_model=list[SupportedDatabase])
def supported_databases():
    """Every database type this server can connect to, and whether its driver is installed."""
    return driver_status()


@router.post("/connections", response_model=ConnectionOut, status_code=status.HTTP_201_CREATED)
def create_connection(body: ConnectionCreate, connections: Connections):
    """Test a database connection and register it. Unsupported databases get a clear error."""
    conn = connections.connect(body.to_url(), name=body.name)
    connections.describe_schema(conn.id, refresh=True)
    return _out(conn)


@router.get("/connections", response_model=list[ConnectionOut])
def list_connections(connections: Connections):
    return [_out(c) for c in connections.all()]


@router.get("/connections/{connection_id}/schema", response_model=SchemaOut)
def get_schema(connection_id: str, connections: Connections, refresh: bool = False):
    return SchemaOut(connection_id=connection_id, tables=connections.describe_schema(connection_id, refresh=refresh))


@router.delete("/connections/{connection_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_connection(connection_id: str, connections: Connections):
    connections.remove(connection_id)


@router.post("/connections/release", status_code=status.HTTP_204_NO_CONTENT)
async def release_connections(request: Request, connections: Connections):
    """Close several connections at once. The UI calls this with navigator.sendBeacon when
    its tab closes, so the body arrives as text/plain JSON: {"ids": ["...", ...]}."""
    try:
        ids = json.loads(await request.body() or b"{}").get("ids", [])
    except (ValueError, AttributeError):
        ids = []
    for connection_id in ids if isinstance(ids, list) else []:
        connections.discard(str(connection_id))
