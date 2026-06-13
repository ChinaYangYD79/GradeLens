import api from './client';
import type {
  SchoolExam,
  ExamDetail,
  OverviewResponse,
  AvgScoresResponse,
  ScoreSegmentsResponse,
  ProgressResponse,
  DeviationResponse,
  TeacherStatsResponse,
  PreviewResponse,
} from '../types';

export async function previewSchoolExam(
  scoreFile: File,
  teacherFile: File,
): Promise<PreviewResponse> {
  const formData = new FormData();
  formData.append('score_file', scoreFile);
  formData.append('teacher_file', teacherFile);
  const { data } = await api.post('/school/exams/preview', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return data;
}

export async function fetchSchoolExams(): Promise<SchoolExam[]> {
  const { data } = await api.get('/school/exams');
  return data;
}

export async function deleteSchoolExam(id: number): Promise<void> {
  await api.delete(`/school/exams/${id}`);
}

export async function fetchExamDetail(id: number): Promise<ExamDetail> {
  const { data } = await api.get(`/school/exams/${id}`);
  return data;
}

export async function fetchOverview(
  id: number,
  params: { track?: string; lang?: string; score_mode?: string; include_art?: boolean } = {}
): Promise<OverviewResponse> {
  const { data } = await api.get(`/school/exams/${id}/overview`, { params });
  return data;
}

export async function fetchAvgScores(
  id: number,
  params: { track?: string; lang?: string; score_mode?: string; include_art?: boolean } = {}
): Promise<AvgScoresResponse> {
  const { data } = await api.get(`/school/exams/${id}/avg-scores`, { params });
  return data;
}

export async function fetchScoreSegments(
  id: number,
  params: { track?: string; lang?: string; score_mode?: string } = {}
): Promise<ScoreSegmentsResponse> {
  const { data } = await api.get(`/school/exams/${id}/score-segments`, { params });
  return data;
}

export async function fetchProgress(
  id: number,
  params: { track?: string; lang?: string; score_mode?: string; top_n?: number } = {}
): Promise<ProgressResponse> {
  const { data } = await api.get(`/school/exams/${id}/progress`, { params });
  return data;
}

export async function fetchDeviation(
  id: number,
  params: { track?: string; lang?: string; score_mode?: string; threshold?: number } = {}
): Promise<DeviationResponse> {
  const { data } = await api.get(`/school/exams/${id}/deviation`, { params });
  return data;
}

export async function fetchTeacherStats(
  id: number,
  params: { subject?: string; score_mode?: string } = {}
): Promise<TeacherStatsResponse> {
  const { data } = await api.get(`/school/exams/${id}/teacher-stats`, { params });
  return data;
}
