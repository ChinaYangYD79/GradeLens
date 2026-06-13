"""
Template file download routes for GradeLens.
"""

import os

from fastapi import APIRouter
from fastapi.responses import FileResponse

router = APIRouter(prefix="/api/templates", tags=["templates"])

TEMPLATES_DIR = os.path.join(os.path.dirname(__file__), "..", "templates")

TEMPLATE_FILES = {
    "school-scores": "校际学生成绩分析模板.xlsx",
    "school-lines": "校际考试分数线模板.xlsx",
    "gaokao-scores": "高考学生成绩分析模板.xlsx",
    "gaokao-lines": "高考分数线模板.xlsx",
    "teacher": "教师任课情况模板.xlsx",
}


@router.get("/{template_type}")
def download_template(template_type: str):
    filename = TEMPLATE_FILES.get(template_type)
    if not filename:
        return {"error": "Unknown template type"}
    filepath = os.path.join(TEMPLATES_DIR, filename)
    if not os.path.exists(filepath):
        return {"error": "Template file not found"}
    return FileResponse(
        filepath,
        filename=filename,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    )
