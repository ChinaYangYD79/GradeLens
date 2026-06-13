# GradeLens 实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 构建 GradeLens 成绩透视工具 — 面向高中教学主任的单用户本地成绩分析应用

**Architecture:** React + Ant Design 前端由 FastAPI 托管静态文件，pandas/openpyxl 处理 Excel 导入导出，SQLite 存储数据。bat 脚本一键启动 uvicorn → 浏览器访问 localhost:8000

**Tech Stack:** Python 3.11+ · FastAPI · SQLite · pandas · openpyxl · React 18 · TypeScript · Ant Design 5 · ECharts · Vite

---

## Phase 1: 项目脚手架

### Task 1.1: 创建后端项目结构

**Files:**
- Create: `backend/main.py`
- Create: `backend/database.py`
- Create: `backend/models.py`
- Create: `backend/requirements.txt`
- Create: `backend/templates/` (5 个 Excel 模板文件)
- Create: `start.bat`

- [ ] **Step 1: 创建 requirements.txt**

```txt
fastapi==0.115.0
uvicorn[standard]==0.30.0
pandas==2.2.0
openpyxl==3.1.0
python-multipart==0.0.9
aiosqlite==0.20.0
```

- [ ] **Step 2: 创建 database.py — SQLite 连接与建表**

```python
"""SQLite database setup — single-user, zero-config."""
import sqlite3
import os

DB_PATH = os.path.join(os.path.dirname(__file__), "gradelens.db")


def get_db() -> sqlite3.Connection:
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode=WAL")
    conn.execute("PRAGMA foreign_keys=ON")
    return conn


def init_db():
    """Create all tables if they don't exist."""
    conn = get_db()
    conn.executescript("""
        CREATE TABLE IF NOT EXISTS school_exams (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            exam_name TEXT NOT NULL,
            academic_year TEXT NOT NULL,
            semester TEXT NOT NULL,
            grade TEXT NOT NULL,
            exam_type TEXT NOT NULL,
            baseline_exam_id INTEGER,
            score_mode TEXT DEFAULT 'assigned',
            student_count INTEGER DEFAULT 0,
            class_count INTEGER DEFAULT 0,
            has_score_lines INTEGER DEFAULT 1,
            has_progress INTEGER DEFAULT 0,
            import_time TEXT NOT NULL DEFAULT (datetime('now','localtime')),
            FOREIGN KEY (baseline_exam_id) REFERENCES school_exams(id) ON DELETE SET NULL
        );

        CREATE TABLE IF NOT EXISTS school_students (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            exam_id INTEGER NOT NULL,
            class_no INTEGER NOT NULL,
            name TEXT NOT NULL,
            category TEXT NOT NULL,
            first_choice TEXT,
            language TEXT NOT NULL,
            combo TEXT,
            score_yuwen REAL,
            score_math REAL,
            score_english REAL,
            score_japanese REAL,
            score_physics REAL,
            score_history REAL,
            score_chem_raw REAL, score_chem_assigned REAL,
            score_bio_raw REAL,  score_bio_assigned REAL,
            score_pol_raw REAL,  score_pol_assigned REAL,
            score_geo_raw REAL,  score_geo_assigned REAL,
            FOREIGN KEY (exam_id) REFERENCES school_exams(id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS gaokao_exams (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            cohort_year TEXT NOT NULL,
            student_count INTEGER DEFAULT 0,
            class_count INTEGER DEFAULT 0,
            import_time TEXT NOT NULL DEFAULT (datetime('now','localtime'))
        );

        CREATE TABLE IF NOT EXISTS gaokao_students (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            exam_id INTEGER NOT NULL,
            class_no INTEGER NOT NULL,
            name TEXT NOT NULL,
            category TEXT NOT NULL,
            first_choice TEXT NOT NULL,
            combo TEXT,
            language TEXT NOT NULL,
            score_yuwen REAL,
            score_math REAL,
            score_foreign REAL,
            score_physics REAL,
            score_history REAL,
            score_chemistry REAL,
            score_biology REAL,
            score_politics REAL,
            score_geography REAL,
            score_art REAL,
            score_zhongkao REAL,
            FOREIGN KEY (exam_id) REFERENCES gaokao_exams(id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS score_lines (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            exam_type TEXT NOT NULL,
            exam_id INTEGER NOT NULL,
            category TEXT NOT NULL,
            te_kong_xian REAL,
            benke_culture REAL,
            benke_art REAL,
            zhuanke_culture REAL,
            zhuanke_art REAL
        );

        CREATE TABLE IF NOT EXISTS teacher_assignments (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            exam_type TEXT NOT NULL,
            exam_id INTEGER NOT NULL,
            class_no INTEGER NOT NULL,
            class_type TEXT,
            head_teacher TEXT,
            teacher_yuwen TEXT,
            teacher_math TEXT,
            teacher_english TEXT,
            teacher_japanese TEXT,
            teacher_physics TEXT,
            teacher_history TEXT,
            teacher_politics TEXT,
            teacher_geography TEXT,
            teacher_chemistry TEXT,
            teacher_biology TEXT
        );
    """)
    conn.commit()
    conn.close()
```

- [ ] **Step 3: 创建 models.py — Pydantic 数据模型**

```python
"""Pydantic models for request/response validation."""
from pydantic import BaseModel
from typing import Optional


class SchoolExamCreate(BaseModel):
    academic_year: str
    semester: str
    grade: str
    exam_type: str
    baseline_exam_id: Optional[int] = None
    enable_progress: bool = False
    enable_lines: bool = True
    score_mode: str = "assigned"


class ScoreLineItem(BaseModel):
    category: str
    te_kong_xian: Optional[float] = None
    benke_culture: Optional[float] = None
    benke_art: Optional[float] = None
    zhuanke_culture: Optional[float] = None
    zhuanke_art: Optional[float] = None


class GaokaoExamCreate(BaseModel):
    cohort_year: str


class GaokaoScoreLines(BaseModel):
    lines: list[ScoreLineItem]


class SchoolExamResponse(BaseModel):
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


class GaokaoExamResponse(BaseModel):
    id: int
    cohort_year: str
    student_count: int
    class_count: int
    import_time: str
```

- [ ] **Step 4: 创建 main.py — FastAPI 入口，挂载静态文件**

```python
"""GradeLens FastAPI application — single entry point."""
from fastapi import FastAPI
from fastapi.staticfiles import StaticFiles
from fastapi.middleware.cors import CORSMiddleware
from contextlib import asynccontextmanager
import os

from database import init_db


@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    yield


app = FastAPI(title="GradeLens", lifespan=lifespan)

# In development, allow React dev server; in production, no-op
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_methods=["*"],
    allow_headers=["*"],
)

# Mount frontend static files
static_dir = os.path.join(os.path.dirname(__file__), "static")
if os.path.exists(static_dir):
    app.mount("/", StaticFiles(directory=static_dir, html=True), name="static")


@app.get("/api/health")
def health():
    return {"status": "ok"}
```

- [ ] **Step 5: 创建 start.bat — 一键启动脚本**

```bat
@echo off
cd /d "%~dp0backend"
if not exist "venv" (
    python -m venv venv
    call venv\Scripts\activate
    pip install -r requirements.txt
) else (
    call venv\Scripts\activate
)
echo Starting GradeLens...
start http://localhost:8000
uvicorn main:app --host 127.0.0.1 --port 8000
```

