"""
GradeLens — FastAPI application entry point.
"""

import os
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from backend.database import init_db
from routes import gaokao, school, templates


# ── Lifespan (replaces deprecated on_event) ──────────────────────


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Startup
    await init_db()
    yield
    # Shutdown (nothing to clean up yet)


# ── App ──────────────────────────────────────────────────────────

app = FastAPI(
    title="GradeLens API",
    description="校际/高考成绩分析系统后端",
    version="0.1.0",
    lifespan=lifespan,
)

# ── CORS ─────────────────────────────────────────────────────────

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ── Routers ──────────────────────────────────────────────────────

app.include_router(school.router)
app.include_router(gaokao.router)
app.include_router(templates.router)

# ── Static files (frontend build) ────────────────────────────────

static_dir = Path(__file__).resolve().parent / "static"
if static_dir.is_dir():
    app.mount("/", StaticFiles(directory=str(static_dir), html=True), name="static")


# ── Health check ─────────────────────────────────────────────────


@app.get("/api/health")
async def health_check():
    return {"status": "ok"}
