# CommitmentOS MVP Specification

## Product
CommitmentOS is an evidence-backed academic commitment intelligence workspace. Signed-in students upload PDF sources, extract structured commitments, inspect provenance, review contradictory values, make an explicit conflict decision, and inspect immutable history.

## Data model
- `documents`: user-scoped PDF metadata, SHA-256 hash, local storage reference, processing/extraction status, page count, extracted text preview.
- `commitments`: user-scoped title, category, subject/course context, deadline or ambiguous date expression, status, confirmation status, and source document.
- `evidence`: commitment/document/page/supporting text/field provenance records.
- `conflicts`: user-scoped related commitment field mismatches with both values, source documents, pages, excerpts, status, and resolution.
- `history`: immutable user-scoped document, extraction, conflict, and resolution events.

## Key flows
1. Clerk-managed email/password or Google sign-in protects the workspace.
2. Documents page accepts PDF only (15 MB max), hashes and deduplicates per user, stores locally through `lib/storage.py`, extracts selectable text with PyMuPDF and preserves `--- PAGE N ---` markers.
3. Extraction uses Emergent managed `gpt-5.4` with Pydantic validation when `EMERGENT_LLM_KEY` is configured. Rule-based **MOCK** fallback remains explicitly labeled only when unavailable.
4. Deterministic matching compares course code, subject, assignment markers, and title overlap. Related values with mismatched deadlines or requirements create unresolved conflicts; no value is selected automatically.
5. Conflicts page exposes both evidence excerpts and explicit first/second/manual/unresolved/separate decisions. Resolutions update the commitment and append history without deleting original conflict data.
6. REST routes live under `/api/commitmentos/*`; MCP is a genuine Streamable HTTP server at `/mcp`, using the same service layer.

## Auth and privacy
Emergent-managed Clerk is provisioned for email/password and Google. All application records use Clerk `user_id` scope. No app roles are required for the individual-student MVP.

## Incomplete / roadmap
- OCR for scanned PDFs is reported as `needs_ocr` but not implemented.
- Local pod storage is intentionally behind a replaceable adapter; cloud storage is deferred.
- MCP upload accepts an existing secure document id in this MVP; direct binary transfer is deferred.