"""Optional shared MongoDB connection for CommitmentOS."""

import logging
import os
from pathlib import Path

from dotenv import load_dotenv
from motor.motor_asyncio import AsyncIOMotorClient
from pymongo import ASCENDING, DESCENDING, IndexModel

load_dotenv(Path(__file__).parent.parent / ".env")

logger = logging.getLogger(__name__)

mongo_url = os.getenv("MONGO_URL")
db_name = os.getenv("DB_NAME")

client = None
DATABASE_AVAILABLE = bool(mongo_url and db_name)


class DatabaseUnavailable(Exception):
    """Raised when a feature requires an unconfigured database."""


class UnavailableDatabase:
    def __getattr__(self, name):
        raise DatabaseUnavailable(
            "MongoDB is not configured. Set MONGO_URL and DB_NAME in backend/.env."
        )


if DATABASE_AVAILABLE:
    client = AsyncIOMotorClient(mongo_url)
    db = client[db_name]
    logger.info("MongoDB connection configured.")
else:
    db = UnavailableDatabase()
    logger.warning("MongoDB is disabled. Database features are unavailable.")


INDEXES = {
    "status_checks": [
        IndexModel([("timestamp", DESCENDING)], name="timestamp_desc")
    ],
    "documents": [
        IndexModel(
            [("user_id", ASCENDING), ("file_hash", ASCENDING)],
            name="user_hash",
        )
    ],
    "commitments": [
        IndexModel(
            [("user_id", ASCENDING), ("updated_at", DESCENDING)],
            name="user_updated",
        )
    ],
    "conflicts": [
        IndexModel(
            [("user_id", ASCENDING), ("status", ASCENDING)],
            name="user_status",
        )
    ],
    "history": [
        IndexModel(
            [("user_id", ASCENDING), ("timestamp", DESCENDING)],
            name="user_timestamp",
        )
    ],
}


async def ensure_indexes():
    if not DATABASE_AVAILABLE:
        logger.warning("Skipping MongoDB index creation.")
        return

    for collection, models in INDEXES.items():
        for model in models:
            try:
                await db[collection].create_indexes([model])
            except Exception as exc:
                logger.error(
                    "ensure_indexes(%s.%s): %s",
                    collection,
                    model.document["name"],
                    exc,
                )