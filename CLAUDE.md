# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

GradeLens is a Chinese high school academic analysis platform with two modules:
- **校际考试 (School Exams)** — internal exam analysis with progress tracking, deviation detection, and teacher stats
- **高考 (Gaokao)** — college entrance exam analysis with pass rates, entry-exit comparison (进出口), and cohort trend analysis

Backend: FastAPI (Python) + SQLite (aiosqlite). Frontend: React 19 + TypeScript + Vite + Ant Design v6 + ECharts.

## Development Commands

### Backend
```bash
cd backend
source venv/Scripts/activate     # Windows Git Bash
# Always use PYTHONIOENCODING=utf-8 on Windows, otherwise pandas garbles Chinese column names
PYTHONIOENCODING=utf-8 uvicorn main:app --host 127.0.0.1 --port 8000 --reload
```

**Run tests:**
```bash
cd backend && python -m pytest tests/ -v
# 61 tests total — test_excel_import, test_validation, test_statistics, test_excel_export, test_school_routes
# On Windows, always prefix with PYTHONIOENCODING=utf-8 to prevent Chinese column name garbling:
PYTHONIOENCODING=utf-8 python -m pytest tests/ -v
```

**Install dependencies:**
```bash
pip install -r requirements.txt   # fastapi, uvicorn, pandas, openpyxl, python-multipart, aiosqlite
```

### Frontend
```bash
cd frontend
npm run dev        # Dev server on :5173, proxies /api → :8000
npm run build      # TypeScript check + Vite build
npm run lint       # ESLint
```

**Build for production (into backend/static/):**
```bash
cd frontend && npx vite build --outDir ../backend/static --emptyOutDir
```

### Full-stack one-click start
Run `start.bat` — auto-builds frontend if needed, creates venv if needed, starts uvicorn on :8000 and opens browser.

## Architecture

### Database (backend/database.py)
Single SQLite file `backend/gradelens.db`. Five tables:
- `school_exams` / `school_students` — internal exam data, students have raw+assigned scores for electives
- `gaokao_exams` / `gaokao_students` — gaokao data, includes `score_zhongkao` (entry score) for in-out analysis
- `score_lines` — cutoffs shared by both modules (identified by `exam_type`)
- `teacher_assignments` — per-class teacher names, shared by both modules

`init_db()` runs on app startup (lifespan). WAL mode + foreign keys enabled.

### Backend Route Structure
```
/api/school/           routes/school.py
  GET   /exams                          list all
  POST  /exams/preview                  parse Excel, return preview (no save)
  POST  /exams                          create with file upload
  GET   /exams/{id}                     detail
  DELETE /exams/{id}                    delete
  GET   /exams/{id}/avg-scores          class rankings by average
  GET   /exams/{id}/overview            KPI summary (avg, max, min, std dev, top/bottom classes)
  GET   /exams/{id}/score-segments      pass rates + score buckets per class
  GET   /exams/{id}/progress            Z-score based progress vs baseline exam
  GET   /exams/{id}/deviation           偏科 detection
  GET   /exams/{id}/teacher-stats       weighted average by teacher for a subject
  GET   /exams/{id}/export              multi-sheet Excel report

/api/gaokao/           routes/gaokao.py
  GET   /exams                          list all
  POST  /exams/preview                  parse Excel, return preview
  POST  /exams                          create
  GET   /exams/{id}                     detail
  DELETE /exams/{id}                    delete
  POST  /exams/{id}/score-lines         set cutoffs
  GET   /exams/{id}/pass-rates/class    pass rates by class
  GET   /exams/{id}/pass-rates/combo    pass rates by subject combination
  GET   /exams/{id}/pass-rates/category pass rates by 考生类别
  GET   /exams/{id}/in-out              进出口对比 (zhongkao rank vs gaokao rank)
  GET   /exams/{id}/teacher-stats       teacher stats
  GET   /exams/{id}/export              Excel report
  GET   /trend                          multi-cohort trend

/api/templates/        routes/templates.py
  GET   /{type}                         download Excel templates
```

### Service Layer (backend/services/)
- `excel_import.py` — pandas-based Excel parsing with column mappings for school/gaokao/teacher files. Automatically derives `first_choice` from `选科组合` when `首选科目` column is absent. Accepts both `考生类别` and `考生类型` as the category column name.
- `validation.py` — missing score detection (缺考) and out-of-range scores (异常)
- `statistics.py` — core math: `calc_total_score` (max 750, different rules per exam type), `calc_pass_stats`, `calc_z_scores`, `detect_deviation`
- `excel_export.py` — openpyxl report generation with styled headers

