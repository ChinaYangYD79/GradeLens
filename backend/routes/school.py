"""
School exam CRUD routes for GradeLens.
Endpoints: list, create, get detail, delete.
"""

import io
import json
from contextlib import asynccontextmanager

import aiosqlite
import pandas as pd
from fastapi import APIRouter, File, Form, HTTPException, UploadFile

from database import DB_PATH
from services.excel_import import parse_school_excel, parse_teacher_excel
from services.validation import validate_school_records

router = APIRouter(prefix="/api/school", tags=["school"])


# ── Database helper ─────────────────────────────────────────────────


@asynccontextmanager
async def get_connection():
    async with aiosqlite.connect(str(DB_PATH)) as conn:
        conn.row_factory = aiosqlite.Row
        await conn.execute("PRAGMA journal_mode=WAL")
        await conn.execute("PRAGMA foreign_keys=ON")
        yield conn


# ── Endpoints ───────────────────────────────────────────────────────


@router.get("/exams")
async def list_exams():
    """List all school exams ordered by import_time DESC."""
    async with get_connection() as db:
        cursor = await db.execute(
            "SELECT * FROM school_exams ORDER BY import_time DESC"
        )
        rows = await cursor.fetchall()

    return [
        {
            "id": row["id"],
            "exam_name": row["exam_name"],
            "academic_year": row["academic_year"],
            "semester": row["semester"],
            "grade": row["grade"],
            "exam_type": row["exam_type"],
            "student_count": row["student_count"],
            "class_count": row["class_count"],
            "has_score_lines": bool(row["has_score_lines"]),
            "has_progress": bool(row["has_progress"]),
            "import_time": row["import_time"],
        }
        for row in rows
    ]


