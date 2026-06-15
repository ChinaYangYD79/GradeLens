"""
School exam CRUD and analysis routes for GradeLens.
Endpoints: list, create, get detail, delete, avg-scores, overview,
score-segments, progress, deviation, teacher-stats, export.
"""

import io
import json
from collections import defaultdict
from contextlib import asynccontextmanager
from urllib.parse import quote

import aiosqlite
import pandas as pd
from fastapi import APIRouter, File, Form, HTTPException, Query, UploadFile
from fastapi.responses import Response

from database import DB_PATH
from services.excel_import import parse_school_excel, parse_teacher_excel
from services.excel_export import export_school_report
from services.statistics import (
    calc_pass_stats,
    calc_std_dev,
    calc_subject_avg,
    calc_total_score,
    calc_z_scores,
    detect_deviation,
)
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


@router.post("/exams/preview")
async def preview_exam(
    score_file: UploadFile = File(...),
    teacher_file: UploadFile = File(...),
):
    """Parse uploaded files and return a preview without saving."""

    # 1. Parse score Excel
    try:
        score_bytes = await score_file.read()
        score_df = pd.read_excel(io.BytesIO(score_bytes))
        student_records = parse_school_excel(score_df)
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"成绩文件解析失败: {str(e)}")

    if not student_records:
        raise HTTPException(status_code=400, detail="成绩文件中未找到学生记录")

    # 2. Validate
    issues = validate_school_records(student_records)
    warnings = [i for i in issues if i["type"] == "warning"]
    abnormals = [i for i in issues if i["type"] == "abnormal"]

    # 3. Compute counts
    student_count = len(student_records)
    class_count = len(set(r["class_no"] for r in student_records))

    # 4. Build sample rows (first 12 students with readable fields)
    def record_to_row(r: dict, idx: int) -> dict:
        return {
            "key": idx,
            "name": r["name"],
            "class_no": r["class_no"],
            "category": r["category"],
            "language": r.get("language", ""),
            "combo": r.get("combo", ""),
            "yuwen": r.get("score_yuwen"),
            "shuxue": r.get("score_math"),
            "yingyu": r.get("score_english"),
            "riyu": r.get("score_japanese"),
            "wuli": r.get("score_physics"),
            "lishi": r.get("score_history"),
            "huaxue": r.get("score_chem_raw") or r.get("score_chem_assigned"),
            "shengwu": r.get("score_bio_raw") or r.get("score_bio_assigned"),
            "zhengzhi": r.get("score_pol_raw") or r.get("score_pol_assigned"),
            "dili": r.get("score_geo_raw") or r.get("score_geo_assigned"),
        }

    sample_rows = [record_to_row(r, i + 1) for i, r in enumerate(student_records[:12])]

    # 5. Parse teacher Excel for class info
    try:
        teacher_bytes = await teacher_file.read()
        teacher_df = pd.read_excel(io.BytesIO(teacher_bytes))
        teacher_records = parse_teacher_excel(teacher_df)
        teacher_class_count = len(teacher_records)
    except Exception as e:
        teacher_records = []
        teacher_class_count = 0

    return {
        "student_count": student_count,
        "class_count": class_count,
        "teacher_class_count": teacher_class_count,
        "warnings": [i["message"] for i in warnings],
        "abnormals": [i["message"] for i in abnormals],
        "sample_rows": sample_rows,
    }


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
        # Check for duplicate exam name
        cursor = await db.execute(
            "SELECT id FROM school_exams WHERE exam_name = ?", (exam_name,)
        )
        existing = await cursor.fetchone()
        if existing:
            raise HTTPException(
                status_code=409,
                detail=f"考试名称「{exam_name}」已存在，请修改学年、学期、年级或考试类型后重试",
            )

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


# ── Analysis helpers ─────────────────────────────────────────────────


# Score columns that always keep the same name
CORE_SCORE_FIELDS = [
    "score_yuwen",
    "score_math",
    "score_english",
    "score_japanese",
    "score_physics",
    "score_history",
]

# Elective score column prefixes (suffix depends on score_mode)
ELECTIVE_SCORE_BASES = ["score_chem", "score_bio", "score_pol", "score_geo"]

