# GradeLens 技术方案设计文档

> 日期：2026-06-13 | 基于需求方案 v0.6 / 用户流程 v0.4 / 交互原型

---

## 1. 项目概述

面向高中教学处主任的单用户本地成绩分析工具。核心能力：导入标准化 Excel 成绩 → 自动统计分析 → 导出结构化 Excel 报表（手动制 PPT）。

**两大分析入口**：

| | 校际考试成绩分析 | 高考考试成绩分析 |
|---|---|---|
| 定位 | 过程监控（找问题、促改进） | 结果评价（看录取、做总结） |
| 维度 | 均分对比 / 分数段 / Z值进退步 / 偏科预警 / 教师统计 | 各班&组合&类别上线率 / 进出口对比 / 跨年度趋势 / 教师统计 |

---

## 2. 已确认的 3 个待决策事项

### 2.1 图表分配

| 图表 | 用途 |
|---|---|
| 柱状图 | 均分对比、分数段分布、进退步汇总、偏科汇总、上线率对比 |
| 折线图 | 跨年度趋势 |
| 雷达图 | 班级诊断（单班各科 vs 年级均分） |
| 散点图/气泡图 | 进出口对比（入口排名 × 出口排名，每点 = 班级） |

### 2.2 进出口对比排名方式

同时提供 **分赛道排名**（物理类内部排、历史类内部排）和 **全年级统一排名**，用户可切换。

### 2.3 术科类均分分组

默认**单独分组**（术科物理、术科历史独立统计），提供 `含术科` 开关可合并查看。

---

## 3. 技术选型

| 层 | 选型 | 理由 |
|---|---|---|
| 前端 | React + Ant Design + ECharts | 表格/图表/标签页组件成熟，数据密集型应用首选 |
| 后端 | Python FastAPI | pandas 处理 Excel，统计分析方便 |
| 数据库 | SQLite | 单用户本地部署，零配置 |
| Excel 读写 | openpyxl + pandas | 模板解析 + 报表生成 |
| 打包/启动 | bat 脚本 → uvicorn | 一键启动，浏览器访问 localhost:8000 |

前端 build 产物放在 `backend/static/`，由 FastAPI 直接托管静态文件，无需 Nginx。

---

## 4. 架构图

```
┌─────────────────────────────────────────────────┐
│                    浏览器 (localhost:8000)         │
│  ┌───────────────────────────────────────────┐  │
│  │         React + Ant Design + ECharts       │  │
│  │  首页 → 校际模块 → 高考模块 → 跨年度趋势     │  │
│  └───────────────────────────────────────────┘  │
└──────────────────────┬──────────────────────────┘
                       │ HTTP + JSON
┌──────────────────────┴──────────────────────────┐
│              Python FastAPI (后端)               │
│  ┌─────────┐  ┌─────────┐  ┌────────────────┐  │
│  │ Excel   │  │ 统计分析 │  │  Excel 导出    │  │
│  │ 导入解析 │  │ 均分/Z值 │  │  openpyxl     │  │
│  │ pandas  │  │ 上线率   │  │                │  │
│  └────┬────┘  └────┬────┘  └───────┬────────┘  │
│       │            │               │            │
│  ┌────┴────────────┴───────────────┴────────┐   │
│  │              SQLite 数据库                 │   │
│  └──────────────────────────────────────────┘   │
└─────────────────────────────────────────────────┘
```

---

## 5. 数据库设计

### 5.1 校际考试

```sql
school_exams (
    id INTEGER PRIMARY KEY,
    exam_name TEXT NOT NULL,           -- "2025-2026学年第二学期高二月考"
    academic_year TEXT NOT NULL,        -- "2025-2026"
    semester TEXT NOT NULL,             -- "第一学期" / "第二学期"
    grade TEXT NOT NULL,                -- "高一" / "高二" / "高三"
    exam_type TEXT NOT NULL,            -- "月考" / "期中考试" / "期末考试" / "联考"
    baseline_exam_id INTEGER NULL,      -- FK→school_exams.id（Z值进退步基点）
    score_mode TEXT DEFAULT 'assigned', -- "assigned" / "raw"
    student_count INTEGER,
    class_count INTEGER,
    has_score_lines INTEGER DEFAULT 1,
    has_progress INTEGER DEFAULT 0,
    import_time TEXT NOT NULL
)

school_students (
    id INTEGER PRIMARY KEY,
    exam_id INTEGER NOT NULL REFERENCES school_exams(id) ON DELETE CASCADE,
    class_no INTEGER NOT NULL,
    name TEXT NOT NULL,
    category TEXT NOT NULL,             -- 普通物理/普通历史/术科物理/术科历史/港澳台
    first_choice TEXT,                  -- 物理/历史/未选科
    language TEXT NOT NULL,             -- 英语/日语
    combo TEXT,                         -- 选科组合
    score_yuwen REAL,
    score_math REAL,
    score_english REAL,                 -- 日语生为NULL
    score_japanese REAL,                -- 英语生为NULL
    score_physics REAL,                 -- 历史生为NULL
    score_history REAL,                 -- 物理生为NULL
    score_chem_raw REAL, score_chem_assigned REAL,
    score_bio_raw REAL,  score_bio_assigned REAL,
    score_pol_raw REAL,  score_pol_assigned REAL,
    score_geo_raw REAL,  score_geo_assigned REAL
)
```

