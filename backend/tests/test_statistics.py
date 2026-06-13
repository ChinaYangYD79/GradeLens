import pytest
from services.statistics import (
    calc_subject_avg,
    calc_std_dev,
    calc_z_scores,
    calc_total_score,
    calc_pass_stats,
    detect_deviation,
)


# ── calc_subject_avg ────────────────────────────────────────────────


class TestSubjectAvg:
    def test_basic(self):
        records = [
            {"score_yuwen": 100},
            {"score_yuwen": 110},
            {"score_yuwen": 120},
        ]
        assert calc_subject_avg(records, "score_yuwen") == 110.0

    def test_excludes_none(self):
        records = [
            {"score_yuwen": 100},
            {"score_yuwen": None},
            {"score_yuwen": 120},
        ]
        assert calc_subject_avg(records, "score_yuwen") == 110.0

    def test_all_none(self):
        assert calc_subject_avg([{"score_yuwen": None}], "score_yuwen") is None

    def test_empty_list(self):
        assert calc_subject_avg([], "score_yuwen") is None

    def test_mixed_types_ints_and_floats(self):
        records = [
            {"s": 90}, {"s": 95.5}, {"s": 100}
        ]
        assert calc_subject_avg(records, "s") == pytest.approx(95.166, abs=0.01)


# ── calc_std_dev ────────────────────────────────────────────────────


class TestStdDev:
    def test_basic(self):
        records = [{"s": 100}, {"s": 120}]
        assert calc_std_dev(records, "s", 110.0) == 10.0

    def test_single_value(self):
        assert calc_std_dev([{"s": 100}], "s", 100.0) == 0.0

    def test_excludes_none(self):
        records = [{"s": 100}, {"s": None}, {"s": 120}]
        avg = calc_subject_avg(records, "s")
        assert calc_std_dev(records, "s", avg) == 10.0

    def test_empty_records(self):
        assert calc_std_dev([], "s", 0.0) == 0.0

    def test_all_none(self):
        assert calc_std_dev([{"s": None}, {"s": None}], "s", 0.0) == 0.0

    def test_three_values(self):
        records = [{"s": 80}, {"s": 100}, {"s": 120}]
        avg = 100.0
        # variance = ((80-100)^2 + 0 + (120-100)^2) / 3 = (400+0+400)/3 = 266.67
        # std = sqrt(266.67) ≈ 16.33
        assert calc_std_dev(records, "s", avg) == pytest.approx(16.3299, abs=0.01)


# ── calc_z_scores ───────────────────────────────────────────────────


class TestZScores:
    def test_basic(self):
        z = calc_z_scores([100, 110, 120, 130, 140])
        assert len(z) == 5
        assert z[0] < z[-1]
        assert abs(z[2]) < 0.5  # middle value near 0

    def test_empty(self):
        assert calc_z_scores([]) == []

    def test_single(self):
        assert calc_z_scores([100]) == [0.0]

    def test_constant(self):
        z = calc_z_scores([100, 100, 100])
        assert z == [0.0, 0.0, 0.0]

    def test_excludes_none(self):
        z = calc_z_scores([100, None, 120, None, 140])
        assert len(z) == 3
        assert z[0] < z[-1]

    def test_all_none(self):
        assert calc_z_scores([None, None]) == []

    def test_two_values(self):
        z = calc_z_scores([90, 110])
        assert len(z) == 2
        # mean=100, std=10, z[0]=-1.0, z[1]=1.0
        assert z[0] == -1.0
        assert z[1] == 1.0


# ── calc_total_score ────────────────────────────────────────────────


