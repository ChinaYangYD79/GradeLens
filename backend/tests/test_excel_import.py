import pytest
import pandas as pd
import io
from services.excel_import import parse_school_excel, parse_gaokao_excel, parse_teacher_excel

SAMPLE_SCHOOL_CSV = (
    "班级,姓名,考生类别,首选科目,语种,选科组合,语文,数学,英语,日语,物理,历史,"
    "化学原始分,化学赋分,生物原始分,生物赋分,政治原始分,政治赋分,地理原始分,地理赋分\n"
    "1,张三,普通物理,物理,英语,物化生,118,125,132,,88,,78,85,82,88,,,,\n"
    "1,李四,普通物理,物理,日语,物化地,105,92,,110,78,,68,72,,,,,75,80\n"
)

SAMPLE_GAOKAO_CSV = (
    "班级,姓名,考生类别,首选科目,选科组合,语种,语文,数学,外语,物理,历史,"
    "化学,生物,政治,地理,术科成绩,中考总分\n"
    "1,小明,普通物理,物理,物化生,英语,120,130,135,92,,88,85,,,,580\n"
    "2,小红,体育类,物理,物生政,英语,105,110,98,72,,,78,72,,245,520\n"
)

SAMPLE_TEACHER_CSV = (
    "班级,班级类型,班主任,语文,数学,英语,日语,物理,历史,政治,地理,化学,生物\n"
    "1,文化班,张老师,李老师,王老师,赵老师,,,,,,\n"
)


def test_parse_school_excel():
    df = pd.read_csv(io.StringIO(SAMPLE_SCHOOL_CSV))
    result = parse_school_excel(df)
    assert len(result) == 2

    # Student 1: English track
    assert result[0]["name"] == "张三"
    assert result[0]["class_no"] == 1
    assert result[0]["language"] == "英语"
    assert result[0]["score_english"] == 132
    assert result[0]["score_japanese"] is None
    assert result[0]["score_physics"] == 88
    assert result[0]["score_history"] is None  # 物理生无历史
    assert result[0]["score_chem_raw"] == 78
    assert result[0]["score_chem_assigned"] == 85

    # Student 2: Japanese track
    assert result[1]["name"] == "李四"
    assert result[1]["language"] == "日语"
    assert result[1]["score_english"] is None
    assert result[1]["score_japanese"] == 110
    # 四选二中未选的科目应为None
    assert result[1]["score_bio_raw"] is None
    assert result[1]["score_pol_raw"] is None
    # 选了地理
    assert result[1]["score_geo_raw"] == 75
    assert result[1]["score_geo_assigned"] == 80


def test_parse_gaokao_excel():
    df = pd.read_csv(io.StringIO(SAMPLE_GAOKAO_CSV))
    result = parse_gaokao_excel(df)
    assert len(result) == 2

    assert result[0]["name"] == "小明"
    assert result[0]["category"] == "普通物理"
    assert result[0]["score_foreign"] == 135
    assert result[0]["score_art"] is None  # 普通类无术科
    assert result[0]["score_zhongkao"] == 580

    assert result[1]["name"] == "小红"
    assert result[1]["category"] == "体育类"
    assert result[1]["score_art"] == 245
    assert result[1]["score_zhongkao"] == 520


def test_parse_teacher_excel():
    df = pd.read_csv(io.StringIO(SAMPLE_TEACHER_CSV))
    result = parse_teacher_excel(df)
    assert len(result) == 1
    assert result[0]["class_no"] == 1
    assert result[0]["class_type"] == "文化班"
    assert result[0]["head_teacher"] == "张老师"
    assert result[0]["teacher_yuwen"] == "李老师"
    assert result[0]["teacher_math"] == "王老师"
    assert result[0]["teacher_english"] == "赵老师"
