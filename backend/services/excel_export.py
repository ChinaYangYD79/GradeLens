"""Generate analysis report Excel files using openpyxl."""
import openpyxl
from openpyxl.styles import Font, Alignment, Border, Side, PatternFill
from io import BytesIO
from typing import Any

HEADER_FONT = Font(bold=True, size=11, color="FFFFFF")
HEADER_FILL = PatternFill(start_color="4472C4", end_color="4472C4", fill_type="solid")
THIN_BORDER = Border(
    left=Side(style="thin"),
    right=Side(style="thin"),
    top=Side(style="thin"),
    bottom=Side(style="thin"),
)
TITLE_FONT = Font(bold=True, size=14)


# ── Public API ─────────────────────────────────────────────────────


def export_school_report(
    overview: dict | None = None,
    avg_scores: dict | None = None,
    segments: dict | None = None,
    progress: dict | None = None,
    deviation: dict | None = None,
    teacher_stats: dict | None = None,
) -> BytesIO:
    """Generate a multi-sheet school exam analysis report."""
    wb = openpyxl.Workbook()
    wb.remove(wb.active)  # Remove default blank sheet

    if overview:
        _write_overview_sheet(wb, overview)
    if avg_scores:
        _write_avg_scores_sheet(wb, avg_scores)
    if segments:
        _write_segments_sheet(wb, segments)
    if progress:
        _write_progress_sheet(wb, progress)
    if deviation:
        _write_deviation_sheet(wb, deviation)
    if teacher_stats:
        _write_teacher_sheet(wb, teacher_stats)

    output = BytesIO()
    wb.save(output)
    output.seek(0)
    return output


def export_gaokao_report(
    pass_rates: dict | None = None,
    in_out: dict | None = None,
    teacher_stats: dict | None = None,
) -> BytesIO:
    """Generate a multi-sheet gaokao analysis report."""
    wb = openpyxl.Workbook()
    wb.remove(wb.active)

    if pass_rates:
        _write_pass_rates_sheet(wb, pass_rates)
    if in_out:
        _write_in_out_sheet(wb, in_out)
    if teacher_stats:
        _write_teacher_sheet(wb, teacher_stats)

    output = BytesIO()
    wb.save(output)
    output.seek(0)
    return output


# ── Styling helpers ────────────────────────────────────────────────


def _style_header_row(ws, row: int, num_cols: int):
    """Apply header styling to a row."""
    for col in range(1, num_cols + 1):
        cell = ws.cell(row=row, column=col)
        cell.font = HEADER_FONT
        cell.fill = HEADER_FILL
        cell.border = THIN_BORDER
        cell.alignment = Alignment(horizontal="center", vertical="center")


def _style_data_cell(ws, row: int, col: int, value=None, center=True):
    """Write and style a data cell."""
    cell = ws.cell(row=row, column=col)
    if value is not None:
        cell.value = value
    cell.border = THIN_BORDER
    cell.alignment = Alignment(
        horizontal="center" if center else "left", vertical="center"
    )
    return cell


# ── School exam sheets ────────────────────────────────────────────


def _write_overview_sheet(wb, data: dict):
    """总览 sheet: key-value pairs of summary metrics."""
    ws = wb.create_sheet("总览")
    ws.cell(row=1, column=1, value="分析总览").font = TITLE_FONT
    row = 3
    for key, value in data.items():
        _style_data_cell(ws, row, 1, key, center=False)
        _style_data_cell(ws, row, 2, value)
        row += 1
    ws.column_dimensions["A"].width = 24
    ws.column_dimensions["B"].width = 18


def _write_avg_scores_sheet(wb, data: dict):
    """均分对比 sheet: ranked table of class average scores."""
    ws = wb.create_sheet("均分对比")
    classes = data.get("classes", [])
    if not classes:
        ws.cell(row=1, column=1, value="无数据")
        return

    # Build headers from first class entry
    sample = classes[0]
    headers = ["排名", "班级", "人数", "总分均分"]
    extra_keys = [
        k for k in sample if k not in ("rank", "class_no", "count", "total_avg")
    ]
    headers += extra_keys

    for col, h in enumerate(headers, 1):
        _style_data_cell(ws, 1, col, h)
    _style_header_row(ws, 1, len(headers))

    for i, cls in enumerate(classes, 2):
        _style_data_cell(ws, i, 1, cls.get("rank"))
        _style_data_cell(ws, i, 2, cls.get("class_no"))
        _style_data_cell(ws, i, 3, cls.get("count"))
        _style_data_cell(ws, i, 4, cls.get("total_avg"))
        for j, k in enumerate(extra_keys, 5):
            _style_data_cell(ws, i, j, cls.get(k))

    # Grade average row
    grade_avg = data.get("grade_avg", {})
    last_row = len(classes) + 3
    _style_data_cell(ws, last_row, 1, "年级均分", center=False)
    _style_data_cell(
        ws, last_row, 4, grade_avg.get("_total_score") or grade_avg.get("total_avg")
    )
    for j, k in enumerate(extra_keys, 5):
        _style_data_cell(ws, last_row, j, grade_avg.get(k))

    for col_letter in ["A", "B", "C", "D"]:
        ws.column_dimensions[col_letter].width = 12


def _write_segments_sheet(wb, data: dict):
    """分数段 sheet: pass rates + score distribution."""
    ws = wb.create_sheet("分数段")
    ws.cell(row=1, column=1, value="分数段统计").font = TITLE_FONT

    batch_info = data.get("pass_rates", {})
    row = 3
    if batch_info:
        for batch_name, stats in batch_info.items():
            _style_data_cell(ws, row, 1, f"{batch_name}上线", center=False)
            _style_data_cell(
                ws,
                row,
                2,
                f"{stats.get('passed', 0)}/{stats.get('total', 0)} "
                f"({stats.get('rate', 0):.1f}%)",
            )
            row += 1
    else:
        ws.cell(row=row, column=1, value="无数据")

    ws.column_dimensions["A"].width = 18
    ws.column_dimensions["B"].width = 24