- [ ] **Step 6: 复制 5 个 Excel 模板到 backend/templates/**

Run: copy the 5 `.xlsx` template files from project root into `backend/templates/`

- [ ] **Step 7: 验证后端启动**

```bash
cd backend && pip install -r requirements.txt && python -c "from database import init_db; init_db(); print('DB OK')"
```

- [ ] **Step 8: Commit**

```bash
git add backend/ start.bat
git commit -m "scaffold: backend project structure with FastAPI + SQLite + models"
```

---

### Task 1.2: 创建前端项目

**Files:**
- Create: `frontend/` (Vite + React + TypeScript 脚手架)

- [ ] **Step 1: 使用 Vite 创建 React + TypeScript 项目**

```bash
cd E:\GradeLens && npm create vite@latest frontend -- --template react-ts
```

- [ ] **Step 2: 安装依赖**

```bash
cd frontend
npm install
npm install antd @ant-design/icons echarts echarts-for-react axios react-router-dom @tanstack/react-query
```

- [ ] **Step 3: 清理默认样板文件**

Remove `src/App.css`, delete default counter code in `src/App.tsx`.

- [ ] **Step 4: 创建 src/App.tsx — 路由骨架**

```tsx
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ConfigProvider } from 'antd';
import zhCN from 'antd/locale/zh_CN';
import AppHeader from './components/AppHeader';
import HomePage from './pages/HomePage';

const queryClient = new QueryClient();

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ConfigProvider locale={zhCN}>
        <BrowserRouter>
          <AppHeader />
          <main style={{ maxWidth: 1280, margin: '0 auto', padding: 24 }}>
            <Routes>
              <Route path="/" element={<HomePage />} />
            </Routes>
          </main>
        </BrowserRouter>
      </ConfigProvider>
    </QueryClientProvider>
  );
}

export default App;
```

- [ ] **Step 5: 创建 src/api/client.ts — axios 封装**

```ts
import axios from 'axios';

const api = axios.create({
  baseURL: '/api',
  timeout: 30000,
});

export default api;
```

- [ ] **Step 6: 配置 Vite 代理到后端**

在 `vite.config.ts` 中添加：

```ts
server: {
  proxy: {
    '/api': 'http://localhost:8000',
  },
},
```

- [ ] **Step 7: 验证前端启动**

```bash
npm run dev
```

打开 `http://localhost:5173` 确认页面渲染。

- [ ] **Step 8: Commit**

```bash
git add frontend/
git commit -m "scaffold: frontend Vite + React + Ant Design + React Query"
```

---

## Phase 2: 后端 — 核心服务

### Task 2.1: Excel 导入解析服务

**Files:**
- Create: `backend/services/excel_import.py`
- Test: `backend/tests/test_excel_import.py`

- [ ] **Step 1: 创建测试 — 校际 Excel 解析**

```python
import pytest
from services.excel_import import parse_school_excel
import pandas as pd
import io

SAMPLE_DATA = b"""班级,姓名,考生类别,首选科目,语种,选科组合,语文,数学,英语,日语,物理,历史,化学原始分,化学赋分,生物原始分,生物赋分,政治原始分,政治赋分,地理原始分,地理赋分
1,张三,普通物理,物理,英语,物化生,118,125,132,,88,,78,85,82,88,,,,
1,李四,普通物理,物理,日语,物化地,105,92,,110,78,,68,72,,,,,75,80
"""

def test_parse_school_excel():
    df = pd.read_csv(io.BytesIO(SAMPLE_DATA))
    result = parse_school_excel(df)
    assert len(result) == 2
    assert result[0]["name"] == "张三"
    assert result[0]["score_english"] == 132
    assert result[0]["score_japanese"] is None
    assert result[1]["name"] == "李四"
    assert result[1]["score_english"] is None
    assert result[1]["score_japanese"] == 110
```

- [ ] **Step 2: Run test — verify it fails**

```bash
cd backend && python -m pytest tests/test_excel_import.py -v
```

Expected: FAIL — module not found

- [ ] **Step 3: 实现 excel_import.py**

```python
"""Parse uploaded Excel files into structured student records."""
import pandas as pd
from typing import Any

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


def parse_school_excel(df: pd.DataFrame) -> list[dict[str, Any]]:
    records = []
    for _, row in df.iterrows():
        record = {
            "class_no": int(row["班级"]),
            "name": str(row["姓名"]),
            "category": str(row["考生类别"]),
            "first_choice": _safe_str(row.get("首选科目")),
            "language": str(row["语种"]),
            "combo": _safe_str(row.get("选科组合")),
        }
        for col_name, field in SCHOOL_SCORE_COLS.items():
            val = row.get(col_name)
            record[field] = float(val) if pd.notna(val) else None
        records.append(record)
    return records


def parse_gaokao_excel(df: pd.DataFrame) -> list[dict[str, Any]]:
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
    records = []
    teacher_cols = {
        "班主任": "head_teacher", "语文": "teacher_yuwen", "数学": "teacher_math",
        "英语": "teacher_english", "日语": "teacher_japanese",
        "物理": "teacher_physics", "历史": "teacher_history",
        "政治": "teacher_politics", "地理": "teacher_geography",
        "化学": "teacher_chemistry", "生物": "teacher_biology",
    }
    for _, row in df.iterrows():
        record = {
            "class_no": int(row["班级"]),
            "class_type": _safe_str(row.get("班级类型")),
        }
        for col_name, field in teacher_cols.items():
            val = row.get(col_name)
            record[field] = str(val) if pd.notna(val) else None
        records.append(record)
    return records


def _safe_str(val: Any) -> str | None:
    return str(val) if pd.notna(val) else None
```

- [ ] **Step 4: Run test — verify pass**

```bash
cd backend && python -m pytest tests/test_excel_import.py -v
```

- [ ] **Step 5: Commit**

```bash
git add backend/services/ backend/tests/
git commit -m "feat: Excel import parser for school, gaokao, and teacher files"
```

---

### Task 2.2: 数据校验服务

**Files:**
- Create: `backend/services/validation.py`
- Test: `backend/tests/test_validation.py`

- [ ] **Step 1: 创建测试**

```python
import pytest
from services.validation import validate_school_records

def test_detect_missing_scores():
    records = [
        {"class_no": 1, "name": "张三", "score_yuwen": 118, "score_math": None, "category": "普通物理"},
        {"class_no": 1, "name": "李四", "score_yuwen": 105, "score_math": 92, "category": "普通物理"},
    ]
    issues = validate_school_records(records)
    assert any("缺考" in i["message"] for i in issues)

def test_detect_out_of_range():
    records = [
        {"class_no": 1, "name": "王五", "score_yuwen": 200, "score_math": 100, "category": "普通物理"},
    ]
    issues = validate_school_records(records)
    assert any("异常" in i["message"] for i in issues)
```

- [ ] **Step 2: Run test — verify fail**

```bash
cd backend && python -m pytest tests/test_validation.py -v
```

- [ ] **Step 3: 实现 validation.py**

```python
"""Data validation: detect missing scores, out-of-range values, duplicates."""
from typing import Any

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
    issues = []
    for i, r in enumerate(records):
        missing = _missing_subjects(r, SCORE_LIMITS)
        if missing:
            issues.append({"row": i, "name": r["name"], "class_no": r["class_no"],
                           "type": "missing", "message": f"{r['name']}({r['class_no']}班): {', '.join(missing)} 缺考"})
        abn = _abnormal_scores(r, SCORE_LIMITS)
        if abn:
            issues.append({"row": i, "name": r["name"], "class_no": r["class_no"],
                           "type": "abnormal", "message": f"{r['name']}({r['class_no']}班): {', '.join(abn)} 异常"})
    return issues


def validate_gaokao_records(records: list[dict[str, Any]]) -> list[dict[str, Any]]:
    return validate_school_records(records)  # Same logic


def _missing_subjects(record: dict, limits: dict) -> list[str]:
    missing = []
    for col, max_val in limits.items():
        if col in record and record[col] is None:
            subj = col.replace("score_", "").replace("_assigned", "(赋分)").replace("_raw", "(原始分)")
            missing.append(subj)
    return missing


def _abnormal_scores(record: dict, limits: dict) -> list[str]:
    abnormal = []
    for col, max_val in limits.items():
        val = record.get(col)
        if val is not None and (val < 0 or val > max_val):
            subj = col.replace("score_", "")
            abnormal.append(f"{subj}={val}(max={max_val})")
    return abnormal
```

- [ ] **Step 4: Run test — verify pass**

```bash
cd backend && python -m pytest tests/test_validation.py -v
```

- [ ] **Step 5: Commit**

---

### Task 2.3: 统计分析引擎

**Files:**
- Create: `backend/services/statistics.py`
- Test: `backend/tests/test_statistics.py`

- [ ] **Step 1: 创建测试 — Z 值计算**

```python
import pytest
from services.statistics import calc_z_scores, calc_subject_avg

def test_calc_z_scores():
    scores = [100, 110, 120, 130, 140]
    z = calc_z_scores(scores)
    assert len(z) == 5
    assert z[0] < z[-1]  # lowest raw → lowest z
    # middle value should be close to 0
    assert abs(z[2]) < 0.5

def test_calc_subject_avg_no_missing():
    records = [
        {"name": "A", "score_yuwen": 100, "score_math": 120},
        {"name": "B", "score_yuwen": 110, "score_math": None},
        {"name": "C", "score_yuwen": 120, "score_math": 100},
    ]
    avg = calc_subject_avg(records, "score_yuwen")
    assert avg == 110.0  # (100+110+120)/3
    # B is excluded from math avg
    avg_math = calc_subject_avg(records, "score_math")
    assert avg_math == 110.0  # (120+100)/2
```

- [ ] **Step 2: Run test — verify fail**

```bash
cd backend && python -m pytest tests/test_statistics.py -v
```

- [ ] **Step 3: 实现 statistics.py**

```python
"""Statistical analysis: averages, Z-scores, pass rates, ranking."""
import math
from typing import Any


def calc_subject_avg(records: list[dict], field: str) -> float | None:
    vals = [r[field] for r in records if r.get(field) is not None]
    return sum(vals) / len(vals) if vals else None


def calc_std_dev(records: list[dict], field: str, avg: float) -> float:
    vals = [r[field] for r in records if r.get(field) is not None]
    if len(vals) < 2:
        return 0.0
    variance = sum((v - avg) ** 2 for v in vals) / len(vals)
    return math.sqrt(variance)


def calc_z_scores(raw_scores: list[float]) -> list[float]:
    n = len(raw_scores)
    if n < 2:
        return [0.0] * n
    mean = sum(raw_scores) / n
    std = math.sqrt(sum((x - mean) ** 2 for x in raw_scores) / n)
    if std == 0:
        return [0.0] * n
    return [(x - mean) / std for x in raw_scores]


def calc_total_score(record: dict, score_mode: str = "assigned", exam_type: str = "school") -> float | None:
    """Calculate total score for one student, handling NULL as exclusion."""
    parts = []
    if exam_type == "school":
        parts = _school_parts(record, score_mode)
    else:
        parts = _gaokao_parts(record)
    return sum(parts) if parts else None


def _school_parts(record: dict, score_mode: str) -> list[float]:
    parts = []
    for f in ["score_yuwen", "score_math"]:
        if record.get(f) is not None:
            parts.append(record[f])
    # Foreign language: pick non-NULL
    eng = record.get("score_english")
    jap = record.get("score_japanese")
    if eng is not None:
        parts.append(eng)
    elif jap is not None:
        parts.append(jap)
    # First choice
    phys = record.get("score_physics")
    hist = record.get("score_history")
    if phys is not None:
        parts.append(phys)
    elif hist is not None:
        parts.append(hist)
    # 四选二
    suffix = "_assigned" if score_mode == "assigned" else "_raw"
    electives = []
    for subj in ["chem", "bio", "pol", "geo"]:
        val = record.get(f"score_{subj}{suffix}")
        if val is not None:
            electives.append(val)
    electives.sort(reverse=True)
    parts.extend(electives[:2])
    return parts


def _gaokao_parts(record: dict) -> list[float]:
    parts = []
    for f in ["score_yuwen", "score_math", "score_foreign"]:
        if record.get(f) is not None:
            parts.append(record[f])
    phys = record.get("score_physics")
    hist = record.get("score_history")
    if phys is not None:
        parts.append(phys)
    elif hist is not None:
        parts.append(hist)
    for subj in ["chemistry", "biology", "politics", "geography"]:
        val = record.get(f"score_{subj}")
        if val is not None:
            parts.append(val)
    return parts


def calc_pass_stats(records: list[dict], lines: list[dict], exam_type: str = "gaokao") -> dict:
    """Calculate pass rates by batch (特控/本科/专科)."""
    batches = [
        ("te_kong", "te_kong_xian"),
        ("benke", "benke_culture"),
        ("zhuanke", "zhuanke_culture"),
    ]
    results = {}
    for batch_name, line_field in batches:
        passed = 0
        total = 0
        for r in records:
            total_score = r.get("_total_score")
            if total_score is None:
                continue
            total += 1
            category = r.get("category", "")
            line = _find_line(lines, category, line_field)
            if line is None:
                continue
            if _is_pass(r, line, batch_name, exam_type, lines):
                passed += 1
        results[batch_name] = {"passed": passed, "total": total,
                               "rate": round(passed / total * 100, 1) if total else 0}
    return results


def _find_line(lines: list[dict], category: str, field: str) -> float | None:
    for l in lines:
        if l["category"] == category:
            return l.get(field)
    return None


def _is_pass(record: dict, culture_line: float, batch: str, exam_type: str, lines: list[dict]) -> bool:
    total = record.get("_total_score", 0) or 0
    if total < culture_line:
        return False
    # 双上线判定仅高考
    if exam_type == "gaokao":
        cat = record.get("category", "")
        if "普通" not in cat:
            art_score = record.get("score_art") or 0
            art_line_field = "benke_art" if batch == "benke" else "zhuanke_art"
            if batch == "te_kong":
                return False  # 术科无特控线
            art_line = _find_line(lines, cat, art_line_field)
            if art_line is not None and art_score < art_line:
                return False
    return True


def detect_deviation(z_by_subject: dict[str, list[float]], threshold: float = 1.0) -> list[dict]:
    """Detect subject deviation: any subject Z-score below mean by > threshold."""
    results = []
    for student_idx in range(len(next(iter(z_by_subject.values())))):
        student_z = {}
        for subj, z_list in z_by_subject.items():
            if student_idx < len(z_list):
                student_z[subj] = z_list[student_idx]
        if not student_z:
            continue
        mean_z = sum(student_z.values()) / len(student_z)
        for subj, z in student_z.items():
            if mean_z - z > threshold:
                results.append({"student_idx": student_idx, "subject": subj,
                                "z_score": round(z, 2), "mean_z": round(mean_z, 2),
                                "diff": round(z - mean_z, 2)})
    return results
```

- [ ] **Step 4: Run test — verify pass**

- [ ] **Step 5: Commit**

---

### Task 2.4: Excel 导出服务

**Files:**
- Create: `backend/services/excel_export.py`

- [ ] **Step 1: 实现 excel_export.py**

```python
"""Generate analysis report Excel files using openpyxl."""
import openpyxl
from openpyxl.styles import Font, Alignment, Border, Side, PatternFill
from openpyxl.utils import get_column_letter
from io import BytesIO
from typing import Any

HEADER_FONT = Font(bold=True, size=11)
HEADER_FILL = PatternFill(start_color="D9E1F2", end_color="D9E1F2", fill_type="solid")
THIN_BORDER = Border(
    left=Side(style="thin"), right=Side(style="thin"),
    top=Side(style="thin"), bottom=Side(style="thin"),
)


def export_school_report(
    overview: dict, avg_scores: dict, segments: dict,
    progress: dict | None, deviation: dict | None, teacher_stats: dict | None,
) -> BytesIO:
    wb = openpyxl.Workbook()
    wb.remove(wb.active)

    _sheet_overview(wb, overview)
    _sheet_avg_scores(wb, avg_scores)
    _sheet_segments(wb, segments)
    if progress:
        _sheet_progress(wb, progress)
    if deviation:
        _sheet_deviation(wb, deviation)
    if teacher_stats:
        _sheet_teacher(wb, teacher_stats)

    output = BytesIO()
    wb.save(output)
    output.seek(0)
    return output


def export_gaokao_report(
    pass_rates: dict, in_out: dict | None,
    teacher_stats: dict | None,
) -> BytesIO:
    wb = openpyxl.Workbook()
    wb.remove(wb.active)

    _sheet_pass_rates(wb, pass_rates)
    if in_out:
        _sheet_in_out(wb, in_out)
    if teacher_stats:
        _sheet_teacher(wb, teacher_stats)

    output = BytesIO()
    wb.save(output)
    output.seek(0)
    return output


def _write_header(ws, row: int, headers: list[str]):
    for col, h in enumerate(headers, 1):
        cell = ws.cell(row=row, column=col, value=h)
        cell.font = HEADER_FONT
        cell.fill = HEADER_FILL
        cell.border = THIN_BORDER
        cell.alignment = Alignment(horizontal="center")


def _sheet_overview(wb, data: dict):
    ws = wb.create_sheet("总览")
    headers = ["指标", "值"]
    _write_header(ws, 1, headers)
    for i, (k, v) in enumerate(data.items(), 2):
        ws.cell(row=i, column=1, value=k).border = THIN_BORDER
        ws.cell(row=i, column=2, value=v).border = THIN_BORDER
    ws.column_dimensions["A"].width = 20
    ws.column_dimensions["B"].width = 15


def _sheet_avg_scores(wb, data: dict):
    ws = wb.create_sheet("均分对比")
    classes = data.get("classes", [])
    if not classes:
        return
    sample = classes[0]
    headers = ["排名", "班级", "人数", "总分均分"]
    headers += [k for k in sample if k not in ("rank", "class_no", "count", "total_avg")]
    _write_header(ws, 1, headers)
    for i, c in enumerate(classes, 2):
        ws.cell(row=i, column=1, value=c.get("rank")).border = THIN_BORDER
        ws.cell(row=i, column=2, value=c.get("class_no")).border = THIN_BORDER
        ws.cell(row=i, column=3, value=c.get("count")).border = THIN_BORDER
        ws.cell(row=i, column=4, value=c.get("total_avg")).border = THIN_BORDER
        for j, k in enumerate([k for k in c if k not in ("rank", "class_no", "count", "total_avg")], 5):
            ws.cell(row=i, column=j, value=c.get(k)).border = THIN_BORDER


def _sheet_segments(wb, data: dict):
    ws = wb.create_sheet("分数段")
    ws.cell(row=1, column=1, value="分数段统计").font = HEADER_FONT
    # Simplified — full implementation mirrors prototype tables


def _sheet_progress(wb, data: dict):
    wb.create_sheet("进退步")


def _sheet_deviation(wb, data: dict):
    wb.create_sheet("偏科预警")


def _sheet_teacher(wb, data: dict):
    wb.create_sheet("教师统计")


def _sheet_pass_rates(wb, data: dict):
    wb.create_sheet("上线率")


def _sheet_in_out(wb, data: dict):
    wb.create_sheet("进出口对比")
```

- [ ] **Step 2: Commit**

---

## Phase 3: 后端 — API 路由

### Task 3.1: 校际考试 CRUD 路由

**Files:**
- Create: `backend/routes/school.py`
- Modify: `backend/main.py` (注册路由)

- [ ] **Step 1: 实现 routes/school.py**

```python
"""School exam CRUD + analysis endpoints."""
from fastapi import APIRouter, UploadFile, File, Form, HTTPException, Query
import pandas as pd
from io import BytesIO
from database import get_db
from services.excel_import import parse_school_excel, parse_teacher_excel
from services.validation import validate_school_records
from services.statistics import (
    calc_subject_avg, calc_total_score, calc_z_scores,
    calc_pass_stats, detect_deviation,
)
import json

router = APIRouter(prefix="/api/school", tags=["school"])


@router.get("/exams")
def list_exams():
    db = get_db()
    rows = db.execute(
        "SELECT id, exam_name, academic_year, semester, grade, exam_type, "
        "student_count, class_count, has_score_lines, has_progress, import_time "
        "FROM school_exams ORDER BY import_time DESC"
    ).fetchall()
    return [dict(r) for r in rows]


@router.post("/exams")
async def create_exam(
    academic_year: str = Form(...),
    semester: str = Form(...),
    grade: str = Form(...),
    exam_type: str = Form(...),
    score_file: UploadFile = File(...),
    teacher_file: UploadFile = File(...),
    baseline_exam_id: int = Form(0),
    enable_progress: bool = Form(False),
    enable_lines: bool = Form(True),
    score_mode: str = Form("assigned"),
    score_lines: str = Form("[]"),
):
    # Parse score Excel
    score_bytes = await score_file.read()
    df = pd.read_excel(BytesIO(score_bytes))
    students = parse_school_excel(df)

    # Validate
    issues = validate_school_records(students)
    errors = [i for i in issues if i["type"] == "abnormal"]
    if errors:
        raise HTTPException(400, detail={"message": "数据异常", "issues": errors})

    # Build exam name
    exam_name = f"{academic_year}学年{semester}{grade}{exam_type}"

    base_id = baseline_exam_id if baseline_exam_id > 0 else None
    has_prog = 1 if enable_progress else 0
    has_lines = 1 if enable_lines else 0

    db = get_db()
    cur = db.execute(
        "INSERT INTO school_exams (exam_name, academic_year, semester, grade, exam_type, "
        "baseline_exam_id, score_mode, student_count, class_count, has_score_lines, has_progress) "
        "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        (exam_name, academic_year, semester, grade, exam_type, base_id,
         score_mode, len(students), len(set(s["class_no"] for s in students)),
         has_lines, has_prog)
    )
    exam_id = cur.lastrowid

    # Insert students
    for s in students:
        cols = list(s.keys())
        placeholders = ", ".join(["?"] * len(cols))
        db.execute(
            f"INSERT INTO school_students (exam_id, {', '.join(cols)}) VALUES (?, {placeholders})",
            [exam_id] + [s[c] for c in cols]
        )

    # Parse teacher file
    teacher_bytes = await teacher_file.read()
    t_df = pd.read_excel(BytesIO(teacher_bytes))
    teachers = parse_teacher_excel(t_df)
    for t in teachers:
        t_cols = list(t.keys())
        t_ph = ", ".join(["?"] * len(t_cols))
        db.execute(
            f"INSERT INTO teacher_assignments (exam_type, exam_id, {', '.join(t_cols)}) "
            f"VALUES ('school', ?, {t_ph})",
            [exam_id] + [t[c] for c in t_cols]
        )

    # Insert score lines
    if enable_lines and score_lines != "[]":
        lines = json.loads(score_lines)
        for l in lines:
            db.execute(
                "INSERT INTO score_lines (exam_type, exam_id, category, te_kong_xian, "
                "benke_culture, benke_art, zhuanke_culture, zhuanke_art) "
                "VALUES ('school', ?, ?, ?, ?, ?, ?, ?)",
                (exam_id, l["category"], l.get("te_kong_xian"), l.get("benke_culture"),
                 l.get("benke_art"), l.get("zhuanke_culture"), l.get("zhuanke_art"))
            )

    db.commit()
    return {"exam_id": exam_id, "exam_name": exam_name, "student_count": len(students)}


@router.delete("/exams/{exam_id}")
def delete_exam(exam_id: int):
    db = get_db()
    db.execute("DELETE FROM school_exams WHERE id = ?", (exam_id,))
    db.commit()
    return {"deleted": True}
```

- [ ] **Step 2: 注册路由到 main.py**

在 `main.py` 中添加：
```python
from routes import school
app.include_router(school.router)
```

- [ ] **Step 3: Commit**

---

### Task 3.2: 校际分析 API

**Files:**
- Modify: `backend/routes/school.py` (追加分析端点)

- [ ] **Step 1: 添加均分对比端点**

```python
@router.get("/exams/{exam_id}/avg-scores")
def avg_scores(exam_id: int, track: str = "全部", lang: str = "英语",
               score_mode: str = "assigned", include_art: bool = False):
    db = get_db()
    rows = db.execute("SELECT * FROM school_students WHERE exam_id = ?", (exam_id,)).fetchall()
    records = [dict(r) for r in rows]

    # Filter by track
    if track == "物理类":
        records = [r for r in records if r["category"] in ("普通物理", "术科物理")]
    elif track == "历史类":
        records = [r for r in records if r["category"] in ("普通历史", "术科历史")]
    # "全部" — no filter

    # Filter by language
    records = [r for r in records if r["language"] == lang]

    # Filter 术科
    if not include_art:
        records = [r for r in records if "普通" in (r.get("category") or "")]

    # Calculate totals
    for r in records:
        r["_total_score"] = calc_total_score(r, score_mode, "school")

    # Group by class
    classes = {}
    for r in records:
        c = r["class_no"]
        if c not in classes:
            classes[c] = []
        classes[c].append(r)

    subject_fields = ["score_yuwen", "score_math", "score_english", "score_japanese",
                      "score_physics", "score_history",
                      "score_chem_assigned", "score_bio_assigned",
                      "score_pol_assigned", "score_geo_assigned"]

    result = []
    for class_no, students in sorted(classes.items()):
        entry = {"class_no": class_no, "count": len(students)}
        entry["total_avg"] = round(calc_subject_avg(students, "_total_score") or 0, 1)
        for f in subject_fields:
            avg = calc_subject_avg(students, f)
            if avg is not None:
                entry[f] = round(avg, 1)
        result.append(entry)

    # Rank by total_avg descending
    result.sort(key=lambda x: x["total_avg"], reverse=True)
    for i, entry in enumerate(result):
        entry["rank"] = i + 1

    # Grade average
    grade_avg = {}
    for f in ["_total_score"] + subject_fields:
        avg = calc_subject_avg(records, f)
        if avg is not None:
            grade_avg[f] = round(avg, 1)

    return {"track": track, "language": lang, "score_mode": score_mode,
            "include_art": include_art, "grade_avg": grade_avg, "classes": result}
```

- [ ] **Step 2: 添加总览端点**

```python
@router.get("/exams/{exam_id}/overview")
def overview(exam_id: int, track: str = "全部", lang: str = "英语",
             score_mode: str = "assigned", include_art: bool = False):
    return {"message": "Overview endpoint — aggregates key metrics from other endpoints"}
```

- [ ] **Step 3: Commit**

---

### Task 3.3: 高考 CRUD + 分析路由

**Files:**
- Create: `backend/routes/gaokao.py`
- Modify: `backend/main.py`

- [ ] **Step 1: 实现 routes/gaokao.py**

```python
"""Gaokao exam CRUD + analysis endpoints."""
from fastapi import APIRouter, UploadFile, File, Form, HTTPException
import pandas as pd
from io import BytesIO
from database import get_db
from services.excel_import import parse_gaokao_excel, parse_teacher_excel
from services.validation import validate_gaokao_records
from services.statistics import calc_total_score, calc_pass_stats
import json

router = APIRouter(prefix="/api/gaokao", tags=["gaokao"])


@router.get("/exams")
def list_exams():
    db = get_db()
    rows = db.execute(
        "SELECT id, cohort_year, student_count, class_count, import_time "
        "FROM gaokao_exams ORDER BY cohort_year DESC"
    ).fetchall()
    return [dict(r) for r in rows]


@router.post("/exams")
async def create_exam(
    cohort_year: str = Form(...),
    score_file: UploadFile = File(...),
    teacher_file: UploadFile = File(...),
):
    score_bytes = await score_file.read()
    df = pd.read_excel(BytesIO(score_bytes))
    students = parse_gaokao_excel(df)

    issues = validate_gaokao_records(students)
    errors = [i for i in issues if i["type"] == "abnormal"]
    if errors:
        raise HTTPException(400, detail={"message": "数据异常", "issues": errors})

    db = get_db()
    cur = db.execute(
        "INSERT INTO gaokao_exams (cohort_year, student_count, class_count) VALUES (?, ?, ?)",
        (cohort_year, len(students), len(set(s["class_no"] for s in students)))
    )
    exam_id = cur.lastrowid

    for s in students:
        cols = list(s.keys())
        placeholders = ", ".join(["?"] * len(cols))
        db.execute(
            f"INSERT INTO gaokao_students (exam_id, {', '.join(cols)}) VALUES (?, {placeholders})",
            [exam_id] + [s[c] for c in cols]
        )

    teacher_bytes = await teacher_file.read()
    t_df = pd.read_excel(BytesIO(teacher_bytes))
    teachers = parse_teacher_excel(t_df)
    for t in teachers:
        t_cols = list(t.keys())
        t_ph = ", ".join(["?"] * len(t_cols))
        db.execute(
            f"INSERT INTO teacher_assignments (exam_type, exam_id, {', '.join(t_cols)}) "
            f"VALUES ('gaokao', ?, {t_ph})",
            [exam_id] + [t[c] for c in t_cols]
        )

    db.commit()
    return {"exam_id": exam_id, "cohort_year": cohort_year, "student_count": len(students)}


@router.delete("/exams/{exam_id}")
def delete_exam(exam_id: int):
    db = get_db()
    db.execute("DELETE FROM gaokao_exams WHERE id = ?", (exam_id,))
    db.commit()
    return {"deleted": True}


@router.post("/exams/{exam_id}/score-lines")
def set_score_lines(exam_id: int, lines: list[dict]):
    db = get_db()
    db.execute("DELETE FROM score_lines WHERE exam_type='gaokao' AND exam_id=?", (exam_id,))
    for l in lines:
        db.execute(
            "INSERT INTO score_lines (exam_type, exam_id, category, te_kong_xian, "
            "benke_culture, benke_art, zhuanke_culture, zhuanke_art) "
            "VALUES ('gaokao', ?, ?, ?, ?, ?, ?, ?)",
            (exam_id, l["category"], l.get("te_kong_xian"), l.get("benke_culture"),
             l.get("benke_art"), l.get("zhuanke_culture"), l.get("zhuanke_art"))
        )
    db.commit()
    return {"updated": True}


@router.get("/exams/{exam_id}/pass-rates/class")
def pass_rates_by_class(exam_id: int, track: str = "全部", lang: str = "英语"):
    db = get_db()
    records = [dict(r) for r in db.execute(
        "SELECT * FROM gaokao_students WHERE exam_id = ?", (exam_id,)).fetchall()]
    lines = [dict(r) for r in db.execute(
        "SELECT * FROM score_lines WHERE exam_type='gaokao' AND exam_id=?", (exam_id,)).fetchall()]

    # Apply filters
    if track == "物理类":
        records = [r for r in records if r["first_choice"] == "物理"]
    elif track == "历史类":
        records = [r for r in records if r["first_choice"] == "历史"]
    if lang:
        records = [r for r in records if r["language"] == lang]

    for r in records:
        r["_total_score"] = calc_total_score(r, "assigned", "gaokao")

    # Group by class
    classes = {}
    for r in records:
        c = r["class_no"]
        if c not in classes:
            classes[c] = []
        classes[c].append(r)

    result = []
    for class_no in sorted(classes):
        students = classes[class_no]
        stats = calc_pass_stats(students, lines, "gaokao")
        result.append({"class_no": class_no, "count": len(students), **stats})

    return {"track": track, "language": lang, "classes": result}


@router.get("/exams/{exam_id}/pass-rates/category")
def pass_rates_by_category(exam_id: int):
    return {"message": "Category pass rates — group by category field"}


@router.get("/exams/{exam_id}/in-out")
def in_out_comparison(exam_id: int, track_mode: str = "split"):
    return {"message": "In-out comparison by zhongkao vs gaokao ranking",
            "track_mode": track_mode}


@router.get("/exams/{exam_id}/teacher-stats")
def teacher_stats(exam_id: int, subject: str = "数学"):
    return {"message": "Teacher stats by subject", "subject": subject}


@router.get("/exams/{exam_id}/export")
def export_report(exam_id: int):
    return {"message": "Export gaokao report"}


@router.get("/trend")
def trend(cohorts: str = "", metrics: str = ""):
    return {"message": "Cross-year trend data"}
```

- [ ] **Step 2: 注册到 main.py**

```python
from routes import gaokao
app.include_router(gaokao.router)
```

- [ ] **Step 3: Commit**

---

### Task 3.4: 模板下载路由

**Files:**
- Create: `backend/routes/templates.py`
- Modify: `backend/main.py`

- [ ] **Step 1: 实现 routes/templates.py**

```python
from fastapi import APIRouter
from fastapi.responses import FileResponse
import os

router = APIRouter(prefix="/api/templates", tags=["templates"])

TEMPLATES_DIR = os.path.join(os.path.dirname(__file__), "..", "templates")

TEMPLATE_FILES = {
    "school-scores": "校际学生成绩分析模板.xlsx",
    "school-lines": "校际考试分数线模板.xlsx",
    "gaokao-scores": "高考学生成绩分析模板.xlsx",
    "gaokao-lines": "高考分数线模板.xlsx",
    "teacher": "教师任课情况模板.xlsx",
}


@router.get("/{template_type}")
def download_template(template_type: str):
    filename = TEMPLATE_FILES.get(template_type)
    if not filename:
        return {"error": "Unknown template type"}
    filepath = os.path.join(TEMPLATES_DIR, filename)
    if not os.path.exists(filepath):
        return {"error": "Template file not found"}
    return FileResponse(filepath, filename=filename,
                        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
```

- [ ] **Step 2: 注册到 main.py**

- [ ] **Step 3: Commit**

---

## Phase 4: 前端 — 共享组件与布局

### Task 4.1: 共享基础组件

**Files:**
- Create: `frontend/src/components/AppHeader.tsx`
- Create: `frontend/src/components/KpiCard.tsx`
- Create: `frontend/src/components/FilterBar.tsx`
- Create: `frontend/src/components/EmptyState.tsx`

- [ ] **Step 1: 实现 AppHeader.tsx**

```tsx
import { Layout, Breadcrumb } from 'antd';
import { HomeOutlined } from '@ant-design/icons';
import { useLocation, useNavigate } from 'react-router-dom';

const { Header } = Layout;

const BREADCRUMB_MAP: Record<string, string> = {
  '/': '首页',
  '/school': '校际考试成绩分析',
  '/school/import': '校际考试成绩分析 / 导入新考试',
  '/school/dashboard': '校际考试成绩分析 / 分析仪表盘',
  '/gaokao': '高考考试成绩分析',
  '/gaokao/import': '高考考试成绩分析 / 导入新一届',
  '/gaokao/dashboard': '高考考试成绩分析 / 分析仪表盘',
  '/gaokao/trend': '高考考试成绩分析 / 跨年度趋势对比',
};

export default function AppHeader() {
  const location = useLocation();
  const navigate = useNavigate();

  // Match dynamic routes
  let breadcrumbKey = '/';
  for (const [pattern, label] of Object.entries(BREADCRUMB_MAP)) {
    if (location.pathname.startsWith(pattern) && pattern !== '/') {
      breadcrumbKey = pattern;
    }
  }
  if (location.pathname === '/') breadcrumbKey = '/';

  return (
    <Header style={{ background: '#fff', borderBottom: '1px solid #d9d9d9',
                     display: 'flex', alignItems: 'center', gap: 24,
                     position: 'sticky', top: 0, zIndex: 100 }}>
      <div style={{ fontSize: 20, fontWeight: 700, color: '#1677ff', cursor: 'pointer' }}
           onClick={() => navigate('/')}>
        🎓 GradeLens 成绩透视
      </div>
      <Breadcrumb items={[
        { title: <a onClick={() => navigate('/')}><HomeOutlined /> 首页</a> },
        ...(breadcrumbKey !== '/' ? [{ title: BREADCRUMB_MAP[breadcrumbKey].split(' / ').slice(-1)[0] }] : []),
      ]} />
    </Header>
  );
}
```

- [ ] **Step 2: 实现 KpiCard.tsx**

```tsx
import { Card } from 'antd';

interface KpiCardProps {
  label: string;
  value: string | number;
  unit?: string;
}

export default function KpiCard({ label, value, unit }: KpiCardProps) {
  return (
    <Card size="small" style={{ textAlign: 'center' }}>
      <div style={{ fontSize: 13, color: '#00000073', marginBottom: 8 }}>{label}</div>
      <div style={{ fontSize: 28, fontWeight: 700 }}>
        {value}
        {unit && <span style={{ fontSize: 14, color: '#00000073', marginLeft: 4 }}>{unit}</span>}
      </div>
    </Card>
  );
}
```

- [ ] **Step 3: 实现 FilterBar.tsx**

```tsx
import { Segmented } from 'antd';

interface FilterBarProps {
  children: React.ReactNode;
}

export default function FilterBar({ children }: FilterBarProps) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginBottom: 16,
                  padding: '12px 16px', background: '#fff', borderRadius: 8,
                  boxShadow: '0 2px 8px rgba(0,0,0,0.08)' }}>
      {children}
    </div>
  );
}
```

- [ ] **Step 4: 实现 EmptyState.tsx**

```tsx
interface EmptyStateProps {
  icon?: string;
  description: string;
}

export default function EmptyState({ icon = '📭', description }: EmptyStateProps) {
  return (
    <div style={{ textAlign: 'center', padding: '60px 20px', color: '#00000040' }}>
      <div style={{ fontSize: 48, marginBottom: 12 }}>{icon}</div>
      <div>{description}</div>
    </div>
  );
}
```

- [ ] **Step 5: Commit**

---

### Task 4.2: 首页 + 校际列表页

**Files:**
- Create: `frontend/src/pages/HomePage.tsx`
- Create: `frontend/src/pages/school/SchoolListPage.tsx`
- Create: `frontend/src/api/school.ts`

- [ ] **Step 1: 实现 HomePage.tsx**

```tsx
import { Card, Row, Col, Typography } from 'antd';
import { BarChartOutlined, TrophyOutlined } from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';

const { Title, Text } = Typography;

export default function HomePage() {
  const navigate = useNavigate();

  return (
    <div style={{ maxWidth: 900, margin: '60px auto' }}>
      <div style={{ textAlign: 'center', padding: '40px 0 20px' }}>
        <Title level={2}>欢迎使用 GradeLens</Title>
        <Text type="secondary" style={{ fontSize: 15 }}>高中成绩分析工具 — 选择分析模式开始</Text>
      </div>
      <Row gutter={32}>
        <Col span={12}>
          <Card hoverable onClick={() => navigate('/school')}
                style={{ borderRadius: 12, textAlign: 'center', padding: '48px 32px' }}>
            <div style={{ fontSize: 56, marginBottom: 16 }}>📊</div>
            <Title level={3}>校际考试成绩分析</Title>
            <Text type="secondary">月考 · 期中 · 期末 · 联考</Text>
            <br />
            <Text type="secondary" style={{ fontSize: 13 }}>
              均分对比 · 分数段 · Z值进退步 · 偏科预警 · 教师统计
            </Text>
            <div style={{ marginTop: 12 }}>
              <span style={{ background: '#fff7e6', color: '#fa8c16', padding: '4px 12px',
                             borderRadius: 12, fontSize: 12 }}>过程监控</span>
            </div>
          </Card>
        </Col>
        <Col span={12}>
          <Card hoverable onClick={() => navigate('/gaokao')}
                style={{ borderRadius: 12, textAlign: 'center', padding: '48px 32px' }}>
            <div style={{ fontSize: 56, marginBottom: 16 }}>🏫</div>
            <Title level={3}>高考考试成绩分析</Title>
            <Text type="secondary">广东省高考 · 上线率统计</Text>
            <br />
            <Text type="secondary" style={{ fontSize: 13 }}>
              上线率 · 进出口对比 · 跨年度趋势
            </Text>
            <div style={{ marginTop: 12 }}>
              <span style={{ background: '#e6f4ff', color: '#1677ff', padding: '4px 12px',
                             borderRadius: 12, fontSize: 12 }}>结果评价</span>
            </div>
          </Card>
        </Col>
      </Row>
    </div>
  );
}
```

- [ ] **Step 2: 实现 api/school.ts**

```ts
import api from './client';
import type { SchoolExam } from '../types';

export async function fetchSchoolExams(): Promise<SchoolExam[]> {
  const { data } = await api.get('/school/exams');
  return data;
}

export async function deleteSchoolExam(id: number): Promise<void> {
  await api.delete(`/school/exams/${id}`);
}
```

- [ ] **Step 3: 实现 SchoolListPage.tsx**

```tsx
import { Card, Table, Button, Popconfirm, message, Tag } from 'antd';
import { PlusOutlined } from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { fetchSchoolExams, deleteSchoolExam } from '../../api/school';

export default function SchoolListPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { data: exams, isLoading } = useQuery({ queryKey: ['school-exams'], queryFn: fetchSchoolExams });
  const deleteMutation = useMutation({
    mutationFn: deleteSchoolExam,
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['school-exams'] }); message.success('已删除'); },
  });

  const columns = [
    { title: '考试名称', dataIndex: 'exam_name', key: 'name',
      render: (text: string, record: SchoolExam) =>
        <a onClick={() => navigate(`/school/${record.id}/dashboard`)}>{text}</a> },
    { title: '年级', dataIndex: 'grade', key: 'grade' },
    { title: '考试类型', dataIndex: 'exam_type', key: 'type' },
    { title: '考生数', dataIndex: 'student_count', key: 'count' },
    { title: '导入时间', dataIndex: 'import_time', key: 'time' },
    { title: '操作', key: 'actions',
      render: (_: unknown, record: SchoolExam) => (
        <>
          <Button type="link" onClick={() => navigate(`/school/${record.id}/dashboard`)}>查看</Button>
          <Popconfirm title="确定删除？此操作不可恢复" onConfirm={() => deleteMutation.mutate(record.id)}>
            <Button type="link" danger>删除</Button>
          </Popconfirm>
        </>
      )},
  ];

  return (
    <Card title="📊 校际考试列表"
          extra={<Button type="primary" icon={<PlusOutlined />}
                         onClick={() => navigate('/school/import')}>导入新考试</Button>}>
      <Table dataSource={exams} columns={columns} rowKey="id" loading={isLoading} />
    </Card>
  );
}
```

- [ ] **Step 4: 添加类型定义**

Create `frontend/src/types/index.ts`:
```ts
export interface SchoolExam {
  id: number;
  exam_name: string;
  academic_year: string;
  semester: string;
  grade: string;
  exam_type: string;
  student_count: number;
  class_count: number;
  has_score_lines: boolean;
  has_progress: boolean;
  import_time: string;
}

export interface GaokaoExam {
  id: number;
  cohort_year: string;
  student_count: number;
  class_count: number;
  import_time: string;
}
```

- [ ] **Step 5: 更新 App.tsx 添加路由**

在 `App.tsx` Routes 中添加：
```tsx
import SchoolListPage from './pages/school/SchoolListPage';
// ...
<Route path="/school" element={<SchoolListPage />} />
```

- [ ] **Step 6: 验证 — 前端 dev server 可显示列表页**

- [ ] **Step 7: Commit**

---

## Phase 5: 前端 — 校际导入与仪表盘

### Task 5.1: 校际导入向导页

**Files:**
- Create: `frontend/src/pages/school/SchoolImportPage.tsx`

- [ ] **Step 1: 实现 3 步骤导入向导**

```tsx
import { Card, Steps, Form, Select, Input, Upload, Button, Checkbox, Table, Alert, message } from 'antd';
import { InboxOutlined, DownloadOutlined } from '@ant-design/icons';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../../api/client';

const { Dragger } = Upload;

export default function SchoolImportPage() {
  const [step, setStep] = useState(0);
  const [form] = Form.useForm();
  const [previewData, setPreviewData] = useState<any>(null);
  const [enableProgress, setEnableProgress] = useState(false);
  const [enableLines, setEnableLines] = useState(true);
  const navigate = useNavigate();

  const examName = Form.useWatch(['academic_year', 'semester', 'grade', 'exam_type'], form);
  const generatedName = examName?.every(Boolean)
    ? `${examName[0]}学年${examName[1]}${examName[2]}${examName[3]}`
    : '请先选择上方四个选项';

  const handleNext = async () => {
    if (step === 0) {
      try {
        await form.validateFields();
      } catch { return; }
      setStep(1);
      // Simulate upload — real implementation parses via backend
      message.info('模拟：文件解析中...');
      setTimeout(() => {
        setPreviewData({ student_count: 986, class_count: 15, rows: [] });
        setStep(2);
      }, 500);
    } else if (step === 1) {
      setStep(2); // Preview confirmed → config
    }
  };

  const handleComplete = async () => {
    // Real implementation: multipart form POST
    message.success('模拟：导入成功！');
    navigate('/school/dashboard');
  };

  return (
    <Card title="📥 导入校际考试成绩">
      <Steps current={step} items={[
        { title: '考试信息' }, { title: '上传预览' }, { title: '分析配置' }
      ]} style={{ marginBottom: 24 }} />

      {step === 0 && (
        <Form form={form} layout="vertical">
          <Form.Item name="academic_year" label="学年" rules={[{ required: true }]}>
            <Input placeholder="例：2025-2026" />
          </Form.Item>
          <Form.Item name="semester" label="学期" rules={[{ required: true }]}>
            <Select placeholder="请选择" options={[
              { value: '第一学期', label: '第一学期' }, { value: '第二学期', label: '第二学期' }
            ]} />
          </Form.Item>
          <Form.Item name="grade" label="年级" rules={[{ required: true }]}>
            <Select placeholder="请选择年级" options={[
              { value: '高一', label: '高一' }, { value: '高二', label: '高二' }, { value: '高三', label: '高三' }
            ]} />
          </Form.Item>
          <Form.Item name="exam_type" label="考试类型" rules={[{ required: true }]}>
            <Select placeholder="请选择" options={[
              { value: '月考', label: '月考' }, { value: '期中考试', label: '期中考试' },
              { value: '期末考试', label: '期末考试' }, { value: '联考', label: '联考' }
            ]} />
          </Form.Item>
          <div style={{ padding: '8px 12px', background: '#f5f5f5', borderRadius: 6, marginBottom: 16 }}>
            考试名称：{generatedName}
          </div>
          <Form.Item label="成绩文件 (.xlsx)">
            <Dragger><p className="ant-upload-drag-icon"><InboxOutlined /></p>
              <p>点击或拖拽上传</p></Dragger>
            <Button type="link" icon={<DownloadOutlined />}>下载成绩模板</Button>
          </Form.Item>
          <Form.Item label="教师任课表 (.xlsx)">
            <Dragger><p className="ant-upload-drag-icon"><InboxOutlined /></p>
              <p>点击或拖拽上传</p></Dragger>
            <Button type="link" icon={<DownloadOutlined />}>下载教师任课模板</Button>
          </Form.Item>
        </Form>
      )}

      {step === 1 && (
        <div>
          <Alert type="success" message={`解析成功！共 ${previewData?.student_count} 条记录，${previewData?.class_count} 个班级`} />
          {/* Preview table — show first N rows */}
        </div>
      )}

      {step === 2 && (
        <div>
          <Checkbox checked={enableProgress} onChange={e => setEnableProgress(e.target.checked)}>
            需要进行进退步对比分析
          </Checkbox>
          {enableProgress && (
            <Select placeholder="选择基点考试" style={{ width: 400, marginTop: 8 }} />
          )}
          <div style={{ marginTop: 24 }}>
            <Checkbox checked={enableLines} onChange={e => setEnableLines(e.target.checked)}>
              需要进行模拟上线分析
            </Checkbox>
          </div>
          {enableLines && (
            <Table dataSource={[]} columns={[
              { title: '考生类别', dataIndex: 'category' },
              { title: '特控线', dataIndex: 'te_kong_xian' },
              { title: '本科线(文化)', dataIndex: 'benke_culture' },
              { title: '本科线(术科)', dataIndex: 'benke_art' },
              { title: '专科线(文化)', dataIndex: 'zhuanke_culture' },
              { title: '专科线(术科)', dataIndex: 'zhuanke_art' },
            ]} pagination={false} />
          )}
        </div>
      )}

      <div style={{ display: 'flex', justifyContent: step > 0 ? 'space-between' : 'flex-end', marginTop: 24 }}>
        {step > 0 && <Button onClick={() => setStep(s => s - 1)}>上一步</Button>}
        {step < 2 ? (
          <Button type="primary" size="large" onClick={handleNext}>下一步</Button>
        ) : (
          <Button type="primary" size="large" onClick={handleComplete}>完成导入</Button>
        )}
      </div>
    </Card>
  );
}
```

- [ ] **Step 2: 在 App.tsx 添加路由**

```tsx
<Route path="/school/import" element={<SchoolImportPage />} />
```

- [ ] **Step 3: Commit**

---

## Phase 6: 前端 — 仪表盘页面

### Task 6.1: 校际分析仪表盘

**Files:**
- Create: `frontend/src/pages/school/SchoolDashboardPage.tsx`

- [ ] **Step 1: 实现仪表盘 — 总览 + 均分 + 分数段标签页**

```tsx
import { Card, Tabs, Typography } from 'antd';
import { useParams } from 'react-router-dom';
import FilterBar from '../../components/FilterBar';
import KpiCard from '../../components/KpiCard';
import { useState } from 'react';

