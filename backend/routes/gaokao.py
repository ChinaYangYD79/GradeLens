"""
Gaokao exam CRUD and analysis routes for GradeLens.
Endpoints: list, create, get detail, delete, score-lines,
pass-rates (class/combo/category), in-out, teacher-stats, export, trend.
"""

import io
from collections import defaultdict
from contextlib import asynccontextmanager
from urllib.parse import quote

import aiosqlite
import pandas as pd
from fastapi import APIRouter, File, Form, HTTPException, Query, UploadFile
from fastapi.responses import Response

from database import DB_PATH
from models import ScoreLineItem
from services.excel_import import parse_gaokao_excel, parse_teacher_excel
from services.excel_export import export_gaokao_report
from services.statistics import (
    calc_pass_stats,
    calc_subject_avg,
    calc_total_score,
)
from services.validation import validate_gaokao_records

router = APIRouter(prefix="/api/gaokao", tags=["gaokao"])


# ── Database helper ─────────────────────────────────────────────────


@asynccontextmanager
async def get_connection():
    async with aiosqlite.connect(str(DB_PATH)) as conn:
        conn.row_factory = aiosqlite.Row
        await conn.execute("PRAGMA journal_mode=WAL")
        await conn.execute("PRAGMA foreign_keys=ON")
        yield conn


# ── Helpers ─────────────────────────────────────────────────────────


# Subject mapping: Chinese name → (score_column, teacher_column)
GAOKAO_SUBJECT_MAP = {
    "语文": ("score_yuwen", "teacher_yuwen"),
    "数学": ("score_math", "teacher_math"),
    "英语": ("score_foreign", "teacher_english"),
    "日语": ("score_foreign", "teacher_japanese"),
    "物理": ("score_physics", "teacher_physics"),
    "历史": ("score_history", "teacher_history"),
    "化学": ("score_chemistry", "teacher_chemistry"),
    "生物": ("score_biology", "teacher_biology"),
    "政治": ("score_politics", "teacher_politics"),
    "地理": ("score_geography", "teacher_geography"),
}


def _row_to_dict(row) -> dict:
    """Convert an aiosqlite.Row to a plain dict."""
    return dict(row)


def _filter_gaokao_students(
    records: list[dict],
    track: str,
    lang: str,
) -> list[dict]:
    """Filter gaokao student records by track and language."""
    if track == "物理类":
        records = [r for r in records if r.get("category") in ("普通物理", "术科物理")]
    elif track == "历史类":
        records = [r for r in records if r.get("category") in ("普通历史", "术科历史")]

    if lang and lang != "全部":
        records = [r for r in records if r.get("language") == lang]

    return records


def _resolve_gaokao_score_field(subject: str) -> str | None:
    """Map a Chinese subject name to a gaokao score column name."""
    entry = GAOKAO_SUBJECT_MAP.get(subject)
    if not entry:
        return None
    return entry[0]


def _resolve_gaokao_teacher_column(subject: str) -> str | None:
    """Map a Chinese subject name to a teacher column name."""
    entry = GAOKAO_SUBJECT_MAP.get(subject)
    if not entry:
        return None
    return entry[1]


def _rank_students(students: list[dict], key: str) -> dict[int, float]:
    """
    Assign ranks (1 = highest score) to students based on *key*.
    Returns dict mapping student id → rank.
    Tied scores receive sequential ranks (stable sort).
    """
    sorted_students = sorted(
        students, key=lambda s: s.get(key) or 0, reverse=True
    )
    ranks: dict[int, float] = {}
    for i, s in enumerate(sorted_students):
        ranks[s["id"]] = i + 1  # 1-based rank
    return ranks


# ── CRUD Endpoints ───────────────────────────────────────────────────


@router.get("/exams")
async def list_exams():
    """List all gaokao exams ordered by cohort_year DESC."""
    async with get_connection() as db:
        cursor = await db.execute(
            "SELECT * FROM gaokao_exams ORDER BY cohort_year DESC"
        )
        rows = await cursor.fetchall()

    return [
        {
            "id": row["id"],
            "cohort_year": row["cohort_year"],
            "student_count": row["student_count"],
            "class_count": row["class_count"],
            "import_time": row["import_time"],
        }
        for row in rows
    ]


