
from typing import Annotated

from fastapi import APIRouter, Depends, File, UploadFile, HTTPException

from clerk_auth import require_user

from models.commitmentos import (
    ChangeHistory,
    Commitment,
    Conflict,
    Document,
    ResolutionRequest,
    SettingsResponse,
)

from services.commitmentos import (
    dashboard,
    extract_document,
    ingest_document,
    list_collection,
    resolve_conflict,
    settings,
)

from lib.db import db, DATABASE_AVAILABLE


router = APIRouter(prefix="/commitmentos", tags=["commitmentos"])


def require_database():
    if not DATABASE_AVAILABLE:
        raise HTTPException(
            status_code=503,
            detail="MongoDB is not configured. Connect MongoDB Atlas to use this feature.",
        )


@router.get("/dashboard")
async def get_dashboard(user: dict = Depends(require_user)):
    require_database()
    return await dashboard(user["user_id"])


@router.get("/settings", response_model=SettingsResponse)
async def get_settings(user: dict = Depends(require_user)):
    return settings()


@router.get("/documents", response_model=list[Document])
async def get_documents(user: dict = Depends(require_user)):
    require_database()
    return await list_collection(user["user_id"], "documents", Document)


@router.post("/documents", response_model=Document)
async def upload_document(
    file: Annotated[UploadFile, File(...)],
    user: dict = Depends(require_user),
):
    require_database()
    return await ingest_document(
        user["user_id"],
        file.filename or "document.pdf",
        file.content_type,
        await file.read(),
    )


@router.get("/documents/{document_id}", response_model=Document)
async def get_document(
    document_id: str,
    user: dict = Depends(require_user),
):
    require_database()

    docs = await db.documents.find(
        {"id": document_id, "user_id": user["user_id"]},
        {"_id": 0},
    ).to_list(1)

    if not docs:
        raise HTTPException(status_code=404, detail="Document not found")

    return Document(**docs[0])


@router.delete("/documents/{document_id}", status_code=204)
async def delete_document(
    document_id: str,
    user: dict = Depends(require_user),
):
    require_database()

    doc = await db.documents.find_one(
        {"id": document_id, "user_id": user["user_id"]},
        {"_id": 0},
    )

    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")

    await db.documents.delete_one(
        {"id": document_id, "user_id": user["user_id"]}
    )


@router.post("/documents/{document_id}/extract")
async def extract(
    document_id: str,
    user: dict = Depends(require_user),
):
    require_database()
    return await extract_document(user["user_id"], document_id)


@router.get("/commitments", response_model=list[Commitment])
async def get_commitments(user: dict = Depends(require_user)):
    require_database()
    return await list_collection(
        user["user_id"], "commitments", Commitment
    )


@router.get("/conflicts", response_model=list[Conflict])
async def get_conflicts(user: dict = Depends(require_user)):
    require_database()
    return await list_collection(
        user["user_id"], "conflicts", Conflict
    )


@router.post("/conflicts/{conflict_id}/resolve", response_model=Conflict)
async def resolve(
    conflict_id: str,
    request: ResolutionRequest,
    user: dict = Depends(require_user),
):
    require_database()
    return await resolve_conflict(
        user["user_id"], conflict_id, request
    )


@router.get("/history", response_model=list[ChangeHistory])
async def get_history(user: dict = Depends(require_user)):
    require_database()
    return await list_collection(
        user["user_id"], "history", ChangeHistory
    )
