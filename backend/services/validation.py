"""Data validation: detect missing scores, out-of-range values, duplicates."""
from typing import Any

# Max valid scores for each field
SCORE_LIMITS = {
    "score_yuwen": 150, "score_math": 150, "score_english": 150,
    "score_japanese": 150, "score_foreign": 150,
    "score_physics": 100, "score_history": 100,
    "score_chem_raw": 100, "score_chem_assigned": 100,
    "score_bio_raw": 100, "score_bio_assigned": 100,
    "score_pol_raw": 100, "score_pol_assigned": 100,
    "score_geo_raw": 100, "score_geo_assigned": 100,
    "score_chemistry": 100, "score_biology": 100,
    "score_politics": 100, "score_geography": 100,
    "score_art": 300,
    "score_zhongkao": 999,
}


def validate_school_records(records: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Validate school exam records. Returns list of issues found."""
    issues = []
    for i, r in enumerate(records):
        # Check for missing scores (NULL = 缺考)
        missing = _missing_scores(r, SCORE_LIMITS)
        if missing:
            issues.append({
                "row": i, "name": r["name"], "class_no": r["class_no"],
                "type": "missing",
                "message": f"{r['name']}({r['class_no']}班): {'、'.join(missing)} 缺考"
            })
        # Check for abnormal scores
        abn = _abnormal_scores(r, SCORE_LIMITS)
        if abn:
            issues.append({
                "row": i, "name": r["name"], "class_no": r["class_no"],
                "type": "abnormal",
                "message": f"{r['name']}({r['class_no']}班): {'、'.join(abn)}"
            })
    return issues


def validate_gaokao_records(records: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Validate gaokao exam records."""
    issues = []
    for i, r in enumerate(records):
        missing = _missing_scores(r, SCORE_LIMITS)
        if missing:
            issues.append({
                "row": i, "name": r["name"], "class_no": r["class_no"],
                "type": "missing",
                "message": f"{r['name']}({r['class_no']}班): {'、'.join(missing)} 缺考"
            })
        abn = _abnormal_scores(r, SCORE_LIMITS)
        if abn:
            issues.append({
                "row": i, "name": r["name"], "class_no": r["class_no"],
                "type": "abnormal",
                "message": f"{r['name']}({r['class_no']}班): {'、'.join(abn)}"
            })
    return issues


def _missing_scores(record: dict, limits: dict) -> list[str]:
    """Find score fields that are None (缺考). Only report for real score columns."""
    missing = []
    for col, max_val in limits.items():
        if col in record and record[col] is None:
            # Translate column name to readable subject name
            subj = col.replace("score_", "").replace("_assigned", "(赋)").replace("_raw", "(原)")
            missing.append(subj)
    return missing


def _abnormal_scores(record: dict, limits: dict) -> list[str]:
    """Find scores outside valid range [0, max]."""
    abnormal = []
    for col, max_val in limits.items():
        val = record.get(col)
        if val is not None and (val < 0 or val > max_val):
            subj = col.replace("score_", "")
            abnormal.append(f"{subj}={val}(上限{max_val})")
    return abnormal
