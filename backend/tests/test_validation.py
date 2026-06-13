import pytest
from services.validation import validate_school_records, validate_gaokao_records


def test_detect_missing_scores():
    records = [
        {"class_no": 1, "name": "张三", "category": "普通物理",
         "score_yuwen": 118, "score_math": None, "score_english": 132},
        {"class_no": 1, "name": "李四", "category": "普通物理",
         "score_yuwen": 105, "score_math": 92, "score_english": 110},
    ]
    issues = validate_school_records(records)
    missing = [i for i in issues if i["type"] == "missing"]
    assert len(missing) == 1
    assert "张三" in missing[0]["message"]
    assert "math" in missing[0]["message"]


def test_detect_out_of_range():
    records = [
        {"class_no": 1, "name": "王五", "category": "普通物理",
         "score_yuwen": 200, "score_math": 100},
    ]
    issues = validate_school_records(records)
    abnormal = [i for i in issues if i["type"] == "abnormal"]
    assert len(abnormal) == 1
    assert "王五" in abnormal[0]["message"]


def test_no_issues_for_valid_records():
    records = [
        {"class_no": 1, "name": "正常", "category": "普通物理",
         "score_yuwen": 120, "score_math": 115, "score_english": 130},
    ]
    issues = validate_school_records(records)
    assert len(issues) == 0


def test_gaokao_validation():
    records = [
        {"class_no": 1, "name": "小明", "category": "普通物理",
         "score_yuwen": 120, "score_math": 130, "score_foreign": 135,
         "score_physics": 92, "score_art": 350},  # art max is 300
    ]
    issues = validate_gaokao_records(records)
    assert len(issues) == 1
    assert "art=350" in issues[0]["message"]