# Mapping from Chinese subject name to score / teacher column parts
SUBJECT_MAP = {
    "语文": ("score_yuwen", "teacher_yuwen"),
    "数学": ("score_math", "teacher_math"),
    "英语": ("score_english", "teacher_english"),
    "日语": ("score_japanese", "teacher_japanese"),
    "物理": ("score_physics", "teacher_physics"),
    "历史": ("score_history", "teacher_history"),
    "化学": ("chem", "teacher_chemistry"),
    "生物": ("bio", "teacher_biology"),
    "政治": ("pol", "teacher_politics"),
    "地理": ("geo", "teacher_geography"),
}


def _resolve_score_fields(score_mode: str) -> list[str]:
    """Return the full list of score column names to compute averages on."""
    suffix = "_assigned" if score_mode == "assigned" else "_raw"
    fields = list(CORE_SCORE_FIELDS)
    for base in ELECTIVE_SCORE_BASES:
        fields.append(f"{base}{suffix}")
    return fields


def _resolve_subject_score_field(subject: str, score_mode: str = "assigned") -> str | None:
    """Map a Chinese subject name to a score column name."""
    entry = SUBJECT_MAP.get(subject)
    if not entry:
        return None
    score_key, _ = entry
    if score_key in CORE_SCORE_FIELDS:
        return score_key
    # Elective subject
    suffix = "_assigned" if score_mode == "assigned" else "_raw"
    return f"score_{score_key}{suffix}"


def _filter_students(
    records: list[dict],
    track: str,
    category_filter: str = "全部",
) -> list[dict]:
    """Filter student records by track and category.

    category_filter: '全部' | '文化类' | '艺体类' | '港澳台'
      文化类 — 普通类 students (old: category starts with "普通"; new: category == "文化类")
      艺体类 — 艺体类 students (old: category does NOT start with "普通"; new: category == "艺体类")
      港澳台 — category contains "港澳台"

    Track is derived from first_choice (首选科目), which is set from
    the 选科组合 column in the new template format.
    """
    # Track filter — use first_choice for both old and new templates
    if track == "物理类":
        records = [r for r in records if r.get("first_choice") == "物理"]
    elif track == "历史类":
        records = [r for r in records if r.get("first_choice") == "历史"]

    # Category filter — handle both old (普通物理/术科历史/…) and new (文化类/艺体类/港澳台)
    if category_filter == "文化类":
        records = [
            r for r in records
            if (r.get("category") or "") == "文化类"
            or (r.get("category") or "").startswith("普通")
        ]
    elif category_filter == "艺体类":
        records = [
            r for r in records
            if (r.get("category") or "") == "艺体类"
            or (r.get("category") or "").startswith("术科")
        ]
    elif category_filter == "港澳台":
        records = [r for r in records if "港澳台" in (r.get("category") or "")]

    return records


def _row_to_dict(row) -> dict:
    """Convert an aiosqlite.Row to a plain dict."""
    return dict(row)


# ── Analysis endpoints ───────────────────────────────────────────────


@router.get("/exams/{exam_id}/avg-scores")
async def avg_scores(
    exam_id: int,
    track: str = Query("全部"),
    score_mode: str = Query("assigned"),
    category_filter: str = Query("全部"),
):
    """Class-level average scores for a school exam."""
    async with get_connection() as db:
        # Verify exam exists
        exam = await db.execute("SELECT * FROM school_exams WHERE id = ?", (exam_id,))
        if await exam.fetchone() is None:
            raise HTTPException(status_code=404, detail="考试记录不存在")

        # Fetch all students
        cursor = await db.execute(
            "SELECT * FROM school_students WHERE exam_id = ?", (exam_id,)
        )
        rows = await cursor.fetchall()

    records = [_row_to_dict(r) for r in rows]
    records = _filter_students(records, track, category_filter)

    if not records:
        return {
            "track": track,
            "category_filter": category_filter,
            "score_mode": score_mode,
            "grade_avg": {},
            "classes": [],
        }

    # Calculate total score for each student
    for r in records:
        r["_total_score"] = calc_total_score(r, score_mode, "school")

    # Resolve score fields for averaging
    score_fields = _resolve_score_fields(score_mode)

    # Group by class_no
    classes_map: dict[int, list[dict]] = defaultdict(list)
    for r in records:
        classes_map[r["class_no"]].append(r)

    class_results = []
    for class_no, students in classes_map.items():
        entry = {
            "class_no": class_no,
            "count": len(students),
            "total_avg": round(calc_subject_avg(students, "_total_score") or 0, 2),
        }
        for sf in score_fields:
            entry[sf] = round(calc_subject_avg(students, sf) or 0, 2)
        class_results.append(entry)

    # Sort by total_avg descending, assign rank
    class_results.sort(key=lambda c: c["total_avg"], reverse=True)
    for i, c in enumerate(class_results):
        c["rank"] = i + 1

    # Grade-level averages
    grade_avg: dict[str, float] = {
        "total_avg": round(calc_subject_avg(records, "_total_score") or 0, 2),
    }
    for sf in score_fields:
        grade_avg[sf] = round(calc_subject_avg(records, sf) or 0, 2)

    return {
        "track": track,
        "category_filter": category_filter,
        "score_mode": score_mode,
        "grade_avg": grade_avg,
        "classes": class_results,
    }


