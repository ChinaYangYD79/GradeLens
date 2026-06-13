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