### 5.2 高考考试

```sql
gaokao_exams (
    id INTEGER PRIMARY KEY,
    cohort_year TEXT NOT NULL,           -- "2025"
    student_count INTEGER,
    class_count INTEGER,
    import_time TEXT NOT NULL
)

gaokao_students (
    id INTEGER PRIMARY KEY,
    exam_id INTEGER NOT NULL REFERENCES gaokao_exams(id) ON DELETE CASCADE,
    class_no INTEGER NOT NULL,
    name TEXT NOT NULL,
    category TEXT NOT NULL,              -- 普通物理/普通历史 + 10种术科子类（不含港澳台）
    first_choice TEXT NOT NULL,          -- 物理/历史
    combo TEXT,
    language TEXT NOT NULL,              -- 英语/日语
    score_yuwen REAL,
    score_math REAL,
    score_foreign REAL,                  -- 外语（英语或日语）
    score_physics REAL,
    score_history REAL,
    score_chemistry REAL,                -- 赋分后
    score_biology REAL,
    score_politics REAL,
    score_geography REAL,
    score_art REAL,                      -- 术科成绩
    score_zhongkao REAL                  -- 中考总分
)
```

### 5.3 分数线（校际 + 高考共用）

```sql
score_lines (
    id INTEGER PRIMARY KEY,
    exam_type TEXT NOT NULL,             -- "school" / "gaokao"
    exam_id INTEGER NOT NULL,
    category TEXT NOT NULL,              -- 考生类别
    te_kong_xian REAL,                   -- NULL = 不适用("/")
    benke_culture REAL,
    benke_art REAL,                      -- NULL = 不适用
    zhuanke_culture REAL,
    zhuanke_art REAL                     -- NULL = 不适用
)
```

### 5.4 教师任课

```sql
teacher_assignments (
    id INTEGER PRIMARY KEY,
    exam_type TEXT NOT NULL,             -- "school" / "gaokao"
    exam_id INTEGER NOT NULL,
    class_no INTEGER NOT NULL,
    class_type TEXT,                     -- 文化班/港澳台/艺体班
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
)
```

### 5.5 ER 关系

```
school_exams ──1:N──> school_students
school_exams ──1:N──> score_lines (exam_type='school')
school_exams ──1:N──> teacher_assignments (exam_type='school')
school_exams ──1:1──> school_exams (baseline_exam_id, self-ref)

gaokao_exams ──1:N──> gaokao_students
gaokao_exams ──1:N──> score_lines (exam_type='gaokao')
gaokao_exams ──1:N──> teacher_assignments (exam_type='gaokao')
```

---

## 6. API 设计

Base URL: `http://localhost:8000/api`

### 6.1 校际考试管理

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/school/exams` | 考试列表 |
| POST | `/school/exams` | 新建考试（multipart: 元信息 + 成绩 Excel + 教师任课 Excel） |
| GET | `/school/exams/{id}` | 考试详情 |
| DELETE | `/school/exams/{id}` | 删除考试（级联） |

### 6.2 校际分析

| 方法 | 路径 | 参数 | 说明 |
|------|------|------|------|
| GET | `/school/exams/{id}/overview` | track | 总览（KPI + TOP3/末3 + 上线摘要） |
| GET | `/school/exams/{id}/avg-scores` | track, lang, score_mode | 均分对比 |
| GET | `/school/exams/{id}/score-segments` | track | 分数段 + 上线率 |
| GET | `/school/exams/{id}/progress` | track, top_n, subject | Z值进退步 |
| GET | `/school/exams/{id}/deviation` | track, threshold | 偏科预警 |
| GET | `/school/exams/{id}/teacher-stats` | subject | 教师均分统计 |
| GET | `/school/exams/{id}/export` | — | 导出 Excel 报表 |

### 6.3 高考考试管理

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/gaokao/exams` | 届别列表 |
| POST | `/gaokao/exams` | 新建届别（multipart: 届别 + 成绩 Excel + 教师任课 Excel） |
| GET | `/gaokao/exams/{id}` | 届别详情 |
| DELETE | `/gaokao/exams/{id}` | 删除届别 |
| POST | `/gaokao/exams/{id}/score-lines` | 录入/修改分数线 |