class TestTotalScore:
    def test_school_english_track(self):
        r = {
            "score_yuwen": 118,
            "score_math": 125,
            "score_english": 132,
            "score_japanese": None,
            "score_physics": 88,
            "score_history": None,
            "score_chem_assigned": 85,
            "score_bio_assigned": 88,
            "score_pol_assigned": None,
            "score_geo_assigned": None,
        }
        total = calc_total_score(r, "assigned", "school")
        # 118 + 125 + 132 + 88 + 88 + 85 = 636
        assert total == 636

    def test_school_japanese_track(self):
        r = {
            "score_yuwen": 105,
            "score_math": 92,
            "score_english": None,
            "score_japanese": 110,
            "score_physics": 78,
            "score_history": None,
            "score_chem_raw": None,
            "score_bio_raw": None,
            "score_pol_raw": None,
            "score_geo_raw": 75,
        }
        total = calc_total_score(r, "raw", "school")
        # 105 + 92 + 110 + 78 + 75 = 460 (only one elective)
        assert total == 460

    def test_school_raw_mode(self):
        r = {
            "score_yuwen": 100,
            "score_math": 100,
            "score_english": 100,
            "score_japanese": None,
            "score_physics": 80,
            "score_history": None,
            "score_chem_raw": 90,
            "score_bio_raw": 70,
            "score_pol_raw": None,
            "score_geo_raw": None,
        }
        total = calc_total_score(r, "raw", "school")
        # 100 + 100 + 100 + 80 + 90 + 70 = 540
        assert total == 540

    def test_gaokao(self):
        r = {
            "score_yuwen": 120,
            "score_math": 130,
            "score_foreign": 135,
            "score_physics": 92,
            "score_history": None,
            "score_chemistry": 88,
            "score_biology": 85,
            "score_politics": None,
            "score_geography": None,
        }
        total = calc_total_score(r, "assigned", "gaokao")
        # 120 + 130 + 135 + 92 + 88 + 85 = 650
        assert total == 650

    def test_gaokao_with_history(self):
        r = {
            "score_yuwen": 115,
            "score_math": 120,
            "score_foreign": 125,
            "score_physics": None,
            "score_history": 85,
            "score_chemistry": None,
            "score_biology": None,
            "score_politics": 80,
            "score_geography": 75,
        }
        total = calc_total_score(r, "assigned", "gaokao")
        # 115 + 120 + 125 + 85 + 80 + 75 = 600
        assert total == 600

    def test_gaokao_all_four_electives(self):
        r = {
            "score_yuwen": 120,
            "score_math": 130,
            "score_foreign": 135,
            "score_physics": 92,
            "score_history": None,
            "score_chemistry": 88,
            "score_biology": 85,
            "score_politics": 91,
            "score_geography": 79,
        }
        total = calc_total_score(r, "assigned", "gaokao")
        # 120 + 130 + 135 + 92 + 88 + 85 + 91 + 79 = 820? No, max 750 in real world but the function doesn't cap
        assert total == 820

    def test_top_2_electives_school(self):
        """School exam should take top 2 of 4 electives."""
        r = {
            "score_yuwen": 100,
            "score_math": 100,
            "score_english": 100,
            "score_japanese": None,
            "score_physics": 80,
            "score_history": None,
            "score_chem_assigned": 95,
            "score_bio_assigned": 85,
            "score_pol_assigned": 60,
            "score_geo_assigned": 90,
        }
        total = calc_total_score(r, "assigned", "school")
        # top 2 electives: 95 + 90 = 185
        # Total: 100 + 100 + 100 + 80 + 95 + 90 = 565
        assert total == 565

    def test_returns_none_when_all_essential_null(self):
        r = {
            "score_yuwen": None,
            "score_math": None,
            "score_english": None,
            "score_japanese": None,
            "score_physics": None,
            "score_history": None,
            "score_chem_assigned": None,
            "score_bio_assigned": None,
            "score_pol_assigned": None,
            "score_geo_assigned": None,
        }
        assert calc_total_score(r, "assigned", "school") is None


# ── calc_pass_stats ─────────────────────────────────────────────────


