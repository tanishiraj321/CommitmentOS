export interface Evidence {
  id: string;
  commitment_id: string;
  document_id: string;
  page_number: number;
  supporting_text: string;
  extracted_field: string;
}

export interface DocumentRecord {
  id: string;
  user_id: string;
  filename: string;
  file_hash: string;
  file_type: string;
  storage_ref: string;
  upload_timestamp: string;
  processing_status: "processing" | "ready" | "error" | "duplicate";
  extraction_status: "not_started" | "completed" | "error" | "needs_ocr";
  page_count: number;
  extracted_text?: string | null;
  text_preview?: string | null;
  error_message?: string | null;
  duplicate_of?: string | null;
}

export interface Commitment {
  id: string;
  user_id: string;
  title: string;
  category: string;
  subject?: string | null;
  course_code?: string | null;
  description?: string | null;
  due_date?: string | null;
  date_expression?: string | null;
  submission_requirements?: string | null;
  status: string;
  confirmation_status: string;
  source_document_id: string;
  match_confidence?: number | null;
  created_at: string;
  updated_at: string;
}

export interface ConflictValue {
  value: unknown;
  document_id: string;
  document_name: string;
  page_number: number;
  supporting_text: string;
  evidence_id?: string | null;
}

export interface Conflict {
  id: string;
  user_id: string;
  commitment_id: string;
  commitment_title: string;
  field_name: string;
  values: ConflictValue[];
  status: "unresolved" | "resolved" | "separate";
  explanation: string;
  detected_at: string;
  resolved_at?: string | null;
  selected_value?: unknown;
  resolution_reason?: string | null;
}

export interface ChangeHistory {
  id: string;
  user_id: string;
  event_type: string;
  commitment_id?: string | null;
  old_value?: unknown;
  new_value?: unknown;
  source_document_id?: string | null;
  related_conflict_id?: string | null;
  description: string;
  timestamp: string;
}

export interface DashboardSummary {
  total_documents: number;
  total_commitments: number;
  upcoming_deadlines: number;
  unresolved_conflicts: number;
  awaiting_confirmation: number;
  recently_updated: number;
  provider_mode: "llm" | "mock";
  today: string;
}

export interface SettingsResponse {
  provider: string;
  model: string;
  configured: boolean;
  storage: string;
  mcp_endpoint: string;
  version: string;
}