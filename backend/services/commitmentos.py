
import json
import os
import re
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from openai import AsyncOpenAI
from fastapi import HTTPException
from pymongo import ReturnDocument

from lib.dates import today_iso
from lib.db import db
from lib.storage import MAX_FILE_SIZE, delete_document, hash_bytes, save_document

from models.commitmentos import (
    ChangeHistory,
    Commitment,
    Conflict,
    ConflictValue,
    DashboardSummary,
    Document,
    Evidence,
    ExtractedCommitment,
    ExtractionPayload,
    ResolutionRequest,
    SettingsResponse,
    new_id,
)


LLM_MODEL = os.environ.get("LLM_MODEL", "gpt-5.4")


def provider_mode() -> str:
    return "llm" if os.environ.get("OPENAI_API_KEY") else "mock"


def _normalize(value: str | None) -> str:
    return re.sub(r"[^a-z0-9]+", " ", (value or "").lower()).strip()


def _assignment_marker(value: str) -> str:
    match = re.search(
        r"(?:assignment|assign\.?|quiz|project|exam|examination|report)\s*(?:no\.?|number)?\s*(\d+)",
        value.lower(),
    )
    return match.group(1) if match else ""


def matching_score(left: ExtractedCommitment, right: Commitment) -> float:
    left_code = _normalize(left.course_code)
    right_code = _normalize(right.course_code)

    if left_code and right_code and left_code == right_code:
        return 0.92

    left_subject = _normalize(left.subject)
    right_subject = _normalize(right.subject)

    if left_subject and right_subject and left_subject != right_subject:
        return 0.0

    if (
        _assignment_marker(left.title)
        and _assignment_marker(left.title) == _assignment_marker(right.title)
    ):
        title_tokens = set(_normalize(left.title).split())
        right_tokens = set(_normalize(right.title).split())
        overlap = len(title_tokens & right_tokens) / max(
            len(title_tokens | right_tokens), 1
        )
        return 0.72 + overlap * 0.2

    title_tokens = set(_normalize(left.title).split())
    right_tokens = set(_normalize(right.title).split())
    overlap = len(title_tokens & right_tokens) / max(
        len(title_tokens | right_tokens), 1
    )

    return overlap if overlap >= 0.55 else 0.0


def _page_blocks(text: str) -> str:
    return text[:18000]


async def _extract_with_llm(
    text: str,
    filename: str,
) -> ExtractionPayload:

    key = os.environ.get("OPENAI_API_KEY")

    if not key:
        return _extract_with_rules(text)

    system = """
    You extract academic commitments from PDF text.

    Extract assignments, examinations, exams, projects,
    presentations, quizzes, reports, and other academic responsibilities.

    Rules:
    1. Never invent dates or deadlines.
    2. Use null when a deadline is missing.
    3. Preserve ambiguous date wording in date_expression.
    4. Use YYYY-MM-DD format when a date is clear.
    5. Include the exact supporting text from the document.
    6. Include the correct page number.
    7. Extract the subject and course code when available.
    8. Include submission requirements when available.
    9. Set provider to "llm".
    10. Include notes as a list of strings.

    Return structured data matching the supplied schema.
    """

    client = AsyncOpenAI(api_key=key)

    try:
        response = await client.responses.parse(
            model=LLM_MODEL,
            instructions=system,
            input=(
                f"Filename: {filename}\n\n"
                f"PDF text with page markers:\n{_page_blocks(text)}"
            ),
            text_format=ExtractionPayload,
        )

        result = response.output_parsed

        if result is None:
            raise ValueError(
                "OpenAI returned no structured extraction."
            )

        return result.model_copy(update={"provider": "llm"})

    except Exception as exc:
        raise ValueError(
            f"OpenAI structured extraction failed: {exc}"
        ) from exc

    finally:
        await client.close()