class TestPassStats:
    def test_basic(self):
        records = [
            {"name": "A", "category": "普通物理", "_total_score": 600, "score_art": None},
            {"name": "B", "category": "普通物理", "_total_score": 500, "score_art": None},
            {"name": "C", "category": "体育类", "_total_score": 450, "score_art": 250},
            {"name": "D", "category": "体育类", "_total_score": 400, "score_art": 200},
        ]
        lines = [
            {"category": "普通物理", "benke_culture": 430, "benke_art": None},
            {"category": "体育类", "benke_culture": 350, "benke_art": 220},
        ]
        result = calc_pass_stats(records, lines, "gaokao")
        benke = result["benke"]
        assert benke["passed"] == 3  # A, B, C pass; D fails art line
        assert benke["total"] == 4

    def test_tekong_excludes_shuke(self):
        """术科类 cannot pass 特控."""
        records = [
            {"name": "A", "category": "普通物理", "_total_score": 600, "score_art": None},
            {"name": "B", "category": "体育类", "_total_score": 600, "score_art": 300},
        ]
        lines = [
            {"category": "普通物理", "te_kong_xian": 530},
            {"category": "体育类", "te_kong_xian": 400},
        ]
        result = calc_pass_stats(records, lines, "gaokao")
        assert result["tekong"]["passed"] == 1  # only A passes
        assert result["tekong"]["total"] == 2

    def test_rate_calculation(self):
        records = [
            {"name": "A", "category": "普通物理", "_total_score": 600},
            {"name": "B", "category": "普通物理", "_total_score": 400},
        ]
        lines = [
            {"category": "普通物理", "benke_culture": 430},
        ]
        result = calc_pass_stats(records, lines, "gaokao")
        benke = result["benke"]
        assert benke["passed"] == 1
        assert benke["total"] == 2
        assert benke["rate"] == 0.5

    def test_empty_records(self):
        result = calc_pass_stats([], [], "gaokao")
        assert result["benke"]["total"] == 0
        assert result["benke"]["rate"] == 0.0

    def test_zhuanke_batch(self):
        records = [
            {"name": "A", "category": "普通物理", "_total_score": 300, "score_art": None},
            {"name": "B", "category": "普通物理", "_total_score": 250, "score_art": None},
        ]
        lines = [
            {"category": "普通物理", "zhuanke_culture": 260, "zhuanke_art": None},
        ]
        result = calc_pass_stats(records, lines, "gaokao")
        assert result["zhuanke"]["passed"] == 1  # only A passes

    def test_shuke_benke_dual_requirement(self):
        """术科类 for 本科 requires BOTH culture and art lines met."""
        records = [
            {"name": "A", "category": "体育类", "_total_score": 400, "score_art": 250},
            {"name": "B", "category": "体育类", "_total_score": 400, "score_art": 200},
        ]
        lines = [
            {"category": "体育类", "benke_culture": 350, "benke_art": 220},
        ]
        result = calc_pass_stats(records, lines, "gaokao")
        assert result["benke"]["passed"] == 1  # A passes both, B fails art
        assert result["benke"]["total"] == 2


# ── detect_deviation ────────────────────────────────────────────────


class TestDeviation:
    def test_no_deviation(self):
        z_by_subject = {
            "语文": [1.0, 0.5, -0.5],
            "数学": [1.0, 0.2, -2.0],
            "英语": [1.0, 0.3, -0.8],
        }
        results = detect_deviation(z_by_subject, threshold=1.0)
        # Student 2 mean_z = (-0.5 + -2.0 + -0.8)/3 ≈ -1.1
        # math diff: -1.1 - (-2.0) = 0.9 < 1.0 → no deviation
        assert len(results) == 0

    def test_detects_deviation(self):
        """Student 0 has a severe dip in math relative to other subjects."""
        z_by_subject = {
            "语文": [1.0, 0.5, -0.5],
            "数学": [-2.5, 0.2, -2.0],
            "英语": [1.0, 0.3, -0.8],
        }
        results = detect_deviation(z_by_subject, threshold=1.0)
        # Student 0: z = [1.0, -2.5, 1.0], mean = -0.166...
        # 数学 diff: -0.166 - (-2.5) = 2.333 > 1.0 → deviation!
        assert len(results) == 1
        assert results[0]["student_idx"] == 0
        assert results[0]["subject"] == "数学"
        assert results[0]["z_score"] == -2.5

    def test_custom_threshold(self):
        z_by_subject = {
            "语文": [1.0, 0.5],
            "数学": [0.5, -1.0],
        }
        # Student 1: z = [0.5, -1.0], mean = -0.25
        #   diff for 数学: -0.25 - (-1.0) = 0.75
        # With threshold 0.5: detected; with threshold 1.0: not detected
        assert len(detect_deviation(z_by_subject, threshold=0.5)) == 1
        assert len(detect_deviation(z_by_subject, threshold=1.0)) == 0

    def test_empty_input(self):
        assert detect_deviation({}, threshold=1.0) == []

    def test_single_subject(self):
        """With only one subject, mean_z == z_score for all students, diff=0."""
        z_by_subject = {"语文": [1.0, -1.0, 0.5]}
        results = detect_deviation(z_by_subject, threshold=0.1)
        assert len(results) == 0

    def test_result_structure(self):
        z_by_subject = {
            "语文": [1.0, -2.0],
            "数学": [0.8, -1.0],
        }
        results = detect_deviation(z_by_subject, threshold=0.5)
        for r in results:
            assert "student_idx" in r
            assert "subject" in r
            assert "z_score" in r
            assert "mean_z" in r
            assert "diff" in r