@router.get("/exams/{exam_id}/overview")
async def overview(
    exam_id: int,
    track: str = Query("全部"),
    score_mode: str = Query("assigned"),
    category_filter: str = Query("全部"),
):
    """Aggregated KPI overview for a school exam."""
    async with get_connection() as db:
        exam = await db.execute("SELECT * FROM school_exams WHERE id = ?", (exam_id,))
        if await exam.fetchone() is None:
            raise HTTPException(status_code=404, detail="考试记录不存在")

        cursor = await db.execute(
            "SELECT * FROM school_students WHERE exam_id = ?", (exam_id,)
        )
        rows = await cursor.fetchall()

    records = [_row_to_dict(r) for r in rows]
    records = _filter_students(records, track, category_filter)

    if not records:
        return {
            "track": track,
            "category_filter": category_filter,
            "score_mode": score_mode,
            "student_count": 0,
            "total_avg": None,
            "max_score": None,
            "min_score": None,
            "std_dev": None,
            "top_classes": [],
            "bottom_classes": [],
        }

    # Calculate total scores
    for r in records:
        r["_total_score"] = calc_total_score(r, score_mode, "school")

    total_scores = [r["_total_score"] for r in records if r["_total_score"] is not None]

    student_count = len(records)
    total_avg = round(sum(total_scores) / len(total_scores), 2) if total_scores else None
    max_score = max(total_scores) if total_scores else None
    min_score = min(total_scores) if total_scores else None
    std_dev = round(calc_std_dev(records, "_total_score", total_avg or 0), 2)

    # Reuse avg-scores logic to get class rankings
    score_fields = _resolve_score_fields(score_mode)
    classes_map: dict[int, list[dict]] = defaultdict(list)
    for r in records:
        classes_map[r["class_no"]].append(r)

    class_list = []
    for class_no, students in classes_map.items():
        class_list.append({
            "class_no": class_no,
            "count": len(students),
            "total_avg": round(calc_subject_avg(students, "_total_score") or 0, 2),
        })
    class_list.sort(key=lambda c: c["total_avg"], reverse=True)

    top3 = class_list[:3]
    bottom3 = class_list[-3:][::-1]  # reversed so worst is last

    return {
        "track": track,
        "category_filter": category_filter,
        "score_mode": score_mode,
        "student_count": student_count,
        "total_avg": total_avg,
        "max_score": max_score,
        "min_score": min_score,
        "std_dev": std_dev,
        "top_classes": top3,
        "bottom_classes": bottom3,
    }