@router.post("/exams/preview")
async def preview_exam(
    score_file: UploadFile = File(...),
    teacher_file: UploadFile = File(...),
):
    """Parse uploaded gaokao files and return a preview without saving."""

    # 1. Parse score Excel
    try:
        score_bytes = await score_file.read()
        score_df = pd.read_excel(io.BytesIO(score_bytes))
        student_records = parse_gaokao_excel(score_df)
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"成绩文件解析失败: {str(e)}")

    if not student_records:
        raise HTTPException(status_code=400, detail="成绩文件中未找到学生记录")

    # 2. Validate
    issues = validate_gaokao_records(student_records)
    warnings = [i for i in issues if i["type"] == "warning"]
    abnormals = [i for i in issues if i["type"] == "abnormal"]

    # 3. Compute counts
    student_count = len(student_records)
    class_count = len(set(r["class_no"] for r in student_records))

    # 4. Build sample rows (first 12)
    def record_to_row(r: dict, idx: int) -> dict:
        return {
            "key": idx,
            "name": r["name"],
            "class_no": r["class_no"],
            "category": r["category"],
            "first_choice": r.get("first_choice", ""),
            "language": r.get("language", ""),
            "combo": r.get("combo", ""),
            "yuwen": r.get("score_yuwen"),
            "shuxue": r.get("score_math"),
            "waiyu": r.get("score_foreign"),
            "wuli": r.get("score_physics"),
            "lishi": r.get("score_history"),
            "huaxue": r.get("score_chemistry"),
            "shengwu": r.get("score_biology"),
            "zhengzhi": r.get("score_politics"),
            "dili": r.get("score_geography"),
            "yishu": r.get("score_art"),
            "zhongkao": r.get("score_zhongkao"),
        }

    sample_rows = [record_to_row(r, i + 1) for i, r in enumerate(student_records[:12])]

    # 5. Parse teacher Excel
    try:
        teacher_bytes = await teacher_file.read()
        teacher_df = pd.read_excel(io.BytesIO(teacher_bytes))
        teacher_records = parse_teacher_excel(teacher_df)
        teacher_class_count = len(teacher_records)
    except Exception:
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
    cohort_year: str = Form(...),
    score_file: UploadFile = File(...),
    teacher_file: UploadFile = File(...),
):
    """Create a new gaokao exam with student and teacher records from uploaded Excel files."""

    # 1. Parse score Excel
    try:
        score_bytes = await score_file.read()
        score_df = pd.read_excel(io.BytesIO(score_bytes))
        student_records = parse_gaokao_excel(score_df)
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"成绩文件解析失败: {str(e)}")

    if not student_records:
        raise HTTPException(status_code=400, detail="成绩文件中未找到学生记录")

    # 2. Validate
    issues = validate_gaokao_records(student_records)
    abnormal_issues = [i for i in issues if i["type"] == "abnormal"]
    if abnormal_issues:
        detail = "数据异常:\n" + "\n".join(i["message"] for i in abnormal_issues)
        raise HTTPException(status_code=400, detail=detail)

    # 3. Compute counts
    student_count = len(student_records)
    class_count = len(set(r["class_no"] for r in student_records))

    async with get_connection() as db:
        # Check for duplicate cohort year
        cursor = await db.execute(
            "SELECT id FROM gaokao_exams WHERE cohort_year = ?", (cohort_year,)
        )
        existing = await cursor.fetchone()
        if existing:
            raise HTTPException(
                status_code=409,
                detail=f"「{cohort_year} 届」数据已存在，请勿重复导入",
            )

        # 4. Insert exam
        cursor = await db.execute(
            """INSERT INTO gaokao_exams (cohort_year, student_count, class_count)
               VALUES (?, ?, ?)""",
            (cohort_year, student_count, class_count),
        )
        exam_id = cursor.lastrowid

        # 5. Insert student records
        for rec in student_records:
            await db.execute(
                """INSERT INTO gaokao_students
                   (exam_id, class_no, name, category, first_choice, combo, language,
                    score_yuwen, score_math, score_foreign,
                    score_physics, score_history,
                    score_chemistry, score_biology,
                    score_politics, score_geography,
                    score_art, score_zhongkao)
                   VALUES (?, ?, ?, ?, ?, ?, ?,
                           ?, ?, ?,
                           ?, ?,
                           ?, ?,
                           ?, ?,
                           ?, ?)""",
                (
                    exam_id,
                    rec["class_no"],
                    rec["name"],
                    rec["category"],
                    rec.get("first_choice"),
                    rec.get("combo"),
                    rec.get("language"),
                    rec.get("score_yuwen"),
                    rec.get("score_math"),
                    rec.get("score_foreign"),
                    rec.get("score_physics"),
                    rec.get("score_history"),
                    rec.get("score_chemistry"),
                    rec.get("score_biology"),
                    rec.get("score_politics"),
                    rec.get("score_geography"),
                    rec.get("score_art"),
                    rec.get("score_zhongkao"),
                ),
            )

        # 6. Parse teacher Excel and insert teacher assignments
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
                    "gaokao",
                    exam_id,
                    rec["class_no"],
                    rec.get("class_type"),
                    rec.get("head_teacher"),
                    rec.get("teacher_yuwen"),
                    rec.get("teacher_math"),
                    rec.get("teacher_english"),
                    rec.get("teacher_japanese"),
                    rec.get("teacher_physics"),
                    rec.get("teacher_history"),
                    rec.get("teacher_politics"),
                    rec.get("teacher_geography"),
                    rec.get("teacher_chemistry"),
                    rec.get("teacher_biology"),
                ),
            )

        await db.commit()

    return {
        "exam_id": exam_id,
        "cohort_year": cohort_year,
        "student_count": student_count,
    }


