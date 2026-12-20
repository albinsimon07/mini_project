from typing import Annotated

from fastapi import APIRouter, Depends

from app.api.deps import get_query_service
from app.schemas.query import ClarifyRequest, ConfirmRequest, QueryRequest, QueryResponse, SummaryResponse
from app.services.query_service import QueryService

router = APIRouter(prefix="/api/query", tags=["query"])
Service = Annotated[QueryService, Depends(get_query_service)]


@router.post("", response_model=QueryResponse)
def ask(body: QueryRequest, service: Service):
    """Ask a question in plain English.

    The response `status` tells the client what to do next:
    - `needs_clarification`: show `clarification_questions`, then POST the answer to `/{session_id}/clarify`
    - `needs_confirmation`: show `sql`, then POST `{"approve": true|false}` to `/{session_id}/confirm`
    - `completed`: `result` holds the rows (or `affected_rows` for a change)
    - `rejected` / `cancelled` / `error`: `message` explains why
    """
    return service.ask(body.connection_id, body.question)


@router.post("/{session_id}/clarify", response_model=QueryResponse)
def clarify(session_id: str, body: ClarifyRequest, service: Service):
    return service.clarify(session_id, body.answer)


@router.post("/{session_id}/confirm", response_model=QueryResponse)
def confirm(session_id: str, body: ConfirmRequest, service: Service):
    return service.confirm(session_id, body.approve)


@router.post("/{session_id}/summary", response_model=SummaryResponse)
def summarize(session_id: str, service: Service):
    """Plain-English answer for a `completed` query, written from its results.

    Call it right after receiving a completed response: the table can be shown at once
    while this runs. The answer is cached per session.
    """
    return service.summarize(session_id)


@router.get("/{session_id}", response_model=QueryResponse)
def get_session(session_id: str, service: Service):
    return service.get(session_id)