@router.get("/exams/{exam_id}/score-segments")
async def score_segments(
    exam_id: int,
    track: str = Query("全部"),
    score_mode: str = Query("assigned"),
    category_filter: str = Query("全部"),
):
    """Pass-rate statistics and score distribution for a school exam."""
    async with get_connection() as db:
        exam = await db.execute("SELECT * FROM school_exams WHERE id = ?", (exam_id,))
        if await exam.fetchone() is None:
            raise HTTPException(status_code=404, detail="考试记录不存在")

        cursor = await db.execute(
            "SELECT * FROM school_students WHERE exam_id = ?", (exam_id,)
        )
        rows = await cursor.fetchall()

        # Fetch score lines
        lines_cursor = await db.execute(
            "SELECT * FROM score_lines WHERE exam_type = 'school' AND exam_id = ?",
            (exam_id,),
        )
        line_rows = await lines_cursor.fetchall()

    records = [_row_to_dict(r) for r in rows]
    records = _filter_students(records, track, category_filter)

    lines = [_row_to_dict(lr) for lr in line_rows]

    if not records:
        return {
            "pass_rates": {"classes": []},
            "score_distribution": {"classes": []},
        }

    # Calculate total scores
    for r in records:
        r["_total_score"] = calc_total_score(r, score_mode, "school")

    # Group by class
    classes_map: dict[int, list[dict]] = defaultdict(list)
    for r in records:
        classes_map[r["class_no"]].append(r)

    # ── Pass rates per class ──
    pass_classes = []
    for class_no, students in sorted(classes_map.items()):
        stats = calc_pass_stats(students, lines, exam_type="school")
        pass_classes.append({
            "class_no": class_no,
            "count": len(students),
            "tekong": stats.get("tekong", {}),
            "benke": stats.get("benke", {}),
            "zhuanke": stats.get("zhuanke", {}),
        })

    # ── Score distribution per class ──
    BUCKETS = [
        ("600+", lambda s: s >= 600),
        ("550-599", lambda s: 550 <= s < 600),
        ("500-549", lambda s: 500 <= s < 549),
        ("450-499", lambda s: 450 <= s < 500),
        ("<450", lambda s: s < 450),
    ]

    dist_classes = []
    for class_no, students in sorted(classes_map.items()):
        buckets = {}
        for label, pred in BUCKETS:
            buckets[label] = sum(
                1 for r in students
                if r["_total_score"] is not None and pred(r["_total_score"])
            )
        dist_classes.append({
            "class_no": class_no,
            "count": len(students),
            "buckets": buckets,
        })

    return {
        "pass_rates": {"classes": pass_classes},
        "score_distribution": {"classes": dist_classes},
    }