const { Text } = Typography;

export default function SchoolDashboardPage() {
  const { id } = useParams();
  const [track, setTrack] = useState<string>('历史类');
  const [lang, setLang] = useState<string>('英语');
  const [scoreMode, setScoreMode] = useState<string>('assigned');

  const tabItems = [
    {
      key: 'overview', label: '📋 总览',
      children: (
        <div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 12, marginBottom: 20 }}>
            <KpiCard label="考生人数" value={486} />
            <KpiCard label="总分均分" value={585.3} />
            <KpiCard label="最高分" value={692} />
            <KpiCard label="最低分" value={389} />
            <KpiCard label="标准差" value={52.7} />
          </div>
          {/* TOP3 / bottom3 / progress summary — static for now */}
        </div>
      ),
    },
    {
      key: 'avg', label: '📊 均分对比',
      children: <div>均分对比表格（按 track/lang/scoreMode 过滤后排序）</div>,
    },
    {
      key: 'segments', label: '📈 分数段',
      children: <div>上线率 + 分数段分布</div>,
    },
    {
      key: 'progress', label: '🔄 进退步',
      children: <div>Z 值进退步 TOP N</div>,
    },
    {
      key: 'deviation', label: '⚠️ 偏科预警',
      children: <div>偏科学生列表 + 班级汇总</div>,
    },
    {
      key: 'teachers', label: '👨‍🏫 教师统计',
      children: <div>学科选择 → 教师排名</div>,
    },
  ];

  return (
    <>
      <Card size="small" style={{ marginBottom: 16 }}>
        <Text strong style={{ fontSize: 18 }}>2025-2026学年第二学期高二月考</Text>
        <Text type="secondary" style={{ marginLeft: 8 }}>
          全部考生 986 人 | 15 个班级 | 当前筛选：{track} · {lang} · {scoreMode === 'assigned' ? '赋分' : '原始分'}
        </Text>
      </Card>
      <FilterBar>
        <Text type="secondary">赛道：</Text>
        <Tabs activeKey={track} onChange={setTrack} items={[
          { key: '物理类', label: '物理类' }, { key: '历史类', label: '历史类' }, { key: '全部', label: '全部' }
        ]} />
        <Text type="secondary" style={{ marginLeft: 16 }}>语种：</Text>
        <Tabs activeKey={lang} onChange={setLang} items={[
          { key: '英语', label: '英语' }, { key: '日语', label: '日语' }
        ]} />
        <Text type="secondary" style={{ marginLeft: 16 }}>用分：</Text>
        <Tabs activeKey={scoreMode} onChange={setScoreMode} items={[
          { key: 'assigned', label: '赋分' }, { key: 'raw', label: '原始分' }
        ]} />
      </FilterBar>
      <Card>
        <Tabs items={tabItems} />
      </Card>
    </>
  );
}
```

- [ ] **Step 2: 添加路由**

```tsx
<Route path="/school/:id/dashboard" element={<SchoolDashboardPage />} />
```

- [ ] **Step 3: Commit**

---

### Task 6.2: 高考列表 + 导入 + 仪表盘 + 趋势

**Files:**
- Create: `frontend/src/pages/gaokao/GaokaoListPage.tsx`
- Create: `frontend/src/pages/gaokao/GaokaoImportPage.tsx`
- Create: `frontend/src/pages/gaokao/GaokaoDashboardPage.tsx`
- Create: `frontend/src/pages/gaokao/GaokaoTrendPage.tsx`
- Create: `frontend/src/api/gaokao.ts`

- [ ] **Step 1: 实现 GaokaoListPage.tsx**

```tsx
import { Card, Table, Button, Popconfirm, message } from 'antd';
import { PlusOutlined, LineChartOutlined } from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { fetchGaokaoExams, deleteGaokaoExam } from '../../api/gaokao';

