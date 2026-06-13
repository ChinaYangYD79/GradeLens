"""
GradeLens — FastAPI application entry point.
"""

import os
import sys
from contextlib import asynccontextmanager
from pathlib import Path

# Ensure backend/ is on sys.path so that "from routes", "from database",
# "from services", etc. resolve correctly regardless of working directory.
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from database import init_db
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

# ── Health check ─────────────────────────────────────────────────

@app.get("/api/health")
async def health_check():
    return {"status": "ok"}

# ── Static files (frontend build) ────────────────────────────────

static_dir = Path(__file__).resolve().parent / "static"
if static_dir.is_dir():
    # Mount assets (JS, CSS) at /assets
    assets_dir = static_dir / "assets"
    if assets_dir.is_dir():
        app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="static_assets")

    # Serve root-level static files explicitly
    @app.get("/favicon.svg")
    async def favicon():
        fav = static_dir / "favicon.svg"
        if fav.exists():
            return FileResponse(fav)
        from fastapi.responses import Response
        return Response(status_code=404)

    @app.get("/icons.svg")
    async def icons():
        ico = static_dir / "icons.svg"
        if ico.exists():
            return FileResponse(ico)
        from fastapi.responses import Response
        return Response(status_code=404)

    # SPA fallback — serve index.html for any path not matched by API routes
    @app.get("/{path:path}")
    async def spa_fallback(path: str):
        index_path = static_dir / "index.html"
        if index_path.exists():
            return FileResponse(index_path)
        from fastapi.responses import Response
        return Response(status_code=404)