@router.get("/exams/{exam_id}")
async def get_exam(exam_id: int):
    """Get a single gaokao exam's detail."""
    async with get_connection() as db:
        cursor = await db.execute(
            "SELECT * FROM gaokao_exams WHERE id = ?", (exam_id,)
        )
        row = await cursor.fetchone()

    if row is None:
        raise HTTPException(status_code=404, detail="考试记录不存在")

    return {
        "id": row["id"],
        "cohort_year": row["cohort_year"],
        "student_count": row["student_count"],
        "class_count": row["class_count"],
        "import_time": row["import_time"],
    }


@router.delete("/exams/{exam_id}")
async def delete_exam(exam_id: int):
    """Delete a gaokao exam. CASCADE removes students; manually clean score_lines and teacher_assignments."""
    async with get_connection() as db:
        cursor = await db.execute(
            "SELECT id FROM gaokao_exams WHERE id = ?", (exam_id,)
        )
        if await cursor.fetchone() is None:
            raise HTTPException(status_code=404, detail="考试记录不存在")

        # Manually delete related rows
        await db.execute(
            "DELETE FROM score_lines WHERE exam_type = 'gaokao' AND exam_id = ?",
            (exam_id,),
        )
        await db.execute(
            "DELETE FROM teacher_assignments WHERE exam_type = 'gaokao' AND exam_id = ?",
            (exam_id,),
        )

        # Delete exam (CASCADE deletes gaokao_students)
        await db.execute("DELETE FROM gaokao_exams WHERE id = ?", (exam_id,))
        await db.commit()

    return {"deleted": True}


