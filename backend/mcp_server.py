
"""CommitmentOS MCP server using the official FastMCP SDK."""

from typing import Any

from mcp.server.fastmcp import FastMCP

from models.commitmentos import (
    ChangeHistory,
    Commitment,
    Conflict,
    ResolutionRequest,
)

from services.commitmentos import dashboard, extract_document, resolve_conflict

from lib.db import db, DATABASE_AVAILABLE


mcp = FastMCP(
    name="CommitmentOS",
    instructions="Evidence-backed academic commitment intelligence.",
    streamable_http_path="/mcp",
    stateless_http=True,
)


def require_database():
    if not DATABASE_AVAILABLE:
        raise RuntimeError(
            "MongoDB is not configured. Set MONGO_URL and DB_NAME "
            "in backend/.env to use database features."
        )


@mcp.tool()
async def upload_document(document_id: str, user_id: str) -> dict[str, Any]:
    """Check the processing status of an uploaded academic document."""
    require_database()

    doc = await db.documents.find_one(
        {"id": document_id, "user_id": user_id},
        {"_id": 0},
    )

    return {
        "document_id": document_id,
        "processing_status": (
            doc.get("processing_status") if doc else "not_found"
        ),
    }


@mcp.tool()
async def extract_commitments(
    document_id: str,
    user_id: str,
) -> dict[str, Any]:
    """Extract validated academic commitments from a document."""
    require_database()

    result = await extract_document(user_id, document_id)

    return {
        "document_id": document_id,
        "provider": result["provider"],
        "commitments": [
            item.model_dump(mode="json")
            for item in result["commitments"]
        ],
        "conflicts": [
            item.model_dump(mode="json")
            for item in result["conflicts"]
        ],
        "notes": result["notes"],
    }


@mcp.tool()
async def list_commitments(
    user_id: str,
    subject: str | None = None,
    category: str | None = None,
    status: str | None = None,
    deadline: str | None = None,
    confirmation_status: str | None = None,
) -> list[dict[str, Any]]:
    """List a student's academic commitments with optional filters."""
    require_database()

    query: dict[str, Any] = {"user_id": user_id}

    if subject:
        query["subject"] = {"$regex": subject, "$options": "i"}
    if category:
        query["category"] = category
    if status:
        query["status"] = status
    if deadline:
        query["due_date"] = deadline
    if confirmation_status:
        query["confirmation_status"] = confirmation_status

    documents = await db.commitments.find(
        query, {"_id": 0}
    ).to_list(100)

    return [
        Commitment(**doc).model_dump(mode="json")
        for doc in documents
    ]


@mcp.tool()
async def find_conflicts(user_id: str) -> list[dict[str, Any]]:
    """Find conflicts between related academic records."""
    require_database()

    documents = await db.conflicts.find(
        {"user_id": user_id},
        {"_id": 0},
    ).to_list(100)

    return [
        Conflict(**doc).model_dump(mode="json")
        for doc in documents
    ]


@mcp.tool()
async def get_conflict_details(
    conflict_id: str,
    user_id: str,
) -> dict[str, Any]:
    """Retrieve conflicting values and their source evidence."""
    require_database()

    doc = await db.conflicts.find_one(
        {"id": conflict_id, "user_id": user_id},
        {"_id": 0},
    )

    if not doc:
        return {"error": "Conflict not found"}

    return Conflict(**doc).model_dump(mode="json")


@mcp.tool()
async def resolve_conflict_tool(
    conflict_id: str,
    user_id: str,
    decision: str,
    selected_value: Any | None = None,
    reason: str | None = None,
) -> dict[str, Any]:
    """Record an explicit conflict resolution decision."""
    require_database()

    conflict = await resolve_conflict(
        user_id,
        conflict_id,
        ResolutionRequest(
            decision=decision,
            selected_value=selected_value,
            reason=reason,
        ),
    )

    return conflict.model_dump(mode="json")


@mcp.tool()
async def get_document_history(
    user_id: str,
    document_id: str | None = None,
) -> list[dict[str, Any]]:
    """Retrieve document uploads and commitment changes."""
    require_database()

    query: dict[str, Any] = {"user_id": user_id}

    if document_id:
        query["source_document_id"] = document_id

    documents = await db.history.find(
        query, {"_id": 0}
    ).sort("timestamp", -1).to_list(100)

    return [
        ChangeHistory(**doc).model_dump(mode="json")
        for doc in documents
    ]


@mcp.tool()
async def get_academic_summary(user_id: str) -> dict[str, Any]:
    """Summarize upcoming commitments and unresolved conflicts."""
    require_database()
    return await dashboard(user_id)


@mcp.resource(
    "commitmentos://commitments",
    name="commitments",
    description="Read-only commitment guidance.",
    mime_type="application/json",
)
async def commitments_resource() -> str:
    return "Use list_commitments with an explicit user_id."


@mcp.resource(
    "commitmentos://conflicts",
    name="conflicts",
    description="Read-only conflict guidance.",
    mime_type="text/plain",
)
async def conflicts_resource() -> str:
    return "Use find_conflicts and get_conflict_details to inspect evidence."


@mcp.resource(
    "commitmentos://documents",
    name="documents",
    description="Read-only document guidance.",
    mime_type="text/plain",
)
async def documents_resource() -> str:
    return "Use upload_document and extract_commitments with explicit scope."


@mcp.resource(
    "commitmentos://history",
    name="history",
    description="Read-only history guidance.",
    mime_type="text/plain",
)
async def history_resource() -> str:
    return "Use get_document_history with explicit user scope."


@mcp.prompt()
async def daily_academic_review() -> str:
    """Review today's academic commitments and conflicts."""
    return (
        "Call get_academic_summary, list_commitments and find_conflicts. "
        "Summarize what is due soon and what needs attention."
    )


@mcp.prompt()
async def resolve_deadline_conflict() -> str:
    """Guide a student through a deadline conflict."""
    return (
        "Call find_conflicts and get_conflict_details. "
        "Present both source excerpts and ask the student to choose."
    )


@mcp.prompt()
async def summarize_upcoming_exams() -> str:
    """Summarize upcoming examinations with source evidence."""
    return (
        "Call list_commitments filtered by category=examination. "
        "Present upcoming dates, subjects and source documents."
    )


@mcp.prompt()
async def review_academic_commitments() -> str:
    """Review commitments for missing deadlines and evidence quality."""
    return (
        "Call list_commitments and get_academic_summary. "
        "Group confirmed, pending, missing-deadline and conflicting items."
    )
