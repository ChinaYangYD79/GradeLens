"""Parse uploaded Excel files into structured student records."""
import pandas as pd
from typing import Any

# Column mapping: Excel column name → database field name
SCHOOL_SCORE_COLS = {
    "语文": "score_yuwen", "数学": "score_math",
    "英语": "score_english", "日语": "score_japanese",
    "物理": "score_physics", "历史": "score_history",
    "化学原始分": "score_chem_raw", "化学赋分": "score_chem_assigned",
    "生物原始分": "score_bio_raw", "生物赋分": "score_bio_assigned",
    "政治原始分": "score_pol_raw", "政治赋分": "score_pol_assigned",
    "地理原始分": "score_geo_raw", "地理赋分": "score_geo_assigned",
}

GAOKAO_SCORE_COLS = {
    "语文": "score_yuwen", "数学": "score_math", "外语": "score_foreign",
    "物理": "score_physics", "历史": "score_history",
    "化学": "score_chemistry", "生物": "score_biology",
    "政治": "score_politics", "地理": "score_geography",
    "术科成绩": "score_art", "中考总分": "score_zhongkao",
}

TEACHER_COLS = {
    "班主任": "head_teacher", "语文": "teacher_yuwen", "数学": "teacher_math",
    "英语": "teacher_english", "日语": "teacher_japanese",
    "物理": "teacher_physics", "历史": "teacher_history",
    "政治": "teacher_politics", "地理": "teacher_geography",
    "化学": "teacher_chemistry", "生物": "teacher_biology",
}


def parse_school_excel(df: pd.DataFrame) -> list[dict[str, Any]]:
    """Parse a School Exam Excel into student records.

    Supports both old template (with 首选科目 column) and new template
    (where track is derived from 选科组合).

    Also accepts 考生类型 as an alias for 考生类别.
    """
    # Normalise column aliases
    cat_col = "考生类别" if "考生类别" in df.columns else "考生类型"

    # Validate required columns exist
    required = {"班级", "姓名", cat_col, "语种"}
    missing = required - set(df.columns)
    if missing:
        available = ", ".join(str(c) for c in df.columns)
        raise ValueError(
            f"缺少必要列: {', '.join(sorted(missing))}。"
            f"文件中的列: [{available}]"
        )

    records = []
    for _, row in df.iterrows():
        combo = _safe_str(row.get("选科组合"))
        first_choice = _safe_str(row.get("首选科目"))
        # Derive first_choice from combo if not explicitly provided
        if not first_choice and combo:
            if combo.startswith("物"):
                first_choice = "物理"
            elif combo.startswith("历"):
                first_choice = "历史"

        record = {
            "class_no": int(row["班级"]),
            "name": str(row["姓名"]),
            "category": str(row[cat_col]),
            "first_choice": first_choice,
            "language": str(row["语种"]),
            "combo": combo,
        }
        for col_name, field in SCHOOL_SCORE_COLS.items():
            val = row.get(col_name)
            record[field] = float(val) if pd.notna(val) else None
        records.append(record)
    return records


def parse_gaokao_excel(df: pd.DataFrame) -> list[dict[str, Any]]:
    """Parse a Gaokao Exam Excel into student records."""
    records = []
    for _, row in df.iterrows():
        record = {
            "class_no": int(row["班级"]),
            "name": str(row["姓名"]),
            "category": str(row["考生类别"]),
            "first_choice": str(row["首选科目"]),
            "combo": _safe_str(row.get("选科组合")),
            "language": str(row["语种"]),
        }
        for col_name, field in GAOKAO_SCORE_COLS.items():
            val = row.get(col_name)
            record[field] = float(val) if pd.notna(val) else None
        records.append(record)
    return records


def parse_teacher_excel(df: pd.DataFrame) -> list[dict[str, Any]]:
    """Parse a Teacher Assignment Excel into teacher records."""
    records = []
    for _, row in df.iterrows():
        record = {
            "class_no": int(row["班级"]),
            "class_type": _safe_str(row.get("班级类型")),
        }
        for col_name, field in TEACHER_COLS.items():
            val = row.get(col_name)
            record[field] = str(val) if pd.notna(val) else None
        records.append(record)
    return records


def _safe_str(val: Any) -> str | None:
    """Convert pandas value to string, returning None for NaN."""
    return str(val) if pd.notna(val) else None
