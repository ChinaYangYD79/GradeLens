import api from './client';
import type {
  GaokaoExam,
  GaokaoExamDetail,
  GaokaoClassPassRate,
  GaokaoComboPassRate,
  GaokaoCategoryPassRate,
  InOutResponse,
  GaokaoTrendEntry,
  GaokaoTeacherStatsResponse,
  GaokaoPreviewResponse,
} from '../types';

// ─── CRUD ────────────────────────────────────────────────────────────────────

export async function previewGaokaoExam(
  scoreFile: File,
  teacherFile: File,
): Promise<GaokaoPreviewResponse> {
  const formData = new FormData();
  formData.append('score_file', scoreFile);
  formData.append('teacher_file', teacherFile);
  const { data } = await api.post('/gaokao/exams/preview', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return data;
}

export async function fetchGaokaoExams(): Promise<GaokaoExam[]> {
  const { data } = await api.get('/gaokao/exams');
  return data;
}

export async function fetchGaokaoExamDetail(id: number): Promise<GaokaoExamDetail> {
  const { data } = await api.get(`/gaokao/exams/${id}`);
  return data;
}

export async function deleteGaokaoExam(id: number): Promise<void> {
  await api.delete(`/gaokao/exams/${id}`);
}

// ─── Pass rates ──────────────────────────────────────────────────────────────

export async function fetchGaokaoPassRatesClass(
  id: number,
  params: { track?: string; lang?: string } = {}
): Promise<GaokaoClassPassRate[]> {
  const { data } = await api.get(`/gaokao/exams/${id}/pass-rates/class`, { params });
  return data;
}

export async function fetchGaokaoPassRatesCombo(
  id: number,
  params: { track?: string; lang?: string } = {}
): Promise<GaokaoComboPassRate[]> {
  const { data } = await api.get(`/gaokao/exams/${id}/pass-rates/combo`, { params });
  return data;
}

export async function fetchGaokaoPassRatesCategory(
  id: number,
  params: { track?: string; lang?: string } = {}
): Promise<GaokaoCategoryPassRate[]> {
  const { data } = await api.get(`/gaokao/exams/${id}/pass-rates/category`, { params });
  return data;
}

// ─── In-Out (进出口对比) ──────────────────────────────────────────────────────

export async function fetchGaokaoInOut(
  id: number,
  params: { track?: string; lang?: string; track_mode?: string } = {}
): Promise<InOutResponse> {
  const { data } = await api.get(`/gaokao/exams/${id}/in-out`, { params });
  return data;
}

// ─── Teacher stats ───────────────────────────────────────────────────────────

export async function fetchGaokaoTeacherStats(
  id: number,
  params: { track?: string; lang?: string; subject?: string } = {}
): Promise<GaokaoTeacherStatsResponse> {
  const { data } = await api.get(`/gaokao/exams/${id}/teacher-stats`, { params });
  return data;
}

// ─── Trend (跨年度趋势) ──────────────────────────────────────────────────────

export async function fetchGaokaoTrend(
  params: { cohort_years?: string; metrics?: string } = {}
): Promise<GaokaoTrendEntry[]> {
  const { data } = await api.get('/gaokao/trend', { params });
  return data;
}