@router.get("/exams/{exam_id}/progress")
async def progress(
    exam_id: int,
    track: str = Query("全部"),
    score_mode: str = Query("assigned"),
    top_n: int = Query(10),
    subject_field: str = Query("_total_score"),
    category_filter: str = Query("文化类"),
):
    """Progress analysis comparing current exam to a baseline exam."""
    async with get_connection() as db:
        exam = await db.execute("SELECT * FROM school_exams WHERE id = ?", (exam_id,))
        exam_row = await exam.fetchone()
        if exam_row is None:
            raise HTTPException(status_code=404, detail="考试记录不存在")

        baseline_exam_id = exam_row["baseline_exam_id"]
        if baseline_exam_id is None:
            return {"error": "未设置基点考试"}

        # Fetch baseline exam info
        base_exam = await db.execute(
            "SELECT * FROM school_exams WHERE id = ?", (baseline_exam_id,)
        )
        if await base_exam.fetchone() is None:
            return {"error": "基点考试不存在"}

        # Fetch current students
        cur_cursor = await db.execute(
            "SELECT * FROM school_students WHERE exam_id = ?", (exam_id,)
        )
        cur_rows = await cur_cursor.fetchall()

        # Fetch baseline students
        base_cursor = await db.execute(
            "SELECT * FROM school_students WHERE exam_id = ?", (baseline_exam_id,)
        )
        base_rows = await base_cursor.fetchall()

    cur_records = [_row_to_dict(r) for r in cur_rows]
    base_records = [_row_to_dict(r) for r in base_rows]

    # Filter both
    cur_records = _filter_students(cur_records, track, category_filter)
    base_records = _filter_students(base_records, track, category_filter)

    # Calculate scores for the requested field
    for r in cur_records:
        if subject_field == "_total_score":
            r["_target_score"] = calc_total_score(r, score_mode, "school")
        else:
            r["_target_score"] = r.get(subject_field)

    for r in base_records:
        if subject_field == "_total_score":
            r["_target_score"] = calc_total_score(r, score_mode, "school")
        else:
            r["_target_score"] = r.get(subject_field)

    # Build lookup for baseline by (name, class_no)
    base_lookup: dict[tuple[str, int], dict] = {}
    for r in base_records:
        key = (r["name"], r["class_no"])
        if key not in base_lookup:
            base_lookup[key] = r

    # Pair students and compute raw scores
    paired_current = []
    paired_baseline = []
    for r in cur_records:
        key = (r["name"], r["class_no"])
        base_r = base_lookup.get(key)
        if base_r is not None and r["_target_score"] is not None and base_r["_target_score"] is not None:
            paired_current.append(r)
            paired_baseline.append(base_r)

    if not paired_current:
        return {
            "subject_field": subject_field,
            "baseline_exam_id": baseline_exam_id,
            "improved": [],
            "declined": [],
            "class_summary": [],
        }

    # Calculate Z-scores within each exam for the target field
    cur_scores = [r["_target_score"] for r in paired_current]
    base_scores = [r["_target_score"] for r in paired_baseline]

    cur_z = calc_z_scores(cur_scores)
    base_z = calc_z_scores(base_scores)

    # Pad Z-scores to match lengths (should already match)
    # Build paired results
    paired = []
    for i, (c_rec, b_rec) in enumerate(zip(paired_current, paired_baseline)):
        cz = cur_z[i] if i < len(cur_z) else 0.0
        bz = base_z[i] if i < len(base_z) else 0.0
        z_diff = cz - bz
        paired.append({
            "name": c_rec["name"],
            "class_no": c_rec["class_no"],
            "baseline_score": b_rec["_target_score"],
            "current_score": c_rec["_target_score"],
            "z_diff": round(z_diff, 4),
        })

    # Sort by z_diff descending
    paired.sort(key=lambda p: p["z_diff"], reverse=True)

    improved = paired[:top_n]
    declined = paired[-top_n:][::-1]  # worst first

    # Class-level summary
    class_z: dict[int, list[float]] = defaultdict(list)
    for p in paired:
        class_z[p["class_no"]].append(p["z_diff"])

    class_summary = []
    for class_no, diffs in sorted(class_z.items()):
        avg_diff = sum(diffs) / len(diffs) if diffs else 0.0
        improved_count = sum(1 for d in diffs if d > 0)
        declined_count = sum(1 for d in diffs if d < 0)
        class_summary.append({
            "class_no": class_no,
            "avg_z_diff": round(avg_diff, 4),
            "improved_count": improved_count,
            "declined_count": declined_count,
            "total_paired": len(diffs),
        })

    return {
        "subject_field": subject_field,
        "baseline_exam_id": baseline_exam_id,
        "top_n": top_n,
        "improved": improved,
        "declined": declined,
        "class_summary": class_summary,
    }


@router.get("/exams/{exam_id}/deviation")
async def deviation(
    exam_id: int,
    track: str = Query("全部"),
    score_mode: str = Query("assigned"),
    category_filter: str = Query("全部"),
    threshold: float = Query(1.0),
):
    """Detect subject deviation (偏科) among students."""
    async with get_connection() as db:
        exam = await db.execute("SELECT * FROM school_exams WHERE id = ?", (exam_id,))
        if await exam.fetchone() is None:
            raise HTTPException(status_code=404, detail="考试记录不存在")

        cursor = await db.execute(
            "SELECT * FROM school_students WHERE exam_id = ?", (exam_id,)
        )
        rows = await cursor.fetchall()

    records = [_row_to_dict(r) for r in rows]
    records = _filter_students(records, track, category_filter)

    if not records:
        return {"students": [], "class_summary": []}

    # Determine which score fields to analyze
    score_fields = _resolve_score_fields(score_mode)

    # Build Z-scores per subject
    z_by_subject: dict[str, list[float]] = {}
    for sf in score_fields:
        raw_scores = [r.get(sf) for r in records]
        z_by_subject[sf] = calc_z_scores(raw_scores)

    # Call deviation detection
    deviations = detect_deviation(z_by_subject, threshold)

    # Attach student info to deviations
    student_deviations: dict[int, dict] = {}
    for d in deviations:
        idx = d["student_idx"]
        if idx < len(records):
            r = records[idx]
            if idx not in student_deviations:
                student_deviations[idx] = {
                    "name": r["name"],
                    "class_no": r["class_no"],
                    "deviations": [],
                }
            student_deviations[idx]["deviations"].append({
                "subject": d["subject"],
                "z_score": round(d["z_score"], 4),
                "mean_z": round(d["mean_z"], 4),
                "diff": round(d["diff"], 4),
            })

    students_list = list(student_deviations.values())

    # Class summary: count deviations per class
    class_counts: dict[int, int] = defaultdict(int)
    for s in students_list:
        class_counts[s["class_no"]] += len(s["deviations"])

    class_summary = [
        {"class_no": cno, "deviation_count": cnt}
        for cno, cnt in sorted(class_counts.items())
    ]

    return {
        "students": students_list,
        "class_summary": class_summary,
    }


