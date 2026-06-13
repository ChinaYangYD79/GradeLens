import api from './client';
import type { GaokaoExam } from '../types';

export async function fetchGaokaoExams(): Promise<GaokaoExam[]> {
  const { data } = await api.get('/gaokao/exams');
  return data;
}

export async function deleteGaokaoExam(id: number): Promise<void> {
  await api.delete(`/gaokao/exams/${id}`);
}