### Frontend Routes (frontend/src/App.tsx)
```
/                         HomePage
/school                   SchoolListPage
/school/import            SchoolImportPage (wizard: upload → preview → confirm)
/school/:id/dashboard     SchoolDashboardPage (6 tabs: overview, avg-scores, segments, progress, deviation, teacher-stats)
/gaokao                   GaokaoListPage
/gaokao/import            GaokaoImportPage
/gaokao/:id/dashboard     GaokaoDashboardPage
/gaokao/trend             GaokaoTrendPage
```

### Frontend Data Flow
- API client (`api/client.ts`): axios instance with baseURL `/api`, 30s timeout
- React Query (`@tanstack/react-query`): 5-minute stale time, 1 retry
- API modules (`api/school.ts`, `api/gaokao.ts`): typed fetch functions returning TypeScript interfaces from `types/index.ts`
- Theme (`theme/antd-theme.ts`): ink-blue (#1e3a5f) primary, compact data-dense styling

### Analysis Filter Model

**School exams** use three independent filter dimensions:
- `track` (赛道): 全部 / 物理类 / 历史类
- `score_mode` (用分): `assigned` (赋分) vs `raw` (原始分)
- `category_filter`: 全部 / 文化类 / 艺体类 / 港澳台

The backend `_filter_students()` in `routes/school.py` handles both track and category filtering. All 7 analysis endpoints (overview, avg-scores, score-segments, progress, deviation, teacher-stats, export) funnel through this single function.

**Track filtering**: uses `first_choice` field (derived from 选科组合 during import — 物\* → "物理", 历\* → "历史").

**Category filtering** — supports both old and new template formats:
| Filter | Old format (deprecated) | New format |
|--------|------------------------|------------|
| 文化类 | category starts with `普通` | `category == "文化类"` |
| 艺体类 | category starts with `术科` | `category == "艺体类"` |
| 港澳台 | category contains `港澳台` | category contains `港澳台` |

**Column name alias**: The import parser accepts both `考生类别` (template standard) and `考生类型` (files from external systems) — resolved automatically via `parse_school_excel()`.

**Gaokao exams** use:
- `track`: 全部 / 物理类 / 历史类
- `lang` (语种): 全部 / 英语 / 日语
- No score_mode (always raw scores); analyzed by class / combo / category

## Key Technical Constraints

1. **Windows encoding**: Always use `PYTHONIOENCODING=utf-8` when running Python on Windows. Without it, pandas may garble Chinese column names when reading Excel files.
2. **`uvicorn --reload` caveat**: On Windows, `--reload` sometimes fails to detect file changes. When a code fix doesn't seem to take effect, manually stop and restart uvicorn.
3. **React Router v7 `<BrowserRouter>`**: NOT a data router. `useBlocker` crashes inside `<BrowserRouter>` — use `window.beforeunload` for navigation guards instead (`useImportGuard.ts`).
4. **Ant Design v6**: Upload component needs controlled `fileList` with explicit `form.setFieldsValue()` for form sync.
5. **Static file serving**: SPA fallback at `/{path:path}` returns `index.html`; assets served from `/assets`.
6. **Score modes**: School electives have raw (`_raw`) and assigned (`_assigned`) variants; gaokao uses flat columns.
7. **Duplicate prevention**: School exams by `exam_name`, gaokao by `cohort_year` — both return HTTP 409.
8. **Total score calculation** differs: school uses top 2 of 4 electives; gaokao includes ALL non-NULL electives.
9. **React Hooks rule**: Never place `useQuery` (or any hook) after a conditional `return`. When a query should be gated, use `enabled` option instead — otherwise React will crash on re-render when the condition changes (hooks must be called in identical order every render).
10. **Score segments tab gating**: The `has_score_lines` field on `school_exams` controls whether score-segment analysis is available. The ScoreSegmentsTab component checks this before fetching; if false, shows "未设置分数段" empty state (same pattern as Progress tab showing "未设置基点考试").
11. **Subject display names**: Backend score column names (e.g., `score_yuwen`, `score_chem_assigned`) are mapped to Chinese labels via `SUBJECT_LABEL_MAP` in `SchoolDashboardPage.tsx` for the avg-scores table headers.
12. **Template format change (2026-06-15)**: School template updated to 19 columns — `首选科目` removed, `选科组合` moved before `语种`, `考生类别` values changed from compound (普通物理/术科历史) to simple (文化类/艺体类/港澳台). Track now derived from combo prefix (物→物理类, 历→历史类). Import parser is backward-compatible with old 20-column templates.
13. **`first_choice` derivation**: When `首选科目` column is absent, `parse_school_excel()` derives `first_choice` from `选科组合`: combos starting with `物` → "物理", starting with `历` → "历史", `全科目` → None. This value drives track filtering in all analysis endpoints.

## Project Memory

Contextual development history is in `C:\Users\china\.claude\projects\E--GradeLens\memory\`. Check `MEMORY.md` for an index when dealing with recurring patterns or prior decisions.
