"""
Statistics engine for GradeLens — core computations for score analysis.

All functions handle NULL scores (缺考) by excluding them from calculations.
"""

from typing import Any


# ── Basic statistics ────────────────────────────────────────────────


def calc_subject_avg(records: list[dict[str, Any]], field: str) -> float | None:
    """Calculate mean of *field* across *records*, excluding None values.

    Returns None when no valid (non-None) values exist.
    """
    values = [r[field] for r in records if r.get(field) is not None]
    if not values:
        return None
    return sum(values) / len(values)


def calc_std_dev(
    records: list[dict[str, Any]], field: str, avg: float
) -> float:
    """Calculate population standard deviation, excluding None values.

    Returns 0.0 when fewer than 2 valid values remain.
    """
    values = [r[field] for r in records if r.get(field) is not None]
    if len(values) < 2:
        return 0.0
    variance = sum((v - avg) ** 2 for v in values) / len(values)
    return variance ** 0.5


def calc_z_scores(raw_scores: list[float | None]) -> list[float]:
    """Convert raw scores to Z-scores: Z = (X - μ) / σ.

    Edge cases:
    * Empty list          → []
    * Single value        → [0.0]
    * Zero std deviation  → all zeros
    """
    clean = [s for s in raw_scores if s is not None]
    if not clean:
        return []
    if len(clean) == 1:
        return [0.0]

    n = len(clean)
    mu = sum(clean) / n
    variance = sum((x - mu) ** 2 for x in clean) / n
    sigma = variance ** 0.5
    if sigma == 0.0:
        return [0.0] * n

    return [(x - mu) / sigma for x in clean]


# ── Total score ─────────────────────────────────────────────────────


def calc_total_score(
    record: dict[str, Any],
    score_mode: str = "assigned",
    exam_type: str = "school",
) -> int | None:
    """Calculate one student's total score (max 750).

    **School exam** (exam_type="school"):
        语文 + 数学 + non-NULL 外语 (英语 or 日语)
        + non-NULL 首选 (物理 or 历史)
        + top 2 四选二 electives (using *_assigned or *_raw suffix).

    **Gaokao exam** (exam_type="gaokao"):
        语文 + 数学 + 外语 + non-NULL 首选 (物理 or 历史)
        + ALL non-NULL subjects from {化学, 生物, 政治, 地理}.

    Returns None when essential scores are all NULL.
    """
    total = 0
    has_any = False

    # 语文
    yuwen = record.get("score_yuwen")
    if yuwen is not None:
        total += yuwen
        has_any = True

    # 数学
    math = record.get("score_math")
    if math is not None:
        total += math
        has_any = True

    if exam_type == "school":
        # 外语: 英语 or 日语 (pick non-NULL)
        eng = record.get("score_english")
        jpn = record.get("score_japanese")
        foreign = eng if eng is not None else jpn
        if foreign is not None:
            total += foreign
            has_any = True

        # 首选: 物理 or 历史 (pick non-NULL)
        phys = record.get("score_physics")
        hist = record.get("score_history")
        first_choice = phys if phys is not None else hist
        if first_choice is not None:
            total += first_choice
            has_any = True

        # 四选二 electives (top 2 descending)
        suffix = "_assigned" if score_mode == "assigned" else "_raw"
        elective_fields = [
            f"score_chem{suffix}",
            f"score_bio{suffix}",
            f"score_pol{suffix}",
            f"score_geo{suffix}",
        ]
        electives = []
        for ef in elective_fields:
            val = record.get(ef)
            if val is not None:
                electives.append(val)
        electives.sort(reverse=True)
        for v in electives[:2]:
            total += v
            has_any = True

    else:  # gaokao
        # 外语
        foreign = record.get("score_foreign")
        if foreign is not None:
            total += foreign
            has_any = True

        # 首选: 物理 or 历史
        phys = record.get("score_physics")
        hist = record.get("score_history")
        first_choice = phys if phys is not None else hist
        if first_choice is not None:
            total += first_choice
            has_any = True

        # ALL non-NULL from 化学/生物/政治/地理
        gaokao_electives = [
            "score_chemistry",
            "score_biology",
            "score_politics",
            "score_geography",
        ]
        for ef in gaokao_electives:
            val = record.get(ef)
            if val is not None:
                total += val
                has_any = True

    return total if has_any else None


