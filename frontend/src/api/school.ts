import api from './client';
import type { SchoolExam } from '../types';

export async function fetchSchoolExams(): Promise<SchoolExam[]> {
  const { data } = await api.get('/school/exams');
  return data;
}

export async function deleteSchoolExam(id: number): Promise<void> {
  await api.delete(`/school/exams/${id}`);
}
