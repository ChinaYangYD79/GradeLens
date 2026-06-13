import pytest
from services.excel_export import export_school_report, export_gaokao_report


def test_export_school_report_minimal():
    overview = {"考生人数": 486, "总分均分": 585.3, "最高分": 692, "最低分": 389}
    avg_scores = {
        "classes": [
            {
                "rank": 1,
                "class_no": 1,
                "count": 52,
                "total_avg": 598.5,
                "yuwen": 112.3,
                "math": 125.1,
            },
            {
                "rank": 2,
                "class_no": 3,
                "count": 50,
                "total_avg": 592.1,
                "yuwen": 110.8,
                "math": 122.3,
            },
        ],
        "grade_avg": {"_total_score": 585.3, "yuwen": 109.5, "math": 120.8},
    }
    output = export_school_report(overview=overview, avg_scores=avg_scores)
    assert output is not None
    data = output.read()
    assert len(data) > 100  # Should produce real Excel content


def test_export_gaokao_report_minimal():
    pass_rates = {
        "classes": [
            {
                "class_no": 1,
                "count": 48,
                "te_kong": {"passed": 35, "total": 48, "rate": 72.9},
            }
        ]
    }
    output = export_gaokao_report(pass_rates=pass_rates)
    assert output is not None
    data = output.read()
    assert len(data) > 100


def test_export_handles_none_sections():
    """Sections that are None should be skipped (no crash)."""
    output = export_school_report(
        overview={"test": 1}, progress=None, deviation=None, teacher_stats=None
    )
    assert output is not None


def test_export_school_report_all_sheets():
    """All sections provided should produce a workbook with multiple sheets."""
    overview = {"考生人数": 100, "总分均分": 500.0}
    avg_scores = {
        "classes": [
            {"rank": 1, "class_no": 1, "count": 50, "total_avg": 510.0},
        ],
        "grade_avg": {"_total_score": 500.0},
    }
    segments = {"pass_rates": {"特控": {"passed": 30, "total": 100, "rate": 30.0}}}
    progress = {
        "headers": ["姓名", "班级", "本次总分"],
        "students": [
            {"姓名": "张三", "班级": 1, "本次总分": 650},
            {"姓名": "李四", "班级": 2, "本次总分": 580},
        ],
    }
    deviation = {"warnings": []}
    teacher_stats = {
        "entries": [
            {"教师": "王老师", "科目": "语文", "均分": 110.5, "人数": 52},
        ]
    }

    output = export_school_report(
        overview=overview,
        avg_scores=avg_scores,
        segments=segments,
        progress=progress,
        deviation=deviation,
        teacher_stats=teacher_stats,
    )
    data = output.read()
    assert len(data) > 500  # More content with all sheets


def test_export_gaokao_report_all_sheets():
    """All gaokao sheets provided."""
    pass_rates = {
        "classes": [
            {
                "class_no": 1,
                "count": 48,
                "te_kong": {"passed": 20, "total": 48, "rate": 41.7},
                "benke": {"passed": 40, "total": 48, "rate": 83.3},
                "zhuanke": {"passed": 47, "total": 48, "rate": 97.9},
            },
        ]
    }
    in_out = {
        "comparisons": [
            {"班级": 1, "中考均分": 580, "高考均分": 560, "差值": -20},
        ]
    }
    teacher_stats = {
        "entries": [
            {"教师": "李老师", "科目": "数学", "均分": 125.0, "人数": 48},
        ]
    }

    output = export_gaokao_report(
        pass_rates=pass_rates, in_out=in_out, teacher_stats=teacher_stats
    )
    data = output.read()
    assert len(data) > 500


def test_empty_classes_renders_placeholder():
    """All empty data dicts should still produce valid output."""
    output = export_school_report(
        overview={},
        avg_scores={"classes": [], "grade_avg": {}},
        segments={"pass_rates": {}},
        progress={"students": []},
        deviation={"warnings": []},
        teacher_stats={"entries": []},
    )
    data = output.read()
    assert len(data) > 100


def test_gaokao_empty_classes():
    output = export_gaokao_report(
        pass_rates={"classes": []},
        in_out={"comparisons": []},
        teacher_stats={"entries": []},
    )
    data = output.read()
    assert len(data) > 100


def test_segments_with_no_pass_rates():
    """Segments with no pass_rates key should not crash."""
    output = export_school_report(segments={"pass_rates": None})
    data = output.read()
    assert len(data) > 50


def test_deviation_with_data():
    """Deviation sheet with actual warning data."""
    deviation = {
        "warnings": [
            {"student_idx": 0, "subject": "数学", "z_score": -2.5, "mean_z": -0.17, "diff": 2.33},
            {"student_idx": 5, "subject": "英语", "z_score": -1.8, "mean_z": 0.2, "diff": 2.0},
        ]
    }
    output = export_school_report(deviation=deviation)
    data = output.read()
    assert len(data) > 100


def test_progress_with_data():
    """Progress sheet with actual data."""
    progress = {
        "headers": ["姓名", "班级", "上次总分", "本次总分", "进退步名次"],
        "students": [
            {"姓名": "赵六", "班级": 1, "上次总分": 600, "本次总分": 630, "进退步名次": 15},
            {"姓名": "孙七", "班级": 1, "上次总分": 610, "本次总分": 590, "进退步名次": -20},
        ],
    }
    output = export_school_report(progress=progress)
    data = output.read()
    assert len(data) > 100


def test_gaokao_in_out_with_data():
    """Gaokao in-out sheet with comparison data."""
    in_out = {
        "comparisons": [
            {"班级": 1, "中考均分": 580, "高考均分": 560, "差值": -20},
            {"班级": 2, "中考均分": 570, "高考均分": 575, "差值": 5},
        ]
    }
    output = export_gaokao_report(in_out=in_out)
    data = output.read()
    assert len(data) > 100