export default function GaokaoListPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { data: exams, isLoading } = useQuery({ queryKey: ['gaokao-exams'], queryFn: fetchGaokaoExams });
  const deleteMutation = useMutation({
    mutationFn: deleteGaokaoExam,
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['gaokao-exams'] }); message.success('已删除'); },
  });

  const columns = [
    { title: '届别', dataIndex: 'cohort_year', key: 'cohort',
      render: (text: string, record: any) =>
        <a onClick={() => navigate(`/gaokao/${record.id}/dashboard`)}>{text}届</a> },
    { title: '考生数', dataIndex: 'student_count', key: 'count' },
    { title: '导入时间', dataIndex: 'import_time', key: 'time' },
    { title: '操作', key: 'actions',
      render: (_: unknown, record: any) => (
        <>
          <Button type="link" onClick={() => navigate(`/gaokao/${record.id}/dashboard`)}>查看</Button>
          <Popconfirm title="确定删除？" onConfirm={() => deleteMutation.mutate(record.id)}>
            <Button type="link" danger>删除</Button>
          </Popconfirm>
        </>
      )},
  ];

  return (
    <Card title="🏫 高考考试列表"
          extra={<>
            <Button icon={<LineChartOutlined />} onClick={() => navigate('/gaokao/trend')}
                    style={{ marginRight: 8 }}>跨年度趋势对比</Button>
            <Button type="primary" icon={<PlusOutlined />}
                    onClick={() => navigate('/gaokao/import')}>导入新一届</Button>
          </>}>
      <Table dataSource={exams} columns={columns} rowKey="id" loading={isLoading} />
    </Card>
  );
}
```

- [ ] **Step 2: 实现 api/gaokao.ts**

```ts
import api from './client';
import type { GaokaoExam } from '../types';

