"""
Pydantic models for request and response validation in GradeLens API.
"""

from typing import Optional
from pydantic import BaseModel, Field, field_validator


# ── Request models ──────────────────────────────────────────────


class SchoolExamCreate(BaseModel):
    """Payload for creating a school-level exam."""
    academic_year: str
    semester: str
    grade: str
    exam_type: str
    baseline_exam_id: Optional[int] = None
    enable_progress: bool = False
    enable_lines: bool = True
    score_mode: str = "assigned"


class ScoreLineItem(BaseModel):
    """A single score-line row for one category."""
    category: str
    te_kong_xian: Optional[float] = None
    benke_culture: Optional[float] = None
    benke_art: Optional[float] = None
    zhuanke_culture: Optional[float] = None
    zhuanke_art: Optional[float] = None


class GaokaoExamCreate(BaseModel):
    """Payload for creating a Gaokao exam record."""
    cohort_year: str


class GaokaoScoreLines(BaseModel):
    """Score lines attached to a Gaokao exam."""
    lines: list[ScoreLineItem]


# ── Response models ─────────────────────────────────────────────


class SchoolExamResponse(BaseModel):
    """School exam summary returned to the frontend."""
    id: int
    exam_name: str
    academic_year: str
    semester: str
    grade: str
    exam_type: str
    student_count: int
    class_count: int
    has_score_lines: bool
    has_progress: bool
    import_time: str

    @field_validator('has_score_lines', 'has_progress', mode='before')
    @classmethod
    def coerce_bool(cls, v):
        return bool(v) if v is not None else False

    model_config = {"from_attributes": True}


class GaokaoExamResponse(BaseModel):
    """Gaokao exam summary returned to the frontend."""
    id: int
    cohort_year: str
    student_count: int
    class_count: int
    import_time: str

    model_config = {"from_attributes": True}
