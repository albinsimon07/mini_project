"""FastAPI dependencies. Services are created once at startup and kept on app.state."""

from fastapi import Request

from app.db.manager import ConnectionManager
from app.services.query_service import QueryService


def get_connections(request: Request) -> ConnectionManager:
    return request.app.state.connections


def get_query_service(request: Request) -> QueryService:
    return request.app.state.query_service