export async function fetchGaokaoExams(): Promise<GaokaoExam[]> {
  const { data } = await api.get('/gaokao/exams');
  return data;
}

export async function deleteGaokaoExam(id: number): Promise<void> {
  await api.delete(`/gaokao/exams/${id}`);
}
```

- [ ] **Step 3: 实现 GaokaoImportPage.tsx（3 步骤：届别→预览→分数线）**

Similar structure to SchoolImportPage, with Step 1 having:
- 届别年份选择器
- 成绩文件上传
- 教师任课表上传
Step 3 having 12-category score line input table.

- [ ] **Step 4: 实现 GaokaoDashboardPage.tsx（5 标签页）**

Tabs: 各班上线率 | 选科组合上线率 | 考生类别上线率 | 进出口对比 | 教师统计
Filter bar: 赛道 + 语种 (no 用分 toggle)

- [ ] **Step 5: 实现 GaokaoTrendPage.tsx**

Multi-cohort checkbox + line chart placeholder + data table.

- [ ] **Step 6: 添加所有路由到 App.tsx**

```tsx
<Route path="/gaokao" element={<GaokaoListPage />} />
<Route path="/gaokao/import" element={<GaokaoImportPage />} />
<Route path="/gaokao/:id/dashboard" element={<GaokaoDashboardPage />} />
<Route path="/gaokao/trend" element={<GaokaoTrendPage />} />
```

- [ ] **Step 7: Commit**

---

## Phase 7: 集成与打包

### Task 7.1: 前端构建 + FastAPI 托管静态文件

- [ ] **Step 1: 构建前端**

```bash
cd frontend && npm run build
```

- [ ] **Step 2: 将构建产物复制到 backend/static/**

```bash
cp -r frontend/dist/* backend/static/
```

- [ ] **Step 3: 验证 FastAPI 托管**

启动 `python main.py`，访问 `http://localhost:8000` — 确认 React 页面渲染。

- [ ] **Step 4: Commit**

---

### Task 7.2: 启动脚本 + 最终验证

- [ ] **Step 1: 更新 start.bat 加入前端构建检查**

```bat
@echo off
cd /d "%~dp0backend"

if not exist "static\index.html" (
    echo Building frontend...
    cd ..\frontend
    call npm install
    call npm run build
    xcopy /E /Y dist\* ..\backend\static\
    cd ..\backend
)

if not exist "venv" (
    python -m venv venv
    call venv\Scripts\activate
    pip install -r requirements.txt
) else (
    call venv\Scripts\activate
)

echo Starting GradeLens...
start http://localhost:8000
uvicorn main:app --host 127.0.0.1 --port 8000
```

- [ ] **Step 2: 全流程测试**

1. 双击 `start.bat` → 浏览器自动打开
2. 首页渲染正常
3. 校际：「导入新考试」→ 上传 Excel → 仪表盘显示
4. 高考：「导入新一届」→ 上传 Excel → 录入分数线 → 仪表盘显示
5. 导出 Excel → 文件下载正常
6. 删除考试 → 级联删除正常

- [ ] **Step 3: Commit final**

---

## 实施顺序总结

```
Phase 1: Scaffold        (Task 1.1 + 1.2)     ← 可并行
Phase 2: Excel Import    (Task 2.1 + 2.2)     ← 后端核心
Phase 3: Statistics      (Task 2.3)            ← 后端核心
Phase 4: Excel Export    (Task 2.4)
Phase 5: School API      (Task 3.1 + 3.2)     ← 后端路由
Phase 6: Gaokao API      (Task 3.3)            ← 后端路由
Phase 7: Templates API   (Task 3.4)
Phase 8: Shared UI       (Task 4.1)            ← 前端基础
Phase 9: Home + Lists    (Task 4.2)            ← 前端页面
Phase 10: School Import  (Task 5.1)            ← 前端页面
Phase 11: School Dashboard (Task 6.1)          ← 前端页面
Phase 12: Gaokao Pages   (Task 6.2)            ← 前端页面
Phase 13: Integration    (Task 7.1 + 7.2)      ← 打包
```
