"""FastAPI application factory."""

import asyncio
import contextlib
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.routes import connections, health, query
from app.core.config import Settings, get_settings
from app.core.errors import register_error_handlers
from app.db.manager import ConnectionManager
from app.graph.builder import build_graph
from app.llm.service import GeminiLLMService, LLMService
from app.services.query_service import QueryService


def create_app(settings: Settings | None = None, llm: LLMService | None = None) -> FastAPI:
    settings = settings or get_settings()

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        async def sweep_idle():
            # Release idle connections (and their passwords) even when no requests come in.
            while True:
                await asyncio.sleep(60)
                app.state.connections.purge_idle()

        sweeper = asyncio.create_task(sweep_idle())
        try:
            yield
        finally:
            sweeper.cancel()
            with contextlib.suppress(asyncio.CancelledError):
                await sweeper
            app.state.connections.close_all()

    app = FastAPI(title=settings.app_name, version="1.0.0", lifespan=lifespan)

    connection_manager = ConnectionManager(idle_timeout=settings.connection_idle_minutes * 60)
    llm = llm or GeminiLLMService(settings)
    graph = build_graph(llm, connection_manager, settings)
    app.state.settings = settings
    app.state.connections = connection_manager
    app.state.query_service = QueryService(graph, connection_manager, llm)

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