@router.get("/exams/{exam_id}/teacher-stats")
async def teacher_stats(
    exam_id: int,
    subject: str = Query("数学"),
    score_mode: str = Query("assigned"),
):
    """Teacher-level statistics for a given subject."""
    score_field = _resolve_subject_score_field(subject, score_mode)
    if score_field is None:
        subject_names = "、".join(SUBJECT_MAP.keys())
        raise HTTPException(
            status_code=400,
            detail=f"不支持的科目: {subject}。支持的科目: {subject_names}",
        )

    async with get_connection() as db:
        exam = await db.execute("SELECT * FROM school_exams WHERE id = ?", (exam_id,))
        if await exam.fetchone() is None:
            raise HTTPException(status_code=404, detail="考试记录不存在")

        # Fetch teacher assignments
        ta_cursor = await db.execute(
            "SELECT * FROM teacher_assignments WHERE exam_type = 'school' AND exam_id = ?",
            (exam_id,),
        )
        ta_rows = await ta_cursor.fetchall()

        # Fetch students
        stu_cursor = await db.execute(
            "SELECT * FROM school_students WHERE exam_id = ?", (exam_id,)
        )
        stu_rows = await stu_cursor.fetchall()

    teacher_records = [_row_to_dict(r) for r in ta_rows]
    student_records = [_row_to_dict(r) for r in stu_rows]

    # Determine teacher column name
    _, teacher_col = SUBJECT_MAP[subject]

    # Group students by class_no
    class_students: dict[int, list[dict]] = defaultdict(list)
    for r in student_records:
        class_students[r["class_no"]].append(r)

    # Build class → teacher lookup
    class_teacher: dict[int, str] = {}
    for tr in teacher_records:
        teacher_name = tr.get(teacher_col)
        if teacher_name:
            class_teacher[tr["class_no"]] = teacher_name

    # Compute per-class average for the subject
    class_avgs: dict[int, dict] = {}
    for class_no, students in class_students.items():
        avg_val = calc_subject_avg(students, score_field)
        class_avgs[class_no] = {
            "avg": round(avg_val or 0, 2),
            "count": len(students),
        }

    # Group by teacher
    teacher_data: dict[str, list[dict]] = defaultdict(list)
    for class_no, info in class_avgs.items():
        tname = class_teacher.get(class_no, "未知")
        teacher_data[tname].append({
            "class_no": class_no,
            "avg": info["avg"],
            "count": info["count"],
        })

    # Compute weighted average per teacher
    teacher_results = []
    for tname, classes in teacher_data.items():
        total_score_sum = sum(c["avg"] * c["count"] for c in classes)
        total_students = sum(c["count"] for c in classes)
        weighted_avg = round(total_score_sum / total_students, 2) if total_students > 0 else 0.0
        teacher_results.append({
            "name": tname,
            "classes": [c["class_no"] for c in classes],
            "avg_per_class": [c["avg"] for c in classes],
            "weighted_avg": weighted_avg,
            "total_students": total_students,
        })

    # Sort by weighted_avg descending and assign rank
    teacher_results.sort(key=lambda t: t["weighted_avg"], reverse=True)
    for i, t in enumerate(teacher_results):
        t["rank"] = i + 1

    return {
        "subject": subject,
        "teachers": teacher_results,
    }