@router.post("/exams/{exam_id}/score-lines")
async def set_score_lines(exam_id: int, lines: list[ScoreLineItem]):
    """Set score lines for a gaokao exam. Clears existing lines first."""
    async with get_connection() as db:
        # Verify exam exists
        cursor = await db.execute(
            "SELECT id FROM gaokao_exams WHERE id = ?", (exam_id,)
        )
        if await cursor.fetchone() is None:
            raise HTTPException(status_code=404, detail="考试记录不存在")

        # Clear existing lines
        await db.execute(
            "DELETE FROM score_lines WHERE exam_type = 'gaokao' AND exam_id = ?",
            (exam_id,),
        )

        # Insert new lines
        for line in lines:
            await db.execute(
                """INSERT INTO score_lines
                   (exam_type, exam_id, category,
                    te_kong_xian, benke_culture, benke_art,
                    zhuanke_culture, zhuanke_art)
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?)""",
                (
                    "gaokao",
                    exam_id,
                    line.category,
                    line.te_kong_xian,
                    line.benke_culture,
                    line.benke_art,
                    line.zhuanke_culture,
                    line.zhuanke_art,
                ),
            )

        await db.commit()

    return {"exam_id": exam_id, "line_count": len(lines)}


# ── Analysis helpers ─────────────────────────────────────────────────


async def _fetch_exam_students_and_lines(
    exam_id: int,
) -> tuple[list[dict], list[dict]]:
    """Fetch all students and score lines for a gaokao exam.
    Raises 404 if exam does not exist.
    """
    async with get_connection() as db:
        exam = await db.execute(
            "SELECT id FROM gaokao_exams WHERE id = ?", (exam_id,)
        )
        if await exam.fetchone() is None:
            raise HTTPException(status_code=404, detail="考试记录不存在")

        stu_cursor = await db.execute(
            "SELECT * FROM gaokao_students WHERE exam_id = ?", (exam_id,)
        )
        stu_rows = await stu_cursor.fetchall()

        lines_cursor = await db.execute(
            "SELECT * FROM score_lines WHERE exam_type = 'gaokao' AND exam_id = ?",
            (exam_id,),
        )
        line_rows = await lines_cursor.fetchall()

    students = [_row_to_dict(r) for r in stu_rows]
    lines = [_row_to_dict(r) for r in line_rows]
    return students, lines


# ── Pass-rate analysis endpoints ─────────────────────────────────────


@router.get("/exams/{exam_id}/pass-rates/class")
async def pass_rates_by_class(
    exam_id: int,
    track: str = Query("全部"),
    lang: str = Query("全部"),
):
    """Pass-rate statistics grouped by class."""
    students, lines = await _fetch_exam_students_and_lines(exam_id)
    students = _filter_gaokao_students(students, track, lang)

    # Calculate total scores
    for r in students:
        r["_total_score"] = calc_total_score(r, exam_type="gaokao")

    # Group by class_no
    classes_map: dict[int, list[dict]] = defaultdict(list)
    for r in students:
        classes_map[r["class_no"]].append(r)

    class_results = []
    for class_no in sorted(classes_map.keys()):
        class_students = classes_map[class_no]
        stats = calc_pass_stats(class_students, lines, exam_type="gaokao")
        class_results.append({
            "class_no": class_no,
            "count": len(class_students),
            "tekong": stats.get("tekong", {}),
            "benke": stats.get("benke", {}),
            "zhuanke": stats.get("zhuanke", {}),
        })

    return {
        "track": track,
        "language": lang,
        "classes": class_results,
    }


@router.get("/exams/{exam_id}/pass-rates/combo")
async def pass_rates_by_combo(
    exam_id: int,
    track: str = Query("全部"),
    lang: str = Query("全部"),
):
    """Pass-rate statistics grouped by subject combination (选科组合)."""
    students, lines = await _fetch_exam_students_and_lines(exam_id)
    students = _filter_gaokao_students(students, track, lang)

    for r in students:
        r["_total_score"] = calc_total_score(r, exam_type="gaokao")

    # Group by combo
    combo_map: dict[str, list[dict]] = defaultdict(list)
    for r in students:
        combo = r.get("combo") or "未知"
        combo_map[combo].append(r)

    combo_results = []
    for combo_name in sorted(combo_map.keys()):
        combo_students = combo_map[combo_name]
        stats = calc_pass_stats(combo_students, lines, exam_type="gaokao")
        combo_results.append({
            "combo": combo_name,
            "count": len(combo_students),
            "tekong": stats.get("tekong", {}),
            "benke": stats.get("benke", {}),
            "zhuanke": stats.get("zhuanke", {}),
        })

    return {
        "track": track,
        "language": lang,
        "combos": combo_results,
    }


