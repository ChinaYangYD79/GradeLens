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

// Gaokao dashboard filters (no score_mode / 用分 toggle)
export interface GaokaoDashboardFilters {
  track: string;
  lang: string;
  subject?: string;
}

// Gaokao exam detail for header card
export interface GaokaoExamDetail {
  id: number;
  cohort_year: string;
  student_count: number;
  class_count: number;
  track_counts: { track: string; count: number }[];
  import_time: string;
}

// Gaokao pass-rate line (count + rate)
export interface GaokaoPassRateLine {
  count: number;
  rate: number;
}

export interface GaokaoClassPassRate {
  class_no: number;
  count: number;
  tekong?: GaokaoPassRateLine;
  benke?: GaokaoPassRateLine;
  zhuanke?: GaokaoPassRateLine;
}

export interface GaokaoComboPassRate {
  combo: string;
  count: number;
  tekong?: GaokaoPassRateLine;
  benke?: GaokaoPassRateLine;
}

export interface GaokaoCategoryPassRate {
  category: string;
  category_type: string; // '普通类' | '术科类'
  count: number;
  tekong?: GaokaoPassRateLine;
  benke?: GaokaoPassRateLine;
  zhuanke?: GaokaoPassRateLine;
}

// In-Out (进出口对比)
export interface InOutEntry {
  class_no: number;
  count: number;
  baseline_rank_avg: number;
  current_rank_avg: number;
  rank_change: number;
  improved_count: number;
  declined_count: number;
}

export interface InOutResponse {
  track_mode: string;
  physics: InOutEntry[];
  history: InOutEntry[];
}

// Trend (跨年度趋势)
export interface GaokaoTrendEntry {
  id: number;
  cohort_year: string;
  student_count: number;
  tekong_count: number;
  tekong_rate: number;
  benke_count: number;
  benke_rate: number;
  zhuanke_count: number;
  zhuanke_rate: number;
}

// Gaokao teacher stats (same shape as school TeacherStat)
export interface GaokaoTeacherStat {
  rank: number;
  name: string;
  classes: number[];
  avg_per_class: number[];
  weighted_avg: number;
  total_students: number;
}

export interface GaokaoTeacherStatsResponse {
  subject: string;
  teachers: GaokaoTeacherStat[];
}

// Filter params
export interface SchoolDashboardFilters {
  track: string;
  category: string;   // '全部' | '文化类' | '艺体类' | '港澳台'
  score_mode: string;
}

// Overview
export interface ClassOverviewEntry {
  class_no: number;
  count: number;
  total_avg: number;
}

export interface OverviewResponse {
  track: string;
  category_filter: string;
  score_mode: string;
  student_count: number;
  total_avg: number | null;
  max_score: number | null;
  min_score: number | null;
  std_dev: number | null;
  top_classes: ClassOverviewEntry[];
  bottom_classes: ClassOverviewEntry[];
}

// Avg Scores
export interface AvgScoreClass {
  rank: number;
  class_no: number;
  count: number;
  total_avg: number;
  [subject: string]: number;
}

export interface GradeAvg {
  total_avg: number;
  [subject: string]: number;
}

export interface AvgScoresResponse {
  track: string;
  category_filter: string;
  score_mode: string;
  grade_avg: GradeAvg;
  classes: AvgScoreClass[];
}

// Score Segments
export interface PassRateLine {
  count: number;
  rate: number;
}

export interface ClassPassRate {
  class_no: number;
  count: number;
  tekong?: PassRateLine;
  benke?: PassRateLine;
  zhuanke?: PassRateLine;
}

export interface ClassScoreDist {
  class_no: number;
  count: number;
  buckets: Record<string, number>;
}

export interface ScoreSegmentsResponse {
  pass_rates: { classes: ClassPassRate[] };
  score_distribution: { classes: ClassScoreDist[] };
  lines?: Array<{ line_name: string; score: number }>;
}

// Progress
export interface ProgressStudent {
  name: string;
  class_no: number;
  baseline_score: number;
  current_score: number;
  z_diff: number;
}

export interface ClassProgressSummary {
  class_no: number;
  avg_z_diff: number;
  improved_count: number;
  declined_count: number;
  total_paired: number;
}

export interface ProgressResponse {
  subject_field: string;
  baseline_exam_id: number;
  top_n: number;
  improved: ProgressStudent[];
  declined: ProgressStudent[];
  class_summary: ClassProgressSummary[];
  error?: string;
}

// Deviation
export interface StudentDeviation {
  name: string;
  class_no: number;
  deviations: {
    subject: string;
    z_score: number;
    mean_z: number;
    diff: number;
  }[];
}

export interface DeviationClassSummary {
  class_no: number;
  deviation_count: number;
}

export interface DeviationResponse {
  students: StudentDeviation[];
  class_summary: DeviationClassSummary[];
}

// Teacher Stats
export interface TeacherStat {
  rank: number;
  name: string;
  classes: number[];
  avg_per_class: number[];
  weighted_avg: number;
  total_students: number;
}

export interface TeacherStatsResponse {
  subject: string;
  teachers: TeacherStat[];
}

// Preview
export interface PreviewSampleRow {
  key: number;
  name: string;
  class_no: number;
  category: string;
  language: string;
  combo: string;
  yuwen: number | null;
  shuxue: number | null;
  yingyu: number | null;
  riyu: number | null;
  wuli: number | null;
  lishi: number | null;
  huaxue: number | null;
  shengwu: number | null;
  zhengzhi: number | null;
  dili: number | null;
}

export interface PreviewResponse {
  student_count: number;
  class_count: number;
  teacher_class_count: number;
  warnings: string[];
  abnormals: string[];
  sample_rows: PreviewSampleRow[];
}

// Gaokao preview
export interface GaokaoPreviewSampleRow {
  key: number;
  name: string;
  class_no: number;
  category: string;
  first_choice: string;
  language: string;
  combo: string;
  yuwen: number | null;
  shuxue: number | null;
  waiyu: number | null;
  wuli: number | null;
  lishi: number | null;
  huaxue: number | null;
  shengwu: number | null;
  zhengzhi: number | null;
  dili: number | null;
  yishu: number | null;
  zhongkao: number | null;
}

export interface GaokaoPreviewResponse {
  student_count: number;
  class_count: number;
  teacher_class_count: number;
  warnings: string[];
  abnormals: string[];
  sample_rows: GaokaoPreviewSampleRow[];
}

// Exam detail for header
export interface ExamDetail {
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
  baseline_exam_id?: number | null;
}