### 6.4 高考分析

| 方法 | 路径 | 参数 | 说明 |
|------|------|------|------|
| GET | `/gaokao/exams/{id}/pass-rates/class` | track, lang | 各班上线率 |
| GET | `/gaokao/exams/{id}/pass-rates/combo` | track | 选科组合上线率 |
| GET | `/gaokao/exams/{id}/pass-rates/category` | — | 考生类别上线率 |
| GET | `/gaokao/exams/{id}/in-out` | track_mode (split/unified) | 进出口对比 |
| GET | `/gaokao/exams/{id}/teacher-stats` | subject | 教师均分统计 |
| GET | `/gaokao/exams/{id}/export` | — | 导出 Excel 报表 |
| GET | `/gaokao/trend` | cohorts[], metrics[] | 跨年度趋势 |

### 6.5 通用

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/templates/{type}` | 下载模板 (school-scores/school-lines/gaokao-scores/gaokao-lines/teacher) |

### 6.6 请求/响应示例

**POST /school/exams**：
```json
// multipart/form-data
{
  "academic_year": "2025-2026", "semester": "第二学期",
  "grade": "高二", "exam_type": "月考",
  "score_file": <xlsx>, "teacher_file": <xlsx>,
  "baseline_exam_id": null,
  "enable_progress": false, "enable_lines": true,
  "score_lines": [
    { "category":"普通物理","te_kong_xian":535,"benke_culture":432,
      "benke_art":null,"zhuanke_culture":300,"zhuanke_art":null }
  ]
}
// → { "exam_id": 1, "exam_name": "...", "student_count": 986 }
```

**GET /school/exams/{id}/avg-scores?track=物理类&lang=英语&score_mode=assigned**：
```json
{
  "track": "物理类", "language": "英语", "score_mode": "assigned",
  "grade_avg": { "total": 585.3, "yuwen": 109.5, "math": 120.8 },
  "classes": [
    { "rank": 1, "class_no": 1, "count": 52, "total_avg": 598.5, "yuwen": 112.3 }
  ]
}
```

---

## 7. 前端设计

### 7.1 路由

```
/                        → HomePage
/school                  → SchoolListPage
/school/import           → SchoolImportPage
/school/:id/dashboard    → SchoolDashboardPage
/gaokao                  → GaokaoListPage
/gaokao/import           → GaokaoImportPage
/gaokao/:id/dashboard    → GaokaoDashboardPage
/gaokao/trend            → GaokaoTrendPage
```

### 7.2 组件树

```
App
├── AppHeader
├── HomePage → ModeCard ×2
├── SchoolListPage → ExamTable + DeleteConfirmModal
├── SchoolImportPage → ImportSteps + Step1ExamInfo + Step2DataPreview + Step3AnalysisConfig
├── SchoolDashboardPage
│   ├── DashboardHeader + FilterBar
│   ├── TabOverview     (KpiCard×5 + RankList×2 + ProgressSummary + DeviationSummary)
│   ├── TabAvgScores    (RankTable)
│   ├── TabScoreSegments (上线率表 + 分数段表)
│   ├── TabProgress     (进步/退步 TOP N + 班级汇总)
│   ├── TabDeviation    (偏科列表 + 班级汇总)
│   └── TabTeacherStats (学科下拉 → 教师排名)
├── GaokaoListPage → CohortTable + TrendButton
├── GaokaoImportPage → ImportSteps + Step1CohortInfo + Step2DataPreview + Step3ScoreLines
├── GaokaoDashboardPage
│   ├── DashboardHeader + FilterBar
│   ├── TabClassPassRate     (各班上线率)
│   ├── TabComboPassRate     (组合上线率)
│   ├── TabCategoryPassRate  (类别上线率，分组表头)
│   ├── TabInOut             (进出口对比 ×2 赛道)
│   └── TabTeacherStats      (复用)
├── GaokaoTrendPage → CohortCheckboxes + TrendLineChart + TrendDataTable
└── Shared: KpiCard, RankTable, ProgressBarCell, ScoreLineTable,
            UploadZone, TagBadge, FilterToggles, EmptyState, ChartPlaceholder
