"""Local document storage behind a small replaceable interface."""

import hashlib
import os
from pathlib import Path
from uuid import uuid4


STORAGE_ROOT = Path(os.environ.get("UPLOAD_DIR", "/app/backend/storage")).resolve()
MAX_FILE_SIZE = 15 * 1024 * 1024


def ensure_storage() -> None:
    STORAGE_ROOT.mkdir(parents=True, exist_ok=True)


def hash_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def save_document(data: bytes, filename: str) -> str:
    ensure_storage()
    path = (STORAGE_ROOT / f"{uuid4().hex}.pdf").resolve()
    if STORAGE_ROOT not in path.parents:
        raise ValueError("invalid storage path")
    path.write_bytes(data)
    return str(path)


def delete_document(storage_ref: str) -> None:
    path = Path(storage_ref).resolve()
    if STORAGE_ROOT in path.parents and path.exists():
        path.unlink()