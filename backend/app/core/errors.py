"""Domain exceptions and their mapping to HTTP responses."""

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse


class AppError(Exception):
    """Base class for errors that should reach the client with a clear message."""

    status_code = 400
    code = "app_error"

    def __init__(self, message: str, *, details: dict | None = None):
        super().__init__(message)
        self.message = message
        self.details = details or {}


class UnsupportedDatabaseError(AppError):
    status_code = 400
    code = "database_not_supported"


class DriverNotInstalledError(AppError):
    status_code = 400
    code = "driver_not_installed"


class DatabaseConnectionError(AppError):
    status_code = 400
    code = "database_connection_failed"


class PasswordRequiredError(AppError):
    status_code = 400
    code = "password_required"


class ConnectionNotFoundError(AppError):
    status_code = 404
    code = "connection_not_found"


class SessionNotFoundError(AppError):
    status_code = 404
    code = "session_not_found"


class InvalidSessionStateError(AppError):
    status_code = 409
    code = "invalid_session_state"


class LLMNotConfiguredError(AppError):
    status_code = 503
    code = "llm_not_configured"


class LLMError(AppError):
    status_code = 502
    code = "llm_error"


def register_error_handlers(app: FastAPI) -> None:
    @app.exception_handler(AppError)
    async def _handle_app_error(_: Request, exc: AppError) -> JSONResponse:
        return JSONResponse(
            status_code=exc.status_code,
            content={"error": {"code": exc.code, "message": exc.message, "details": exc.details}},
        )
