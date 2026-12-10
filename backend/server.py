
import asyncio
import logging
import os
import uuid

from contextlib import asynccontextmanager, suppress
from datetime import datetime
from pathlib import Path
from typing import List

from dotenv import load_dotenv
from fastapi import FastAPI, APIRouter, HTTPException
from pydantic import BaseModel, Field
from starlette.middleware.cors import CORSMiddleware

try:
    from backend.mcp_server import mcp
    from backend.routers.commitmentos import router as commitmentos_router
    from backend.clerk_auth import clerk_router
except ModuleNotFoundError:
    from mcp_server import mcp
    from routers.commitmentos import router as commitmentos_router
    from clerk_auth import clerk_router


ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / ".env")

from lib.db import (
    client,
    db,
    ensure_indexes,
    DATABASE_AVAILABLE,
    DatabaseUnavailable,
)


logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s - %(name)s - %(levelname)s - %(message)s",
)

logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    app.state.index_task = None

    if DATABASE_AVAILABLE:
        app.state.index_task = asyncio.create_task(ensure_indexes())
        logger.info("MongoDB is enabled.")
    else:
        logger.warning(
            "MongoDB is disabled. Database features will be unavailable."
        )

    yield
    if app.state.index_task:
        app.state.index_task.cancel()
        with suppress(asyncio.CancelledError):
            await app.state.index_task

    if client:
        client.close()


app = FastAPI(lifespan=lifespan)

api_router = APIRouter(prefix="/api")


class StatusCheck(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    client_name: str
    timestamp: datetime = Field(default_factory=datetime.utcnow)


class StatusCheckCreate(BaseModel):
    client_name: str


def require_database():
    if not DATABASE_AVAILABLE:
        raise HTTPException(
            status_code=503,
            detail="MongoDB is not configured. Add MONGO_URL and DB_NAME to backend/.env.",
        )


@api_router.get("/")
async def root():
    return {
        "message": "CommitmentOS API is running",
        "database_available": DATABASE_AVAILABLE,
    }


@api_router.post("/status", response_model=StatusCheck)
async def create_status_check(input: StatusCheckCreate):
    require_database()

    status_obj = StatusCheck(**input.model_dump())
    await db.status_checks.insert_one(status_obj.model_dump())

    return status_obj


@api_router.get("/status", response_model=List[StatusCheck])
async def get_status_checks():
    require_database()

    status_checks = await db.status_checks.find().to_list(1000)

    return [
        StatusCheck(**status_check)
        for status_check in status_checks
    ]


app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get(
        "CORS_ORIGINS",
        "http://localhost:3000",
    ).split(","),
    allow_methods=["*"],
    allow_headers=["*"],
)

api_router.include_router(commitmentos_router)

app.include_router(clerk_router)

app.mount(
    "/mcp",
   mcp.streamable_http_app(),
)

app.include_router(api_router)