def _write_progress_sheet(wb, data: dict):
    """进退步 sheet."""
    ws = wb.create_sheet("进退步")
    ws.cell(row=1, column=1, value="进退步分析").font = TITLE_FONT

    students = data.get("students", [])
    if not students:
        ws.cell(row=3, column=1, value="无数据")
        return

    # Headers
    headers = data.get("headers", ["姓名", "班级", "上次总分", "本次总分", "进退步名次"])
    for col, h in enumerate(headers, 1):
        _style_data_cell(ws, 3, col, h)
    _style_header_row(ws, 3, len(headers))

    for i, stu in enumerate(students, 4):
        for j, key in enumerate(headers, 1):
            _style_data_cell(ws, i, j, stu.get(key))

    for col_letter in ["A", "B", "C", "D", "E"]:
        ws.column_dimensions[col_letter].width = 14


def _write_deviation_sheet(wb, data: dict):
    """偏科预警 sheet."""
    ws = wb.create_sheet("偏科预警")
    ws.cell(row=1, column=1, value="偏科预警分析").font = TITLE_FONT

    items = data.get("warnings", [])
    if not items:
        ws.cell(row=3, column=1, value="未检测到偏科学生")
        return

    headers = ["学生索引", "科目", "Z分数", "个人均分Z", "偏差值"]
    for col, h in enumerate(headers, 1):
        _style_data_cell(ws, 3, col, h)
    _style_header_row(ws, 3, len(headers))

    for i, item in enumerate(items, 4):
        _style_data_cell(ws, i, 1, item.get("student_idx"))
        _style_data_cell(ws, i, 2, item.get("subject"))
        _style_data_cell(ws, i, 3, item.get("z_score"))
        _style_data_cell(ws, i, 4, item.get("mean_z"))
        _style_data_cell(ws, i, 5, item.get("diff"))

    for col_letter in ["A", "B", "C", "D", "E"]:
        ws.column_dimensions[col_letter].width = 14


def _write_teacher_sheet(wb, data: dict):
    """教师统计 sheet."""
    ws = wb.create_sheet("教师统计")
    ws.cell(row=1, column=1, value="教师任课均分统计").font = TITLE_FONT

    entries = data.get("entries", [])
    if not entries:
        ws.cell(row=3, column=1, value="无数据")
        return

    sample = entries[0]
    headers = [k for k in sample.keys()]

    for col, h in enumerate(headers, 1):
        _style_data_cell(ws, 3, col, h)
    _style_header_row(ws, 3, len(headers))

    for i, entry in enumerate(entries, 4):
        for j, key in enumerate(headers, 1):
            _style_data_cell(ws, i, j, entry.get(key))

    for col_idx, col_letter in enumerate(["A", "B", "C", "D", "E", "F"], 1):
        if col_idx <= len(headers):
            ws.column_dimensions[col_letter].width = 14


# ── Gaokao sheets ─────────────────────────────────────────────────


def _write_pass_rates_sheet(wb, data: dict):
    """上线率 sheet (gaokao)."""
    ws = wb.create_sheet("上线率")
    ws.cell(row=1, column=1, value="高考上线率分析").font = TITLE_FONT

    classes = data.get("classes", [])
    if not classes:
        ws.cell(row=3, column=1, value="无数据")
        return

    # Determine which batch keys are present
    sample = classes[0]
    batch_keys = [k for k in sample if k not in ("class_no", "count") and isinstance(sample.get(k), dict)]

    # Headers: 班级 | 人数 | 特控上线 | 特控率 | ... per batch
    headers = ["班级", "人数"]
    for bk in batch_keys:
        headers.append(f"{bk}上线")
        headers.append(f"{bk}率(%)")

    for col, h in enumerate(headers, 1):
        _style_data_cell(ws, 3, col, h)
    _style_header_row(ws, 3, len(headers))

    for i, cls in enumerate(classes, 4):
        _style_data_cell(ws, i, 1, cls.get("class_no"))
        _style_data_cell(ws, i, 2, cls.get("count"))
        col = 3
        for bk in batch_keys:
            batch = cls.get(bk, {})
            _style_data_cell(ws, i, col, f"{batch.get('passed', 0)}/{batch.get('total', 0)}")
            _style_data_cell(ws, i, col + 1, round(batch.get("rate", 0), 1))
            col += 2

    for col_letter in ["A", "B", "C", "D", "E", "F", "G", "H"]:
        ws.column_dimensions[col_letter].width = 14


def _write_in_out_sheet(wb, data: dict):
    """进出口对比 sheet."""
    ws = wb.create_sheet("进出口对比")
    ws.cell(row=1, column=1, value="进出口对比").font = TITLE_FONT

    comparisons = data.get("comparisons", [])
    if not comparisons:
        ws.cell(row=3, column=1, value="无数据")
        return

    sample = comparisons[0]
    headers = list(sample.keys())

    for col, h in enumerate(headers, 1):
        _style_data_cell(ws, 3, col, h)
    _style_header_row(ws, 3, len(headers))

    for i, comp in enumerate(comparisons, 4):
        for j, key in enumerate(headers, 1):
            _style_data_cell(ws, i, j, comp.get(key))

    for col_letter in ["A", "B", "C", "D", "E", "F"]:
        ws.column_dimensions[col_letter].width = 14
