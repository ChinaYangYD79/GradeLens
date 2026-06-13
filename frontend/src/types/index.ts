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

// Filter params
export interface SchoolDashboardFilters {
  track: string;
  lang: string;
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
  language: string;
  score_mode: string;
  include_art: boolean;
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
  language: string;
  score_mode: string;
  include_art: boolean;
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