@router.get("/exams/{exam_id}/pass-rates/category")
async def pass_rates_by_category(
    exam_id: int,
    track: str = Query("全部"),
    lang: str = Query("全部"),
):
    """Pass-rate statistics grouped by 考生类别, organized into 普通类/术科类 sections."""
    students, lines = await _fetch_exam_students_and_lines(exam_id)
    students = _filter_gaokao_students(students, track, lang)

    for r in students:
        r["_total_score"] = calc_total_score(r, exam_type="gaokao")

    # Group by individual category
    cat_map: dict[str, list[dict]] = defaultdict(list)
    for r in students:
        cat = r.get("category") or "未知"
        cat_map[cat].append(r)

    # Build 普通类 and 术科类 sections
    putong_categories = []
    shuke_categories = []

    for cat_name in sorted(cat_map.keys()):
        cat_students = cat_map[cat_name]
        stats = calc_pass_stats(cat_students, lines, exam_type="gaokao")
        entry = {
            "category": cat_name,
            "count": len(cat_students),
            "tekong": stats.get("tekong", {}),
            "benke": stats.get("benke", {}),
            "zhuanke": stats.get("zhuanke", {}),
        }
        if cat_name.startswith("普通"):
            putong_categories.append(entry)
        else:
            shuke_categories.append(entry)

    return {
        "track": track,
        "language": lang,
        "categories": {
            "普通类": putong_categories,
            "术科类": shuke_categories,
        },
    }


# ── In-Out (进出口) analysis ──────────────────────────────────────────


@router.get("/exams/{exam_id}/in-out")
async def in_out_analysis(
    exam_id: int,
    track_mode: str = Query("split"),
):
    """
    Entry-exit comparison (进出口对比).

    - track_mode="split": rank within 物理/历史 track separately
    - track_mode="unified": rank all students together
    """
    async with get_connection() as db:
        exam = await db.execute(
            "SELECT id FROM gaokao_exams WHERE id = ?", (exam_id,)
        )
        if await exam.fetchone() is None:
            raise HTTPException(status_code=404, detail="考试记录不存在")

        stu_cursor = await db.execute(
            "SELECT * FROM gaokao_students WHERE exam_id = ?", (exam_id,)
        )
        stu_rows = await stu_cursor.fetchall()

    students = [_row_to_dict(r) for r in stu_rows]

    # Exclude students without zhongkao score
    students = [r for r in students if r.get("score_zhongkao") is not None]
    if not students:
        return {
            "track_mode": track_mode,
            "classes": [],
        }

    # Calculate gaokao total scores
    for r in students:
        r["_total_score"] = calc_total_score(r, exam_type="gaokao")
        if r["_total_score"] is None:
            r["_total_score"] = 0

    # Assign ranks
    if track_mode == "split":
        # Separate into 物理 and 历史 tracks
        wuli_students = [
            s for s in students
            if s.get("category") in ("普通物理", "术科物理")
        ]
        lishi_students = [
            s for s in students
            if s.get("category") in ("普通历史", "术科历史")
        ]

        entry_ranks: dict[int, float] = {}
        exit_ranks: dict[int, float] = {}

        for group in (wuli_students, lishi_students):
            if group:
                entry_ranks.update(_rank_students(group, "score_zhongkao"))
                exit_ranks.update(_rank_students(group, "_total_score"))
    else:
        entry_ranks = _rank_students(students, "score_zhongkao")
        exit_ranks = _rank_students(students, "_total_score")

    # Group by class and compute per-class stats
    classes_map: dict[int, list[dict]] = defaultdict(list)
    for r in students:
        classes_map[r["class_no"]].append(r)

    class_results = []
    for class_no in sorted(classes_map.keys()):
        class_students = classes_map[class_no]
        count = len(class_students)
        entry_ranks_list = [
            entry_ranks.get(s["id"], 0) for s in class_students
        ]
        exit_ranks_list = [
            exit_ranks.get(s["id"], 0) for s in class_students
        ]

        entry_avg = sum(entry_ranks_list) / count if count > 0 else 0
        exit_avg = sum(exit_ranks_list) / count if count > 0 else 0
        rank_change = round(entry_avg - exit_avg, 2)

        improved = sum(
            1 for s in class_students
            if exit_ranks.get(s["id"], 0) < entry_ranks.get(s["id"], 0)
        )
        declined = sum(
            1 for s in class_students
            if exit_ranks.get(s["id"], 0) > entry_ranks.get(s["id"], 0)
        )

        class_results.append({
            "class_no": class_no,
            "count": count,
            "entry_avg_rank": round(entry_avg, 2),
            "exit_avg_rank": round(exit_avg, 2),
            "rank_change": rank_change,
            "improved": improved,
            "declined": declined,
        })

    return {
        "track_mode": track_mode,
        "classes": class_results,
    }