```

### 7.3 状态管理

| 层 | 方案 |
|---|---|
| 路由 | React Router |
| 服务端数据 | React Query（缓存 + 自动刷新） |
| UI 状态 | 组件内 useState（tab、filter、modal） |
| 全局状态 | 不需要（单用户，无跨页面共享复杂状态） |

---

## 8. 关键算法

### 8.1 Z 值标准分

```
Z = (X - μ) / σ
  X = 学生某科原始分
  μ = 该科全组均分
  σ = 该科全组标准差
```

用于进退步对比（两次考试 Z 值差）和偏科预警（某科 Z 值低于该生各科 Z 值均值超过 1.0 → 偏科）。

### 8.2 总分计算（校际）

```
总分 = 语文 + 数学 + 外语(取非NULL列) + 首选科目(物理或历史，取非NULL)
     + 四选二(按score_mode取raw或assigned，取该生非NULL的两科)
满分 = 150 + 150 + 150 + 100 + 100 + 100 = 750
```

### 8.3 术科双上线判定（仅高考）

校际考试模板不含术科成绩列，不执行双上线判定。高考才有此逻辑：

```
术科类上线 = (总分 >= 文化线) AND (术科成绩 >= 术科线)
普通类上线 = (总分 >= 文化线)
```

### 8.4 缺考处理

NULL 值 = 缺考，该生不参与该科及总分的均分/排名/上线率计算。

---

## 9. 项目结构

```
GradeLens/
├── backend/
│   ├── main.py                  # FastAPI 入口，挂载静态文件
│   ├── database.py              # SQLite 连接 + 建表
│   ├── models.py                # Pydantic 数据模型
│   ├── routes/
│   │   ├── school.py            # 校际 CRUD + 分析 API
│   │   ├── gaokao.py            # 高考 CRUD + 分析 API
│   │   └── templates.py         # 模板下载
│   ├── services/
│   │   ├── excel_import.py      # pandas 解析上传的 Excel
│   │   ├── excel_export.py      # openpyxl 生成报表
│   │   ├── statistics.py        # 均分、Z值、上线率计算
│   │   └── validation.py        # 数据校验（缺考/异常/重复）
│   ├── templates/               # 5 个标准 Excel 模板
│   └── static/                  # 前端 build 产物
├── frontend/
│   ├── src/
│   │   ├── pages/               # 8 个页面组件
│   │   ├── components/          # 共享组件
│   │   ├── api/                 # axios 封装
│   │   ├── hooks/               # 自定义 hooks
│   │   └── App.tsx / main.tsx
│   ├── package.json
│   └── vite.config.ts
├── start.bat                    # 一键启动脚本
├── docs/
│   ├── requirements.md
│   ├── user-flow.md
│   └── prototype.html
└── .gitignore
```

---

## 10. 确认清单

- [x] 单用户，无权限系统
- [x] 两个独立入口：校际考试分析 / 高考考试分析
- [x] 校际：一个 Excel = 一个年级的一场考试
- [x] 高考：一个 Excel = 一届高考成绩
- [x] 四选二同时保留原始分和赋分，两者可切换参与分析
- [x] 缺考（NULL）不参与统计
- [x] 不支持单条修改，删整场重新导入
- [x] 分数线仅手动录入，校际可"不划线"
- [x] 考试名称自动拼接生成
- [x] 进退步用 Z 值标准分法
- [x] 偏科预警用固定差值法（阈值默认 1.0）
- [x] 外语按语种分开统计
- [x] 术科双上线判定
- [x] 高一上学期只做均分+分数段，不做进退步和偏科
- [x] 图表分配确认（柱状/折线/雷达/散点）
- [x] 进出口对比同时支持分赛道和全年级排名
- [x] 术科均分默认独立分组，可切换合并
- [x] 技术选型：React + Ant Design + ECharts + FastAPI + SQLite
- [x] 数据库结构确认
- [x] API 接口确认
- [x] 前端组件树确认
