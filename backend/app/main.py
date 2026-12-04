"""FastAPI application factory."""

from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.routes import connections, health, query
from app.core.config import Settings, get_settings
from app.core.errors import register_error_handlers
from app.db.manager import ConnectionManager
from app.graph.builder import build_graph
from app.llm.service import AnthropicLLMService, LLMService
from app.services.query_service import QueryService


def create_app(settings: Settings | None = None, llm: LLMService | None = None) -> FastAPI:
    settings = settings or get_settings()

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        yield
        app.state.connections.close_all()

    app = FastAPI(title=settings.app_name, version="1.0.0", lifespan=lifespan)

    connection_manager = ConnectionManager()
    graph = build_graph(llm or AnthropicLLMService(settings), connection_manager, settings)
    app.state.settings = settings
    app.state.connections = connection_manager
    app.state.query_service = QueryService(graph, connection_manager)

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_methods=["*"],
        allow_headers=["*"],
    )
    register_error_handlers(app)

    app.include_router(health.router)
    app.include_router(connections.router)
    app.include_router(query.router)
    return app