# ── Pass-rate statistics ────────────────────────────────────────────


def _is_shuke(category: str) -> bool:
    """Return True if *category* is a 术科类 (sports/arts) category."""
    if not category:
        return False
    return not category.startswith("普通")


def calc_pass_stats(
    records: list[dict[str, Any]],
    lines: list[dict[str, Any]],
    exam_type: str = "gaokao",
) -> dict[str, dict[str, Any]]:
    """Calculate pass rates for 特控 / 本科 / 专科 batches.

    * For each batch, count students whose total_score ≥ the culture line
      for their category.
    * For 术科类 in gaokao: ALSO require score_art ≥ art line (双上线).
    * 术科类 cannot pass 特控.

    Returns dict like::

        {
            "tekong":  {"passed": N, "total": N, "rate": float},
            "benke":   {"passed": N, "total": N, "rate": float},
            "zhuanke": {"passed": N, "total": N, "rate": float},
        }
    """
    # Build category → line lookup
    line_map: dict[str, dict[str, Any]] = {}
    for ln in lines:
        line_map[ln["category"]] = ln

    batches = {
        "tekong":  {"culture_key": "te_kong_xian",      "art_key": None},
        "benke":   {"culture_key": "benke_culture",     "art_key": "benke_art"},
        "zhuanke": {"culture_key": "zhuanke_culture",   "art_key": "zhuanke_art"},
    }

    result: dict[str, dict[str, Any]] = {}
    for batch_name, keys in batches.items():
        passed = 0
        total = 0
        for r in records:
            total += 1
            cat = r.get("category", "")
            line = line_map.get(cat)
            if line is None:
                continue  # no line info → counted in total but not passed

            shuke = _is_shuke(cat)

            # 术科类 cannot pass 特控
            if shuke and batch_name == "tekong":
                continue

            # Get total score (pre-computed or compute it)
            ts = r.get("_total_score") or r.get("total_score")
            if ts is None:
                ts = calc_total_score(r, exam_type=exam_type)
            if ts is None:
                continue

            # Culture line
            culture_line = line.get(keys["culture_key"])
            if culture_line is None:
                continue  # no line defined for this batch

            if ts < culture_line:
                continue

            # 术科类: also check art line
            if shuke and keys["art_key"]:
                art_line = line.get(keys["art_key"])
                if art_line is not None:
                    art_score = r.get("score_art")
                    if art_score is None or art_score < art_line:
                        continue

            passed += 1

        rate = (passed / total) if total > 0 else 0.0
        result[batch_name] = {"passed": passed, "total": total, "rate": rate}

    return result


# ── Subject deviation detection ─────────────────────────────────────


def detect_deviation(
    z_by_subject: dict[str, list[float]],
    threshold: float = 1.0,
) -> list[dict[str, Any]]:
    """Detect subject deviation — where a student's Z-score is more than
    *threshold* below their mean Z across all subjects.

    Parameters
    ----------
    z_by_subject:
        Dict mapping subject name → list of Z-scores (one per student).
        All lists must have the same length.
    threshold:
        Minimum difference (mean_z - z_score) to flag as deviation.

    Returns
    -------
    list of dicts with keys: student_idx, subject, z_score, mean_z, diff.
    """
    subjects = list(z_by_subject.keys())
    if not subjects:
        return []

    # Determine number of students from the first subject list
    first_key = subjects[0]
    n_students = len(z_by_subject[first_key])
    if n_students == 0:
        return []

    results: list[dict[str, Any]] = []
    for i in range(n_students):
        # Collect this student's Z-scores across all subjects
        student_zs = []
        student_subjects = []
        for subj in subjects:
            z_list = z_by_subject[subj]
            if i < len(z_list):
                student_zs.append(z_list[i])
                student_subjects.append(subj)

        if not student_zs:
            continue

        mean_z = sum(student_zs) / len(student_zs)

        for subj, z in zip(student_subjects, student_zs):
            diff = mean_z - z
            if diff > threshold:
                results.append({
                    "student_idx": i,
                    "subject": subj,
                    "z_score": z,
                    "mean_z": mean_z,
                    "diff": diff,
                })

    return results