@router.get("/exams/{exam_id}/export")
async def export(
    exam_id: int,
    track: str = Query("全部"),
    score_mode: str = Query("assigned"),
    category_filter: str = Query("全部"),
):
    """Generate and return an Excel analysis report for a school exam."""
    async with get_connection() as db:
        exam = await db.execute("SELECT * FROM school_exams WHERE id = ?", (exam_id,))
        exam_row = await exam.fetchone()
        if exam_row is None:
            raise HTTPException(status_code=404, detail="考试记录不存在")

        cursor = await db.execute(
            "SELECT * FROM school_students WHERE exam_id = ?", (exam_id,)
        )
        rows = await cursor.fetchall()

        # Score lines
        lines_cursor = await db.execute(
            "SELECT * FROM score_lines WHERE exam_type = 'school' AND exam_id = ?",
            (exam_id,),
        )
        line_rows = await lines_cursor.fetchall()

        # Teacher assignments
        ta_cursor = await db.execute(
            "SELECT * FROM teacher_assignments WHERE exam_type = 'school' AND exam_id = ?",
            (exam_id,),
        )
        ta_rows = await ta_cursor.fetchall()

        # Baseline exam if exists
        baseline_exam_id = exam_row["baseline_exam_id"]

    records = [_row_to_dict(r) for r in rows]
    records = _filter_students(records, track, category_filter)

    lines = [_row_to_dict(lr) for lr in line_rows]
    teacher_records = [_row_to_dict(r) for r in ta_rows]

    # ── Compute all analysis data ──

    # Total scores
    for r in records:
        r["_total_score"] = calc_total_score(r, score_mode, "school")

    total_scores = [r["_total_score"] for r in records if r["_total_score"] is not None]
    student_count = len(records)
    total_avg = round(sum(total_scores) / len(total_scores), 2) if total_scores else None
    max_score = max(total_scores) if total_scores else None
    min_score = min(total_scores) if total_scores else None
    std_dev = round(calc_std_dev(records, "_total_score", total_avg or 0), 2)

    overview_data = {
        "筛选条件": f"track={track}, score_mode={score_mode}, category_filter={category_filter}",
        "考试名称": exam_row["exam_name"],
        "学生人数": student_count,
        "总分均分": total_avg,
        "最高分": max_score,
        "最低分": min_score,
        "标准差": std_dev,
    }

    # Avg-scores
    score_fields = _resolve_score_fields(score_mode)
    classes_map: dict[int, list[dict]] = defaultdict(list)
    for r in records:
        classes_map[r["class_no"]].append(r)

    avg_classes = []
    for class_no, students in classes_map.items():
        entry = {
            "rank": 0,
            "class_no": class_no,
            "count": len(students),
            "total_avg": round(calc_subject_avg(students, "_total_score") or 0, 2),
        }
        for sf in score_fields:
            entry[sf] = round(calc_subject_avg(students, sf) or 0, 2)
        avg_classes.append(entry)
    avg_classes.sort(key=lambda c: c["total_avg"], reverse=True)
    for i, c in enumerate(avg_classes):
        c["rank"] = i + 1

    grade_avg: dict = {
        "total_avg": round(calc_subject_avg(records, "_total_score") or 0, 2),
    }
    for sf in score_fields:
        grade_avg[sf] = round(calc_subject_avg(records, sf) or 0, 2)

    avg_scores_data = {"classes": avg_classes, "grade_avg": grade_avg}

    # Segments
    dist_classes = []
    if records:
        BUCKETS = [
            ("600+", lambda s: s >= 600),
            ("550-599", lambda s: 550 <= s < 600),
            ("500-549", lambda s: 500 <= s < 549),
            ("450-499", lambda s: 450 <= s < 500),
            ("<450", lambda s: s < 450),
        ]
        for class_no, students in sorted(classes_map.items()):
            buckets = {}
            for label, pred in BUCKETS:
                buckets[label] = sum(
                    1 for r in students
                    if r["_total_score"] is not None and pred(r["_total_score"])
                )
            dist_classes.append({
                "class_no": class_no,
                "count": len(students),
                "buckets": buckets,
            })

    # Grade-level pass rates (export sheet expects a flat dict, not per-class)
    grade_pass_stats = calc_pass_stats(records, lines, exam_type="school") if records else {}
    segments_data = {
        "pass_rates": grade_pass_stats,
        "score_distribution": {"classes": dist_classes},
    }

    # Progress (if baseline is set)
    progress_data = None
    if baseline_exam_id is not None:
        async with get_connection() as db2:
            base_cur = await db2.execute(
                "SELECT * FROM school_students WHERE exam_id = ?",
                (baseline_exam_id,),
            )
            base_rows = await base_cur.fetchall()

        base_records = [_row_to_dict(r) for r in base_rows]
        base_records = _filter_students(base_records, track, category_filter)

        for r in base_records:
            r["_total_score"] = calc_total_score(r, score_mode, "school")

        base_lookup = {}
        for r in base_records:
            key = (r["name"], r["class_no"])
            if key not in base_lookup:
                base_lookup[key] = r

        paired_cur = []
        paired_base = []
        for r in records:
            key = (r["name"], r["class_no"])
            br = base_lookup.get(key)
            if br is not None and r["_total_score"] is not None and br["_total_score"] is not None:
                paired_cur.append(r["_total_score"])
                paired_base.append(br["_total_score"])

        if paired_cur:
            cur_z = calc_z_scores(paired_cur)
            base_z = calc_z_scores(paired_base)
            paired = []
            for i in range(len(paired_cur)):
                cz = cur_z[i] if i < len(cur_z) else 0.0
                bz = base_z[i] if i < len(base_z) else 0.0
                paired.append(cz - bz)

            progress_students = [
                {
                    "姓名": f"学生{i+1}",
                    "Z分差": round(paired[i], 4),
                }
                for i in range(min(20, len(paired)))
            ]
            progress_data = {
                "students": progress_students,
                "headers": ["姓名", "Z分差"],
            }

    # Deviation
    deviation_data = None
    if records:
        z_by_subject = {}
        for sf in score_fields:
            raw_scores = [r.get(sf) for r in records]
            z_by_subject[sf] = calc_z_scores(raw_scores)

        deviations = detect_deviation(z_by_subject, threshold=1.0)
        if deviations:
            deviation_data = {"warnings": deviations}

    # Teacher stats (数学 by default)
    teacher_data = None
    if teacher_records:
        math_field = _resolve_subject_score_field("数学", score_mode)
        if math_field:
            _, teacher_col = SUBJECT_MAP["数学"]
            cls_stu: dict[int, list[dict]] = defaultdict(list)
            for r in records:
                cls_stu[r["class_no"]].append(r)

            cls_teacher: dict[int, str] = {}
            for tr in teacher_records:
                tn = tr.get(teacher_col)
                if tn:
                    cls_teacher[tr["class_no"]] = tn

            cls_avgs = {}
            for cno, stus in cls_stu.items():
                cls_avgs[cno] = {
                    "avg": round(calc_subject_avg(stus, math_field) or 0, 2),
                    "count": len(stus),
                }

            tch_data: dict[str, list] = defaultdict(list)
            for cno, info in cls_avgs.items():
                tn = cls_teacher.get(cno, "未知")
                tch_data[tn].append({"class_no": cno, "avg": info["avg"], "count": info["count"]})

            entries = []
            for tn, classes in tch_data.items():
                total_sum = sum(c["avg"] * c["count"] for c in classes)
                total_cnt = sum(c["count"] for c in classes)
                entries.append({
                    "rank": 0,
                    "name": tn,
                    "classes": [c["class_no"] for c in classes],
                    "avg_per_class": [c["avg"] for c in classes],
                    "weighted_avg": round(total_sum / total_cnt, 2) if total_cnt > 0 else 0.0,
                    "total_students": total_cnt,
                })
            entries.sort(key=lambda e: e["weighted_avg"], reverse=True)
            for i, e in enumerate(entries):
                e["rank"] = i + 1

            teacher_data = {"entries": entries}

    # Generate Excel
    output = export_school_report(
        overview=overview_data,
        avg_scores=avg_scores_data,
        segments=segments_data,
        progress=progress_data,
        deviation=deviation_data,
        teacher_stats=teacher_data,
    )

    # Encode filename with UTF-8 for non-ASCII characters (RFC 5987)
    raw_filename = f"{exam_row['exam_name']}_分析报告.xlsx"
    encoded_filename = quote(raw_filename)
    return Response(
        content=output.getvalue(),
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={
            "Content-Disposition": (
                f"attachment; filename*=UTF-8''{encoded_filename}"
            ),
        },
    )
