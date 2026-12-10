const BACKEND_URL = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');
const API_BASE = BACKEND_URL ? `${BACKEND_URL}/api` : '/api';

export function getToken() {
  return localStorage.getItem('falahiyya_token');
}

export function setAuth(token, user) {
  localStorage.setItem('falahiyya_token', token);
  localStorage.setItem('falahiyya_user', JSON.stringify(user));
}

export function clearAuth() {
  localStorage.removeItem('falahiyya_token');
  localStorage.removeItem('falahiyya_user');
}

export function getStoredUser() {
  try {
    const raw = localStorage.getItem('falahiyya_user');
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

async function request(path, options = {}) {
  const token = getToken();
  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {}),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.message || `Request failed (${res.status})`);
    err.status = res.status;
    throw err;
  }
  return data;
}

export async function downloadPdf(path, filename) {
  const token = getToken();
  const headers = {};
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  const res = await fetch(`${API_BASE}${path}`, { headers });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.message || `Failed to download PDF (${res.status})`);
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export const api = {
  // Public
  getClasses: () => request('/public/classes'),
  getExamNames: () => request('/public/exam-names'),
  getPublishedExam: () => request('/public/published-exam'),
  getHallTicket: (regNo, examNameId) =>
    request(
      `/public/hall-ticket/${encodeURIComponent(regNo)}${
        examNameId ? `?examNameId=${encodeURIComponent(examNameId)}` : ''
      }`
    ),
  getResult: (regNo) => request(`/public/result/${encodeURIComponent(regNo)}`),
  getResultByLookup: ({ regNo, dob, examNameId }) => {
    const params = new URLSearchParams({ regNo, dob });
    if (examNameId) params.set('examNameId', examNameId);
    return request(`/public/result-lookup?${params.toString()}`);
  },
  getClassSlip: (classId, examNameId) =>
    request(
      `/public/class-slip/${encodeURIComponent(classId)}${
        examNameId ? `?examNameId=${encodeURIComponent(examNameId)}` : ''
      }`
    ),
  getClassResults: (classId, examNameId) =>
    request(
      `/public/class-results/${encodeURIComponent(classId)}${
        examNameId ? `?examNameId=${encodeURIComponent(examNameId)}` : ''
      }`
    ),

  // Auth
  login: (identifier, password) =>
    request('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ identifier, password }),
    }),
  me: () => request('/auth/me'),

  // Admin
  getAcademicYears: () => request('/admin/academic-years'),
  createAcademicYear: (payload) =>
    request('/admin/academic-years', { method: 'POST', body: JSON.stringify(payload) }),
  updateAcademicYear: (id, payload) =>
    request(`/admin/academic-years/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  activateAcademicYear: (id) =>
    request(`/admin/academic-years/${id}/activate`, { method: 'PUT' }),
  deleteAcademicYear: (id) =>
    request(`/admin/academic-years/${id}`, { method: 'DELETE' }),
  getStats: () => request('/admin/stats'),
  getStaff: () => request('/admin/staff'),
  createStaff: (payload) =>
    request('/admin/staff', { method: 'POST', body: JSON.stringify(payload) }),
  updateStaff: (id, payload) =>
    request(`/admin/staff/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  deleteStaff: (id) => request(`/admin/staff/${id}`, { method: 'DELETE' }),
  getClassDetails: (id) => request(`/admin/classes/${id}`),
  createClass: (payload) =>
    request('/admin/classes', { method: 'POST', body: JSON.stringify(payload) }),
  updateClass: (id, payload) =>
    request(`/admin/classes/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  deleteClass: (id) => request(`/admin/classes/${id}`, { method: 'DELETE' }),
  getStudents: ({ classId, search } = {}) => {
    const params = new URLSearchParams();
    if (classId) params.set('classId', classId);
    if (search) params.set('search', search);
    const qs = params.toString();
    return request(`/admin/students${qs ? `?${qs}` : ''}`);
  },
  getNextRegNo: () => request('/admin/students/next-reg-no'),
  createStudent: (payload) =>
    request('/admin/students', { method: 'POST', body: JSON.stringify(payload) }),
  updateStudent: (id, payload) =>
    request(`/admin/students/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  deleteStudent: (id) => request(`/admin/students/${id}`, { method: 'DELETE' }),
  promoteStudents: (payload) =>
    request('/admin/students/promote', { method: 'POST', body: JSON.stringify(payload) }),
  getBulkHallTickets: (classId, examNameId) =>
    request(
      `/admin/hall-tickets/class/${encodeURIComponent(classId)}${
        examNameId ? `?examNameId=${encodeURIComponent(examNameId)}` : ''
      }`
    ),
  getSubjects: () => request('/admin/subjects'),
  createSubject: (payload) =>
    request('/admin/subjects', { method: 'POST', body: JSON.stringify(payload) }),
  updateSubject: (id, payload) =>
    request(`/admin/subjects/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  deleteSubject: (id) => request(`/admin/subjects/${id}`, { method: 'DELETE' }),
  createExamName: (payload) =>
    request('/admin/exam-names', {
      method: 'POST',
      body: JSON.stringify(typeof payload === 'string' ? { name: payload } : payload),
    }),
  updateExamName: (id, payload) =>
    request(`/admin/exam-names/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  publishExamResult: (id) =>
    request(`/admin/exam-names/${id}/publish`, { method: 'PUT' }),
  deleteExamName: (id) => request(`/admin/exam-names/${id}`, { method: 'DELETE' }),
  getSchedules: (examNameId, classId) => {
    const params = new URLSearchParams();
    if (examNameId) params.set('examNameId', examNameId);
    if (classId) params.set('classId', classId);
    return request(`/admin/schedules?${params.toString()}`);
  },
  saveSchedule: (payload) =>
    request('/admin/schedules', { method: 'PUT', body: JSON.stringify(payload) }),
  getStudentExams: (studentId, examNameId) => {
    const params = new URLSearchParams({ studentId });
    if (examNameId) params.set('examNameId', examNameId);
    return request(`/admin/exams?${params.toString()}`);
  },
  addStudentExam: (payload) =>
    request('/admin/exams', { method: 'POST', body: JSON.stringify(payload) }),
  updateStudentExam: (id, payload) =>
    request(`/admin/exams/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  deleteStudentExam: (id) => request(`/admin/exams/${id}`, { method: 'DELETE' }),
  getClassAttendance: (classId, academicYearId) => {
    const params = new URLSearchParams({ classId });
    if (academicYearId) params.set('academicYearId', academicYearId);
    return request(`/admin/attendance?${params.toString()}`);
  },
  saveClassAttendance: (payload) =>
    request('/admin/attendance', { method: 'PUT', body: JSON.stringify(payload) }),
  getSeatAllocation: (examNameId) =>
    request(`/admin/seat-allocation?examNameId=${encodeURIComponent(examNameId)}`),
  generateSeatAllocation: (payload) =>
    request('/admin/seat-allocation/generate', { method: 'POST', body: JSON.stringify(payload) }),
};
