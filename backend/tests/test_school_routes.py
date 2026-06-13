"""
Tests for school exam CRUD routes.
"""

import asyncio
import io
import os
import sys

import pytest
from fastapi.testclient import TestClient
from openpyxl import Workbook

# Ensure both backend/ (for routes.*) and project root (for backend.*) are importable
sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", ".."))

from database import init_db  # noqa: E402
from main import app  # noqa: E402

# TestClient at module level does not trigger lifespan;
# initialise the database manually so tables exist.
asyncio.run(init_db())

client = TestClient(app)


# ── Helpers ─────────────────────────────────────────────────────────


def _csv_to_xlsx_bytes(csv_text: str) -> bytes:
    """Convert CSV-like text to an in-memory .xlsx file using openpyxl."""
    wb = Workbook()
    ws = wb.active
    for line in csv_text.strip().split("\n"):
        # Split by comma; keep empty cells as empty strings
        cells = line.split(",")
        ws.append(cells)
    output = io.BytesIO()
    wb.save(output)
    output.seek(0)
    return output.read()


SAMPLE_SCHOOL_CSV = (
    "班级,姓名,考生类别,首选科目,语种,选科组合,语文,数学,英语,日语,物理,历史,"
    "化学原始分,化学赋分,生物原始分,生物赋分,政治原始分,政治赋分,地理原始分,地理赋分\n"
    "1,张三,普通物理,物理,英语,物化生,118,125,132,,88,,78,85,82,88,,,,\n"
    "1,李四,普通物理,物理,日语,物化地,105,92,,110,78,,68,72,,,,,75,80\n"
)

SAMPLE_TEACHER_CSV = (
    "班级,班级类型,班主任,语文,数学,英语,日语,物理,历史,政治,地理,化学,生物\n"
    "1,文化班,张老师,李老师,王老师,赵老师,,,,,,\n"
)


# ── Tests ───────────────────────────────────────────────────────────


def test_list_exams_empty():
    """GET /api/school/exams returns an empty list (or a list)."""
    response = client.get("/api/school/exams")
    assert response.status_code == 200
    assert isinstance(response.json(), list)


def test_create_and_delete_exam():
    """Full lifecycle: create, list, get detail, delete."""
    school_xlsx = _csv_to_xlsx_bytes(SAMPLE_SCHOOL_CSV)
    teacher_xlsx = _csv_to_xlsx_bytes(SAMPLE_TEACHER_CSV)

    # ── Create ──────────────────────────────────────────────────
    response = client.post(
        "/api/school/exams",
        data={
            "academic_year": "2025-2026",
            "semester": "第二学期",
            "grade": "高二",
            "exam_type": "月考",
        },
        files={
            "score_file": (
                "scores.xlsx",
                io.BytesIO(school_xlsx),
                "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            ),
            "teacher_file": (
                "teachers.xlsx",
                io.BytesIO(teacher_xlsx),
                "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            ),
        },
    )
    assert response.status_code == 200, response.text
    data = response.json()
    assert data["exam_name"] == "2025-2026学年第二学期高二月考"
    assert data["student_count"] == 2

    exam_id = data["exam_id"]

    # ── List should include it ──────────────────────────────────
    list_resp = client.get("/api/school/exams")
    assert list_resp.status_code == 200
    exam_ids = [e["id"] for e in list_resp.json()]
    assert exam_id in exam_ids

    # ── Get detail ──────────────────────────────────────────────
    detail_resp = client.get(f"/api/school/exams/{exam_id}")
    assert detail_resp.status_code == 200
    detail = detail_resp.json()
    assert detail["id"] == exam_id
    assert detail["exam_name"] == "2025-2026学年第二学期高二月考"
    assert detail["student_count"] == 2
    assert detail["class_count"] == 1

    # ── Delete ──────────────────────────────────────────────────
    del_resp = client.delete(f"/api/school/exams/{exam_id}")
    assert del_resp.status_code == 200
    assert del_resp.json()["deleted"] is True

    # ── Verify gone ─────────────────────────────────────────────
    gone_resp = client.get(f"/api/school/exams/{exam_id}")
    assert gone_resp.status_code == 404


def test_create_exam_abnormal_score_rejected():
    """POST with an out-of-range score must return 400."""
    # Score of 200 in 语文 exceeds the 150 limit
    bad_csv = (
        "班级,姓名,考生类别,首选科目,语种,选科组合,语文,数学,英语,日语,物理,历史,"
        "化学原始分,化学赋分,生物原始分,生物赋分,政治原始分,政治赋分,地理原始分,地理赋分\n"
        "1,王五,普通物理,物理,英语,物化生,200,125,132,,88,,78,85,82,88,,,,\n"
    )
    bad_xlsx = _csv_to_xlsx_bytes(bad_csv)
    teacher_xlsx = _csv_to_xlsx_bytes(SAMPLE_TEACHER_CSV)

    response = client.post(
        "/api/school/exams",
        data={
            "academic_year": "2025-2026",
            "semester": "第二学期",
            "grade": "高二",
            "exam_type": "月考",
        },
        files={
            "score_file": (
                "bad.xlsx",
                io.BytesIO(bad_xlsx),
                "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            ),
            "teacher_file": (
                "teachers.xlsx",
                io.BytesIO(teacher_xlsx),
                "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            ),
        },
    )
    assert response.status_code == 400
    assert "异常" in response.json()["detail"]


def test_get_exam_not_found():
    """GET a non-existent exam returns 404."""
    response = client.get("/api/school/exams/99999")
    assert response.status_code == 404


def test_delete_exam_not_found():
    """DELETE a non-existent exam returns 404."""
    response = client.delete("/api/school/exams/99999")
    assert response.status_code == 404