def _extract_with_rules(text: str) -> ExtractionPayload:

    commitments: list[ExtractedCommitment] = []

    page_chunks = re.split(r"\n?--- PAGE (\d+) ---\n?", text)

    pages: list[tuple[int, str]] = []

    if len(page_chunks) > 1:
        for index in range(1, len(page_chunks), 2):
            pages.append(
                (int(page_chunks[index]), page_chunks[index + 1])
            )
    else:
        pages = [(1, text)]

    date_pattern = (
        r"(?:due|deadline|on|by|date)\D{0,18}"
        r"(\d{1,2}[/-]\d{1,2}[/-]\d{2,4}"
        r"|\d{4}-\d{2}-\d{2}"
        r"|\d{1,2}\s+[A-Za-z]+\s+\d{4})"
    )

    for page, body in pages:

        lines = [
            line.strip()
            for line in body.splitlines()
            if line.strip()
        ]

        for line in lines:

            if re.search(
                r"assignment|examination|exam|project|presentation|quiz|report",
                line,
                re.I,
            ):

                category = (
                    "examination"
                    if re.search(r"exam|examination", line, re.I)
                    else "assignment"
                )

                date_match = re.search(date_pattern, line, re.I)

                value = date_match.group(1) if date_match else None

                iso = None

                if value and re.fullmatch(r"\d{4}-\d{2}-\d{2}", value):
                    iso = value

                commitments.append(
                    ExtractedCommitment(
                        title=line[:160],
                        category=category,
                        due_date=iso,
                        date_expression=value,
                        page_number=page,
                        supporting_text=line,
                    )
                )

    return ExtractionPayload(
        commitments=commitments[:50],
        provider="mock",
        notes=[
            "MOCK extraction is active because OPENAI_API_KEY is not configured."
        ],
    )


def extract_pdf(path: str) -> tuple[str, int, str | None]:

    import fitz

    try:
        pdf = fitz.open(path)

    except Exception as exc:
        raise ValueError(f"Unable to open PDF: {exc}") from exc

    pages: list[str] = []

    for index, page in enumerate(pdf):
        pages.append(
            f"--- PAGE {index + 1} ---\n{page.get_text()}"
        )

    text = "\n".join(pages).strip()

    if not text:
        return "", len(pdf), "This PDF has no selectable text; OCR is required."

    return text, len(pdf), None


async def ingest_document(
    user_id: str,
    filename: str,
    content_type: str | None,
    data: bytes,
) -> Document:

    if len(data) > MAX_FILE_SIZE:
        raise HTTPException(
            status_code=413,
            detail="PDF exceeds the 15 MB limit",
        )

    if (
        content_type not in {"application/pdf", "application/octet-stream"}
        and not filename.lower().endswith(".pdf")
    ):
        raise HTTPException(
            status_code=415,
            detail="Only PDF documents are supported",
        )

    digest = hash_bytes(data)

    duplicate = await db.documents.find_one(
        {"user_id": user_id, "file_hash": digest},
        {"_id": 0},
    )

    if duplicate:
        duplicate["processing_status"] = "duplicate"
        duplicate["duplicate_of"] = duplicate["id"]
        return Document(**duplicate)

    storage_ref = save_document(data, filename)

    document = Document(
        user_id=user_id,
        filename=Path(filename).name,
        file_hash=digest,
        file_type="application/pdf",
        storage_ref=storage_ref,
    )

    try:
        text, page_count, extraction_error = extract_pdf(storage_ref)

        document.page_count = page_count
        document.extracted_text = text
        document.text_preview = text[:600]

        if extraction_error:
            document.processing_status = "error"
            document.extraction_status = "needs_ocr"
            document.error_message = extraction_error

        else:
            document.processing_status = "ready"
            document.extraction_status = "not_started"

        await db.documents.insert_one(document.model_dump())

        await add_history(
            user_id,
            "document_uploaded",
            None,
            None,
            None,
            document.id,
            None,
            f"Uploaded {document.filename}",
        )

        return document

    except Exception:
        delete_document(storage_ref)
        raise


async def _document_or_404(
    user_id: str,
    document_id: str,
) -> Document:

    doc = await db.documents.find_one(
        {"id": document_id, "user_id": user_id},
        {"_id": 0},
    )

    if not doc:
        raise HTTPException(
            status_code=404,
            detail="Document not found",
        )

    return Document(**doc)


async def extract_document(
    user_id: str,
    document_id: str,
) -> dict[str, Any]:

    document = await _document_or_404(user_id, document_id)

    if document.extraction_status == "needs_ocr":
        raise HTTPException(
            status_code=422,
            detail="This scanned PDF needs OCR; selectable-text extraction is unavailable",
        )

    payload = await _extract_with_llm(
        document.extracted_text or "",
        document.filename,
    )

    created: list[Commitment] = []
    conflicts: list[Conflict] = []

    for item in payload.commitments:

        commitment, new_conflicts = await reconcile_extracted(
            user_id,
            document,
            item,
        )

        created.append(commitment)
        conflicts.extend(new_conflicts)

    await db.documents.update_one(
        {"id": document_id, "user_id": user_id},
        {"$set": {"extraction_status": "completed"}},
    )

    await add_history(
        user_id,
        "commitments_extracted",
        None,
        None,
        None,
        document_id,
        None,
        f"Extracted {len(created)} commitments from "
        f"{document.filename} ({payload.provider.upper()} provider)",
    )

    return {
        "document": document,
        "commitments": created,
        "conflicts": conflicts,
        "provider": payload.provider,
        "notes": payload.notes,
    }