# ── Teacher statistics ───────────────────────────────────────────────


@router.get("/exams/{exam_id}/teacher-stats")
async def teacher_stats(
    exam_id: int,
    subject: str = Query("数学"),
):
    """Teacher-level statistics for a given subject in a gaokao exam."""
    entry = GAOKAO_SUBJECT_MAP.get(subject)
    if entry is None:
        subject_names = "、".join(GAOKAO_SUBJECT_MAP.keys())
        raise HTTPException(
            status_code=400,
            detail=f"不支持的科目: {subject}。支持的科目: {subject_names}",
        )

    score_field, teacher_col = entry

    async with get_connection() as db:
        exam = await db.execute(
            "SELECT id FROM gaokao_exams WHERE id = ?", (exam_id,)
        )
        if await exam.fetchone() is None:
            raise HTTPException(status_code=404, detail="考试记录不存在")

        # Fetch teacher assignments
        ta_cursor = await db.execute(
            "SELECT * FROM teacher_assignments WHERE exam_type = 'gaokao' AND exam_id = ?",
            (exam_id,),
        )
        ta_rows = await ta_cursor.fetchall()

        # Fetch students
        stu_cursor = await db.execute(
            "SELECT * FROM gaokao_students WHERE exam_id = ?", (exam_id,)
        )
        stu_rows = await stu_cursor.fetchall()

    teacher_records = [_row_to_dict(r) for r in ta_rows]
    student_records = [_row_to_dict(r) for r in stu_rows]

    # For 英语/日语: filter students by language to match the teacher
    if subject in ("英语", "日语"):
        student_records = [
            r for r in student_records if r.get("language") == subject
        ]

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


# ── Export ───────────────────────────────────────────────────────────