@router.post("/exams")
async def create_exam(
    academic_year: str = Form(...),
    semester: str = Form(...),
    grade: str = Form(...),
    exam_type: str = Form(...),
    score_file: UploadFile = File(...),
    teacher_file: UploadFile = File(...),
    baseline_exam_id: int = Form(0),
    enable_progress: bool = Form(False),
    enable_lines: bool = Form(True),
    score_mode: str = Form("assigned"),
    score_lines: str = Form("[]"),
):
    """Create a new school exam with student records from uploaded Excel files."""

    # 1. Parse score Excel
    try:
        score_bytes = await score_file.read()
        score_df = pd.read_excel(io.BytesIO(score_bytes))
        student_records = parse_school_excel(score_df)
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"成绩文件解析失败: {str(e)}")

    if not student_records:
        raise HTTPException(status_code=400, detail="成绩文件中未找到学生记录")

    # 2. Validate — reject if abnormal scores exist
    issues = validate_school_records(student_records)
    abnormal_issues = [i for i in issues if i["type"] == "abnormal"]
    if abnormal_issues:
        detail = "数据异常:\n" + "\n".join(i["message"] for i in abnormal_issues)
        raise HTTPException(status_code=400, detail=detail)

    # 3. Generate exam_name
    exam_name = f"{academic_year}学年{semester}{grade}{exam_type}"

    # 4. Compute counts
    student_count = len(student_records)
    class_count = len(set(r["class_no"] for r in student_records))

    baseline = baseline_exam_id if baseline_exam_id != 0 else None

    async with get_connection() as db:
        # 4a. Insert exam
        cursor = await db.execute(
            """INSERT INTO school_exams
               (exam_name, academic_year, semester, grade, exam_type,
                baseline_exam_id, score_mode, student_count, class_count,
                has_score_lines, has_progress)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            (
                exam_name, academic_year, semester, grade, exam_type,
                baseline, score_mode, student_count, class_count,
                int(enable_lines), int(enable_progress),
            ),
        )
        exam_id = cursor.lastrowid

        # 4b. Insert student records
        for rec in student_records:
            await db.execute(
                """INSERT INTO school_students
                   (exam_id, class_no, name, category, first_choice, language, combo,
                    score_yuwen, score_math, score_english, score_japanese,
                    score_physics, score_history,
                    score_chem_raw, score_chem_assigned,
                    score_bio_raw, score_bio_assigned,
                    score_pol_raw, score_pol_assigned,
                    score_geo_raw, score_geo_assigned)
                   VALUES (?, ?, ?, ?, ?, ?, ?,
                           ?, ?, ?, ?,
                           ?, ?,
                           ?, ?,
                           ?, ?,
                           ?, ?,
                           ?, ?)""",
                (
                    exam_id,
                    rec["class_no"], rec["name"], rec["category"],
                    rec.get("first_choice"), rec.get("language"), rec.get("combo"),
                    rec.get("score_yuwen"), rec.get("score_math"),
                    rec.get("score_english"), rec.get("score_japanese"),
                    rec.get("score_physics"), rec.get("score_history"),
                    rec.get("score_chem_raw"), rec.get("score_chem_assigned"),
                    rec.get("score_bio_raw"), rec.get("score_bio_assigned"),
                    rec.get("score_pol_raw"), rec.get("score_pol_assigned"),
                    rec.get("score_geo_raw"), rec.get("score_geo_assigned"),
                ),
            )

        # 5. Parse teacher Excel and insert teacher assignments
        try:
            teacher_bytes = await teacher_file.read()
            teacher_df = pd.read_excel(io.BytesIO(teacher_bytes))
            teacher_records = parse_teacher_excel(teacher_df)
        except Exception as e:
            raise HTTPException(status_code=400, detail=f"教师文件解析失败: {str(e)}")

        for rec in teacher_records:
            await db.execute(
                """INSERT INTO teacher_assignments
                   (exam_type, exam_id, class_no, class_type, head_teacher,
                    teacher_yuwen, teacher_math, teacher_english, teacher_japanese,
                    teacher_physics, teacher_history,
                    teacher_politics, teacher_geography,
                    teacher_chemistry, teacher_biology)
                   VALUES (?, ?, ?, ?, ?,
                           ?, ?, ?, ?,
                           ?, ?,
                           ?, ?,
                           ?, ?)""",
                (
                    "school", exam_id,
                    rec["class_no"], rec.get("class_type"), rec.get("head_teacher"),
                    rec.get("teacher_yuwen"), rec.get("teacher_math"),
                    rec.get("teacher_english"), rec.get("teacher_japanese"),
                    rec.get("teacher_physics"), rec.get("teacher_history"),
                    rec.get("teacher_politics"), rec.get("teacher_geography"),
                    rec.get("teacher_chemistry"), rec.get("teacher_biology"),
                ),
            )

        # 6. Insert score lines if enabled
        if enable_lines:
            try:
                lines_data = json.loads(score_lines)
            except json.JSONDecodeError:
                lines_data = []

            for line in lines_data:
                await db.execute(
                    """INSERT INTO score_lines
                       (exam_type, exam_id, category,
                        te_kong_xian, benke_culture, benke_art,
                        zhuanke_culture, zhuanke_art)
                       VALUES (?, ?, ?, ?, ?, ?, ?, ?)""",
                    (
                        "school", exam_id,
                        line.get("category", ""),
                        line.get("te_kong_xian"),
                        line.get("benke_culture"),
                        line.get("benke_art"),
                        line.get("zhuanke_culture"),
                        line.get("zhuanke_art"),
                    ),
                )

        await db.commit()

    return {
        "exam_id": exam_id,
        "exam_name": exam_name,
        "student_count": student_count,
    }


@router.get("/exams/{exam_id}")
async def get_exam(exam_id: int):
    """Get a single exam's detail."""
    async with get_connection() as db:
        cursor = await db.execute(
            "SELECT * FROM school_exams WHERE id = ?", (exam_id,)
        )
        row = await cursor.fetchone()

    if row is None:
        raise HTTPException(status_code=404, detail="考试记录不存在")

    return {
        "id": row["id"],
        "exam_name": row["exam_name"],
        "academic_year": row["academic_year"],
        "semester": row["semester"],
        "grade": row["grade"],
        "exam_type": row["exam_type"],
        "student_count": row["student_count"],
        "class_count": row["class_count"],
        "has_score_lines": bool(row["has_score_lines"]),
        "has_progress": bool(row["has_progress"]),
        "import_time": row["import_time"],
    }


@router.delete("/exams/{exam_id}")
async def delete_exam(exam_id: int):
    """Delete an exam. CASCADE removes students; manually clean score_lines and teacher_assignments."""
    async with get_connection() as db:
        # Check exam exists
        cursor = await db.execute(
            "SELECT id FROM school_exams WHERE id = ?", (exam_id,)
        )
        if await cursor.fetchone() is None:
            raise HTTPException(status_code=404, detail="考试记录不存在")

        # Manually delete related rows without CASCADE
        await db.execute(
            "DELETE FROM score_lines WHERE exam_type = 'school' AND exam_id = ?",
            (exam_id,),
        )
        await db.execute(
            "DELETE FROM teacher_assignments WHERE exam_type = 'school' AND exam_id = ?",
            (exam_id,),
        )

        # Delete exam (CASCADE deletes school_students)
        await db.execute("DELETE FROM school_exams WHERE id = ?", (exam_id,))
        await db.commit()

    return {"deleted": True}