async def reconcile_extracted(
    user_id: str,
    document: Document,
    item: ExtractedCommitment,
) -> tuple[Commitment, list[Conflict]]:

    docs = await db.commitments.find(
        {"user_id": user_id},
        {"_id": 0},
    ).to_list(1000)

    candidates = [
        Commitment(**doc)
        for doc in docs
    ]

    best = max(
        candidates,
        key=lambda current: matching_score(item, current),
        default=None,
    )

    score = matching_score(item, best) if best else 0.0

    if best is None or score < 0.7:

        commitment = Commitment(
            user_id=user_id,
            title=item.title,
            category=item.category,
            subject=item.subject,
            course_code=item.course_code,
            description=item.description,
            due_date=item.due_date,
            date_expression=item.date_expression,
            submission_requirements=item.submission_requirements,
            source_document_id=document.id,
            match_confidence=None,
        )

        await db.commitments.insert_one(commitment.model_dump())

        await _add_evidence(
            commitment.id,
            document,
            item,
            "all",
        )

        return commitment, []

    await _add_evidence(
        best.id,
        document,
        item,
        "all",
    )

    conflicts: list[Conflict] = []

    if (
        item.due_date
        and best.due_date
        and item.due_date != best.due_date
    ):
        conflicts.append(
            await create_conflict(
                user_id,
                best,
                document,
                item,
                "due_date",
                best.due_date,
                item.due_date,
            )
        )

    if (
        item.submission_requirements
        and best.submission_requirements
        and _normalize(item.submission_requirements)
        != _normalize(best.submission_requirements)
    ):
        conflicts.append(
            await create_conflict(
                user_id,
                best,
                document,
                item,
                "submission_requirements",
                best.submission_requirements,
                item.submission_requirements,
            )
        )

    if conflicts:

        await db.commitments.update_one(
            {"id": best.id, "user_id": user_id},
            {
                "$set": {
                    "confirmation_status": "needs_confirmation",
                    "updated_at": datetime.utcnow(),
                }
            },
        )

        best.confirmation_status = "needs_confirmation"

    return best, conflicts


async def _add_evidence(
    commitment_id: str,
    document: Document,
    item: ExtractedCommitment,
    field: str,
) -> Evidence:

    evidence = Evidence(
        commitment_id=commitment_id,
        document_id=document.id,
        page_number=item.page_number,
        supporting_text=item.supporting_text,
        extracted_field=field,
    )

    await db.evidence.insert_one(evidence.model_dump())

    return evidence


async def create_conflict(
    user_id: str,
    commitment: Commitment,
    document: Document,
    item: ExtractedCommitment,
    field: str,
    first: Any,
    second: Any,
) -> Conflict:

    source_docs = await db.documents.find(
        {
            "id": {
                "$in": [
                    commitment.source_document_id,
                    document.id,
                ]
            },
            "user_id": user_id,
        },
        {"_id": 0},
    ).to_list(10)

    names = {
        doc["id"]: doc["filename"]
        for doc in source_docs
    }

    existing_evidence = await db.evidence.find_one(
        {
            "commitment_id": commitment.id,
            "document_id": commitment.source_document_id,
            "extracted_field": field,
        },
        {"_id": 0},
    )

    current_value = ConflictValue(
        value=first,
        document_id=commitment.source_document_id,
        document_name=names.get(
            commitment.source_document_id,
            "Original source",
        ),
        page_number=(existing_evidence or {}).get("page_number", 1),
        supporting_text=(existing_evidence or {}).get(
            "supporting_text",
            "Original extracted value",
        ),
        evidence_id=(existing_evidence or {}).get("id"),
    )

    new_value = ConflictValue(
        value=second,
        document_id=document.id,
        document_name=document.filename,
        page_number=item.page_number,
        supporting_text=item.supporting_text,
    )

    conflict = Conflict(
        user_id=user_id,
        commitment_id=commitment.id,
        commitment_title=commitment.title,
        field_name=field,
        values=[current_value, new_value],
        explanation=(
            f"Related records share enough context to be the same "
            f"commitment, but {field.replace('_', ' ')} differs. "
            "No value was selected automatically."
        ),
    )

    await db.conflicts.insert_one(conflict.model_dump())

    await add_history(
        user_id,
        "conflict_detected",
        commitment.id,
        first,
        second,
        document.id,
        conflict.id,
        conflict.explanation,
    )

    return conflict