@router.get("/exams/{exam_id}/export")
async def export(
    exam_id: int,
    track: str = Query("全部"),
    lang: str = Query("全部"),
):
    """Generate and return a gaokao Excel analysis report."""
    async with get_connection() as db:
        exam = await db.execute(
            "SELECT * FROM gaokao_exams WHERE id = ?", (exam_id,)
        )
        exam_row = await exam.fetchone()
        if exam_row is None:
            raise HTTPException(status_code=404, detail="考试记录不存在")

        stu_cursor = await db.execute(
            "SELECT * FROM gaokao_students WHERE exam_id = ?", (exam_id,)
        )
        stu_rows = await stu_cursor.fetchall()

        lines_cursor = await db.execute(
            "SELECT * FROM score_lines WHERE exam_type = 'gaokao' AND exam_id = ?",
            (exam_id,),
        )
        line_rows = await lines_cursor.fetchall()

        ta_cursor = await db.execute(
            "SELECT * FROM teacher_assignments WHERE exam_type = 'gaokao' AND exam_id = ?",
            (exam_id,),
        )
        ta_rows = await ta_cursor.fetchall()

    students = [_row_to_dict(r) for r in stu_rows]
    students = _filter_gaokao_students(students, track, lang)
    lines = [_row_to_dict(r) for r in line_rows]
    teacher_records = [_row_to_dict(r) for r in ta_rows]

    # ── Compute pass rates per class ──
    for r in students:
        r["_total_score"] = calc_total_score(r, exam_type="gaokao")

    classes_map: dict[int, list[dict]] = defaultdict(list)
    for r in students:
        classes_map[r["class_no"]].append(r)

    pass_classes = []
    for class_no in sorted(classes_map.keys()):
        class_students = classes_map[class_no]
        stats = calc_pass_stats(class_students, lines, exam_type="gaokao")
        pass_classes.append({
            "class_no": class_no,
            "count": len(class_students),
            "tekong": stats.get("tekong", {}),
            "benke": stats.get("benke", {}),
            "zhuanke": stats.get("zhuanke", {}),
        })

    pass_rates_data = {"classes": pass_classes}

    # ── Compute in-out comparisons (split mode) ──
    in_out_students = [s for s in students if s.get("score_zhongkao") is not None]
    in_out_data = None
    if in_out_students:
        wuli = [s for s in in_out_students if s.get("category") in ("普通物理", "术科物理")]
        lishi = [s for s in in_out_students if s.get("category") in ("普通历史", "术科历史")]

        entry_ranks: dict[int, float] = {}
        exit_ranks: dict[int, float] = {}
        for group in (wuli, lishi):
            if group:
                entry_ranks.update(_rank_students(group, "score_zhongkao"))
                exit_ranks.update(_rank_students(group, "_total_score"))

        io_map: dict[int, list[dict]] = defaultdict(list)
        for s in in_out_students:
            io_map[s["class_no"]].append(s)

        comparisons = []
        for class_no in sorted(io_map.keys()):
            cls_stu = io_map[class_no]
            cnt = len(cls_stu)
            e_list = [entry_ranks.get(s["id"], 0) for s in cls_stu]
            x_list = [exit_ranks.get(s["id"], 0) for s in cls_stu]
            e_avg = sum(e_list) / cnt if cnt > 0 else 0
            x_avg = sum(x_list) / cnt if cnt > 0 else 0
            comparisons.append({
                "班级": class_no,
                "人数": cnt,
                "入口均排": round(e_avg, 2),
                "出口均排": round(x_avg, 2),
                "排名变化": round(e_avg - x_avg, 2),
                "进步人数": sum(1 for s in cls_stu if exit_ranks.get(s["id"], 0) < entry_ranks.get(s["id"], 0)),
                "退步人数": sum(1 for s in cls_stu if exit_ranks.get(s["id"], 0) > entry_ranks.get(s["id"], 0)),
            })

        in_out_data = {"comparisons": comparisons}

    # ── Compute teacher stats (数学 by default) ──
    teacher_data = None
    if teacher_records:
        math_field = _resolve_gaokao_score_field("数学")
        math_teacher_col = _resolve_gaokao_teacher_column("数学")
        if math_field and math_teacher_col:
            cls_stu: dict[int, list[dict]] = defaultdict(list)
            for r in students:
                cls_stu[r["class_no"]].append(r)

            cls_teacher: dict[int, str] = {}
            for tr in teacher_records:
                tn = tr.get(math_teacher_col)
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
            for tn, t_classes in tch_data.items():
                total_sum = sum(c["avg"] * c["count"] for c in t_classes)
                total_cnt = sum(c["count"] for c in t_classes)
                entries.append({
                    "rank": 0,
                    "name": tn,
                    "classes": [c["class_no"] for c in t_classes],
                    "avg_per_class": [c["avg"] for c in t_classes],
                    "weighted_avg": round(total_sum / total_cnt, 2) if total_cnt > 0 else 0.0,
                    "total_students": total_cnt,
                })
            entries.sort(key=lambda e: e["weighted_avg"], reverse=True)
            for i, e in enumerate(entries):
                e["rank"] = i + 1

            teacher_data = {"entries": entries}

    # Generate Excel
    output = export_gaokao_report(
        pass_rates=pass_rates_data,
        in_out=in_out_data,
        teacher_stats=teacher_data,
    )

    raw_filename = f"{exam_row['cohort_year']}届高考_分析报告.xlsx"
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


