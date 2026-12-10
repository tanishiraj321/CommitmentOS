from datetime import datetime
from typing import Any, Literal
from pydantic import BaseModel, Field
import uuid


def new_id() -> str:
    return str(uuid.uuid4())


Category = Literal["assignment", "examination", "project", "presentation", "quiz", "report", "other"]
Status = Literal["pending", "in_progress", "completed", "cancelled"]
ConfirmationStatus = Literal["confirmed", "needs_confirmation", "missing_information"]


class Evidence(BaseModel):
    id: str = Field(default_factory=new_id)
    commitment_id: str
    document_id: str
    page_number: int
    supporting_text: str
    extracted_field: str


class ExtractedCommitment(BaseModel):
    title: str
    category: Category = "other"
    subject: str | None = None
    course_code: str | None = None
    description: str | None = None
    due_date: str | None = None
    date_expression: str | None = None
    submission_requirements: str | None = None
    page_number: int = 1
    supporting_text: str


class ExtractionPayload(BaseModel):
    commitments: list[ExtractedCommitment] = Field(default_factory=list)
    provider: Literal["llm", "mock"] = "llm"
    notes: list[str] = Field(default_factory=list)


class Commitment(BaseModel):
    id: str = Field(default_factory=new_id)
    user_id: str
    title: str
    category: Category = "other"
    subject: str | None = None
    course_code: str | None = None
    description: str | None = None
    due_date: str | None = None
    date_expression: str | None = None
    submission_requirements: str | None = None
    status: Status = "pending"
    confirmation_status: ConfirmationStatus = "needs_confirmation"
    source_document_id: str
    match_confidence: float | None = None
    created_at: datetime = Field(default_factory=datetime.utcnow)
    updated_at: datetime = Field(default_factory=datetime.utcnow)


class ConflictValue(BaseModel):
    value: Any
    document_id: str
    document_name: str
    page_number: int
    supporting_text: str
    evidence_id: str | None = None


class Conflict(BaseModel):
    id: str = Field(default_factory=new_id)
    user_id: str
    commitment_id: str
    commitment_title: str
    field_name: str
    values: list[ConflictValue]
    status: Literal["unresolved", "resolved", "separate"] = "unresolved"
    explanation: str
    detected_at: datetime = Field(default_factory=datetime.utcnow)
    resolved_at: datetime | None = None
    selected_value: Any | None = None
    resolution_reason: str | None = None


class ResolutionRequest(BaseModel):
    decision: Literal["first", "second", "manual", "unresolved", "separate"]
    selected_value: Any | None = None
    reason: str | None = None


class ChangeHistory(BaseModel):
    id: str = Field(default_factory=new_id)
    user_id: str
    event_type: str
    commitment_id: str | None = None
    old_value: Any | None = None
    new_value: Any | None = None
    source_document_id: str | None = None
    related_conflict_id: str | None = None
    description: str
    timestamp: datetime = Field(default_factory=datetime.utcnow)


class Document(BaseModel):
    id: str = Field(default_factory=new_id)
    user_id: str
    filename: str
    file_hash: str
    file_type: str
    storage_ref: str
    upload_timestamp: datetime = Field(default_factory=datetime.utcnow)
    processing_status: Literal["processing", "ready", "error", "duplicate"] = "processing"
    extraction_status: Literal["not_started", "completed", "error", "needs_ocr"] = "not_started"
    page_count: int = 0
    extracted_text: str | None = None
    text_preview: str | None = None
    error_message: str | None = None
    duplicate_of: str | None = None


class DashboardSummary(BaseModel):
    total_documents: int
    total_commitments: int
    upcoming_deadlines: int
    unresolved_conflicts: int
    awaiting_confirmation: int
    recently_updated: int
    provider_mode: Literal["llm", "mock"]
    today: str


class SettingsResponse(BaseModel):
    provider: str
    model: str
    configured: bool
    storage: str
    mcp_endpoint: str
    version: str