async def add_history(
    user_id: str,
    event_type: str,
    commitment_id: str | None,
    old_value: Any,
    new_value: Any,
    source_document_id: str | None,
    related_conflict_id: str | None,
    description: str,
) -> ChangeHistory:

    entry = ChangeHistory(
        user_id=user_id,
        event_type=event_type,
        commitment_id=commitment_id,
        old_value=old_value,
        new_value=new_value,
        source_document_id=source_document_id,
        related_conflict_id=related_conflict_id,
        description=description,
    )

    await db.history.insert_one(entry.model_dump())

    return entry


async def resolve_conflict(
    user_id: str,
    conflict_id: str,
    request: ResolutionRequest,
) -> Conflict:

    raw = await db.conflicts.find_one(
        {"id": conflict_id, "user_id": user_id},
        {"_id": 0},
    )

    if not raw:
        raise HTTPException(
            status_code=404,
            detail="Conflict not found",
        )

    conflict = Conflict(**raw)

    if request.decision in {"first", "second"}:

        selected = conflict.values[
            0 if request.decision == "first" else 1
        ].value

        status = "resolved"

    elif request.decision == "manual":

        if request.selected_value in (None, ""):
            raise HTTPException(
                status_code=422,
                detail="A manual value is required",
            )

        selected = request.selected_value
        status = "resolved"

    else:
        selected = None
        status = request.decision

    now = datetime.utcnow()

    await db.conflicts.update_one(
        {"id": conflict_id, "user_id": user_id},
        {
            "$set": {
                "status": status,
                "selected_value": selected,
                "resolution_reason": request.reason,
                "resolved_at": now,
            }
        },
    )

    if status == "resolved":

        commitment = await db.commitments.find_one(
            {
                "id": conflict.commitment_id,
                "user_id": user_id,
            },
            {"_id": 0},
        )

        if commitment:

            old = commitment.get(conflict.field_name)

            await db.commitments.update_one(
                {
                    "id": conflict.commitment_id,
                    "user_id": user_id,
                },
                {
                    "$set": {
                        conflict.field_name: selected,
                        "confirmation_status": "confirmed",
                        "updated_at": now,
                    }
                },
            )

            await add_history(
                user_id,
                "conflict_resolved",
                conflict.commitment_id,
                old,
                selected,
                None,
                conflict.id,
                request.reason or f"Selected {request.decision} value",
            )

    elif status == "separate":

        await add_history(
            user_id,
            "records_marked_separate",
            conflict.commitment_id,
            None,
            None,
            None,
            conflict.id,
            request.reason or "Records kept as separate commitments",
        )

    return Conflict(
        **{
            **raw,
            "status": status,
            "selected_value": selected,
            "resolution_reason": request.reason,
            "resolved_at": now,
        }
    )


async def dashboard(user_id: str) -> dict[str, Any]:

    today = today_iso()

    return DashboardSummary(
        total_documents=await db.documents.count_documents(
            {"user_id": user_id}
        ),
        total_commitments=await db.commitments.count_documents(
            {"user_id": user_id}
        ),
        upcoming_deadlines=await db.commitments.count_documents(
            {
                "user_id": user_id,
                "due_date": {"$gte": today},
            }
        ),
        unresolved_conflicts=await db.conflicts.count_documents(
            {
                "user_id": user_id,
                "status": "unresolved",
            }
        ),
        awaiting_confirmation=await db.commitments.count_documents(
            {
                "user_id": user_id,
                "confirmation_status": "needs_confirmation",
            }
        ),
        recently_updated=await db.commitments.count_documents(
            {
                "user_id": user_id,
                "updated_at": {
                    "$gte": datetime.utcnow().replace(
                        hour=0,
                        minute=0,
                        second=0,
                        microsecond=0,
                    )
                },
            }
        ),
        provider_mode=provider_mode(),
        today=today,
    ).model_dump()


async def list_collection(
    user_id: str,
    collection: str,
    model: Any,
    limit: int = 100,
) -> list[Any]:

    docs = await db[collection].find(
        {"user_id": user_id},
        {"_id": 0},
    ).sort("updated_at", -1).to_list(limit)

    return [
        model(**doc)
        for doc in docs
    ]


def settings() -> SettingsResponse:

    configured = provider_mode() == "llm"

    return SettingsResponse(
        provider="OpenAI API" if configured else "MOCK — configure OPENAI_API_KEY",
        model=LLM_MODEL,
        configured=configured,
        storage="Local pod storage (modular adapter)",
        mcp_endpoint="/mcp",
        version="0.1.0",
    )