# ── Trend analysis ───────────────────────────────────────────────────


@router.get("/trend")
async def trend(
    cohorts: str = Query(""),
    metrics: str = Query(""),
):
    """
    Trend analysis across multiple cohort years.

    Query params:
    - cohorts: comma-separated cohort years, e.g. "2023,2024,2025"
    - metrics: comma-separated metric names, e.g. "student_count,tekong_rate"
    """
    cohort_list = [c.strip() for c in cohorts.split(",") if c.strip()]
    metric_list = [m.strip() for m in metrics.split(",") if m.strip()]

    if not cohort_list:
        return {"cohorts": [], "metrics": [], "data": []}

    # Default metrics if none specified
    if not metric_list:
        metric_list = ["student_count", "tekong_rate", "benke_rate", "zhuanke_rate"]

    trend_data = []

    async with get_connection() as db:
        for cohort_year in cohort_list:
            cursor = await db.execute(
                "SELECT * FROM gaokao_exams WHERE cohort_year = ? ORDER BY import_time DESC LIMIT 1",
                (cohort_year,),
            )
            exam = await cursor.fetchone()
            if exam is None:
                continue

            exam_id = exam["id"]

            # Fetch students
            stu_cursor = await db.execute(
                "SELECT * FROM gaokao_students WHERE exam_id = ?", (exam_id,)
            )
            stu_rows = await stu_cursor.fetchall()

            # Fetch score lines
            lines_cursor = await db.execute(
                "SELECT * FROM score_lines WHERE exam_type = 'gaokao' AND exam_id = ?",
                (exam_id,),
            )
            line_rows = await lines_cursor.fetchall()

            students = [_row_to_dict(r) for r in stu_rows]
            lines = [_row_to_dict(r) for r in line_rows]

            # Calculate total scores
            for r in students:
                r["_total_score"] = calc_total_score(r, exam_type="gaokao")

            # Compute overall pass rates (all students)
            overall_stats = calc_pass_stats(students, lines, exam_type="gaokao")

            # Compute pass rates by track
            wuli_students = [s for s in students if s.get("category") in ("普通物理", "术科物理")]
            lishi_students = [s for s in students if s.get("category") in ("普通历史", "术科历史")]

            wuli_stats = calc_pass_stats(wuli_students, lines, exam_type="gaokao") if wuli_students else {}
            lishi_stats = calc_pass_stats(lishi_students, lines, exam_type="gaokao") if lishi_students else {}

            entry = {"cohort_year": cohort_year}

            for metric in metric_list:
                if metric == "student_count":
                    entry[metric] = len(students)
                elif metric == "tekong_rate":
                    entry[metric] = overall_stats.get("tekong", {}).get("rate", 0)
                elif metric == "benke_rate":
                    entry[metric] = overall_stats.get("benke", {}).get("rate", 0)
                elif metric == "zhuanke_rate":
                    entry[metric] = overall_stats.get("zhuanke", {}).get("rate", 0)
                elif metric == "tekong_rate_wuli":
                    entry[metric] = wuli_stats.get("tekong", {}).get("rate", 0)
                elif metric == "benke_rate_wuli":
                    entry[metric] = wuli_stats.get("benke", {}).get("rate", 0)
                elif metric == "zhuanke_rate_wuli":
                    entry[metric] = wuli_stats.get("zhuanke", {}).get("rate", 0)
                elif metric == "tekong_rate_lishi":
                    entry[metric] = lishi_stats.get("tekong", {}).get("rate", 0)
                elif metric == "benke_rate_lishi":
                    entry[metric] = lishi_stats.get("benke", {}).get("rate", 0)
                elif metric == "zhuanke_rate_lishi":
                    entry[metric] = lishi_stats.get("zhuanke", {}).get("rate", 0)

            trend_data.append(entry)

    return {
        "cohorts": cohort_list,
        "metrics": metric_list,
        "data": trend_data,
    }
