import axios from 'axios';
import type {
  AdminOverviewResponse,
  AdminUserRow,
  Certificate,
  CourseDetailResponse,
  CourseLevel,
  CourseSummary,
  DashboardResponse,
  Lesson,
  LessonQuiz,
  LessonType,
  PublicUser,
  QuizSubmitResponse,
  UserRole
} from '../types/lms';

export const API_BASE_URL = (
  import.meta.env.PUBLIC_API_URL || 'http://localhost:4000/api'
)
  .trim()
  .replace(/\/+$/, '');

export function getVideoStreamProxyUrl(videoUrl: string): string {
  return `${API_BASE_URL}/media/stream?url=${encodeURIComponent(videoUrl)}`;
}

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 10000,
  withCredentials: true
});

export function getApiErrorMessage(error: unknown, fallback = 'Ocurrió un error inesperado.'): string {
  if (axios.isAxiosError(error)) {
    const data = error.response?.data as { error?: string } | undefined;
    if (data?.error) return data.error;
    if (error.code === 'ERR_NETWORK') {
      return 'No se pudo conectar con el servidor EduGane (puerto 4000).';
    }
  }
  if (error instanceof Error && error.message) return error.message;
  return fallback;
}

// Auth
export async function login(cedula: string, password: string): Promise<{ user: PublicUser }> {
  const { data } = await apiClient.post<{ user: PublicUser }>('/auth/login', {
    cedula,
    password
  });
  return data;
}

export async function logout(): Promise<void> {
  await apiClient.post('/auth/logout');
}

export async function fetchCurrentUser(): Promise<PublicUser> {
  const { data } = await apiClient.get<{ user: PublicUser }>('/auth/me');
  return data.user;
}

// Dashboard & Courses
export async function fetchDashboard(): Promise<DashboardResponse> {
  const { data } = await apiClient.get<DashboardResponse>('/me/dashboard');
  return data;
}

export async function fetchCourses(params?: {
  search?: string;
  category?: string;
  level?: string;
  includeDrafts?: boolean;
}): Promise<{ courses: CourseSummary[]; categories: string[] }> {
  const { data } = await apiClient.get<{ courses: CourseSummary[]; categories: string[] }>(
    '/courses',
    { params }
  );
  return data;
}

export async function fetchCourseDetail(courseId: string): Promise<CourseDetailResponse> {
  const { data } = await apiClient.get<CourseDetailResponse>(`/courses/${courseId}`);
  return data;
}

export async function enrollInCourse(courseId: string): Promise<void> {
  await apiClient.post(`/courses/${courseId}/enroll`);
}

export async function completeLesson(courseId: string, lessonId: string): Promise<{
  completedCount: number;
  totalCount: number;
  progressPercent: number;
  courseCompleted: boolean;
  certificate: Certificate | null;
}> {
  const { data } = await apiClient.post(`/courses/${courseId}/lessons/${lessonId}/complete`);
  return data;
}

export async function submitQuiz(
  courseId: string,
  lessonId: string,
  answers: number[]
): Promise<QuizSubmitResponse> {
  const { data } = await apiClient.post<QuizSubmitResponse>(
    `/courses/${courseId}/lessons/${lessonId}/quiz`,
    { answers }
  );
  return data;
}

export async function fetchCertificateByCode(code: string): Promise<Certificate> {
  const { data } = await apiClient.get<{ certificate: Certificate }>(`/certificates/${code}`);
  return data.certificate;
}

// Admin & Instructor
export async function fetchAdminOverview(): Promise<AdminOverviewResponse> {
  const { data } = await apiClient.get<AdminOverviewResponse>('/admin/overview');
  return data;
}

export async function fetchAdminUsers(): Promise<AdminUserRow[]> {
  const { data } = await apiClient.get<{ users: AdminUserRow[] }>('/admin/users');
  return data.users;
}

export async function updateUserRole(userId: string, role: UserRole): Promise<PublicUser> {
  const { data } = await apiClient.patch<{ user: PublicUser }>(`/admin/users/${userId}/role`, {
    role
  });
  return data.user;
}

export async function createAdminUser(payload: {
  name: string;
  cedula: string;
  password: string;
  role: UserRole;
  department?: string;
  email?: string;
  courseIds?: string[];
}): Promise<PublicUser> {
  const { data } = await apiClient.post<{ user: PublicUser }>('/admin/users', payload);
  return data.user;
}

export async function deleteAdminUser(userId: string): Promise<void> {
  await apiClient.delete(`/admin/users/${userId}`);
}

export interface DepartmentItem {
  id: string;
  name: string;
  createdAt: string;
  usersCount: number;
}

export async function fetchAdminDepartments(): Promise<DepartmentItem[]> {
  const { data } = await apiClient.get<{ departments: DepartmentItem[] }>('/admin/departments');
  return data.departments;
}

export async function createAdminDepartment(name: string): Promise<DepartmentItem> {
  const { data } = await apiClient.post<{ department: DepartmentItem }>('/admin/departments', {
    name
  });
  return data.department;
}

export async function deleteAdminDepartment(id: string): Promise<void> {
  await apiClient.delete(`/admin/departments/${id}`);
}

export interface BulkImportPreviewRow {
  rowNumber: number;
  name: string;
  cedula: string;
  department: string;
  email: string;
  role: UserRole;
  generatedPassword: string;
  status: 'new' | 'existing' | 'invalid';
  reason: string | null;
  existingUserId: string | null;
}

export interface BulkImportPreviewResponse {
  fileName: string;
  totalRows: number;
  validCount: number;
  existingCount: number;
  invalidCount: number;
  rows: BulkImportPreviewRow[];
}

export interface BulkImportExecuteResponse {
  createdCount: number;
  existingAssignedCount: number;
  skippedCount: number;
  coursesAssignedCount: number;
  createdUsers: Array<{
    id: string;
    name: string;
    cedula: string;
    department: string;
    role: UserRole;
    initialPassword: string;
  }>;
  skippedRows: Array<{
    cedula: string;
    name: string;
    reason: string;
  }>;
}

export function getUsersImportTemplateUrl(): string {
  return `${API_BASE_URL}/admin/users/import/template`;
}

export async function previewUsersExcelImport(file: File): Promise<BulkImportPreviewResponse> {
  const { data } = await apiClient.post<BulkImportPreviewResponse>(
    '/admin/users/import/preview',
    file,
    {
      headers: {
        'Content-Type': 'application/octet-stream',
        'X-File-Name': encodeURIComponent(file.name)
      },
      timeout: 30000
    }
  );
  return data;
}

export async function executeUsersExcelImport(payload: {
  users: Array<{
    name: string;
    cedula: string;
    department?: string;
    email?: string;
    role: UserRole;
  }>;
  courseIds: string[];
  assignToExisting?: boolean;
}): Promise<BulkImportExecuteResponse> {
  const { data } = await apiClient.post<BulkImportExecuteResponse>('/admin/users/import', payload, {
    timeout: 60000
  });
  return data;
}

export async function fetchCourseAssignments(courseId: string): Promise<string[]> {
  const { data } = await apiClient.get<{ courseId: string; assignedUserIds: string[] }>(
    `/admin/courses/${courseId}/assignments`
  );
  return data.assignedUserIds;
}

export async function saveCourseAssignments(
  courseId: string,
  userIds: string[]
): Promise<string[]> {
  const { data } = await apiClient.put<{ courseId: string; assignedUserIds: string[] }>(
    `/admin/courses/${courseId}/assignments`,
    { userIds }
  );
  return data.assignedUserIds;
}

export async function fetchUserAssignments(userId: string): Promise<string[]> {
  const { data } = await apiClient.get<{ userId: string; assignedCourseIds: string[] }>(
    `/admin/users/${userId}/assignments`
  );
  return data.assignedCourseIds;
}

export async function saveUserAssignments(
  userId: string,
  courseIds: string[]
): Promise<string[]> {
  const { data } = await apiClient.put<{ userId: string; assignedCourseIds: string[] }>(
    `/admin/users/${userId}/assignments`,
    { courseIds }
  );
  return data.assignedCourseIds;
}

export async function authorizeQuizAttempt(payload: {
  userId: string;
  courseId: string;
  lessonId: string;
  extraAttempts?: number;
}): Promise<{
  attemptsUsed: number;
  maxAttempts: number;
  extraAttemptsGranted: number;
  totalAllowedAttempts: number;
  remainingAttempts: number;
}> {
  const { data } = await apiClient.post('/admin/quiz-attempts/authorize', payload);
  return data;
}

export async function createCourse(payload: {
  title: string;
  subtitle: string;
  description: string;
  category: string;
  level: CourseLevel;
  durationMinutes: number;
  coverGradient?: string;
  published?: boolean;
}): Promise<{ course: CourseSummary }> {
  const { data } = await apiClient.post<{ course: CourseSummary }>('/courses', payload);
  return data;
}

export async function updateCourse(
  courseId: string,
  payload: Partial<{
    title: string;
    subtitle: string;
    description: string;
    category: string;
    level: CourseLevel;
    durationMinutes: number;
    coverGradient: string;
    published: boolean;
  }>
): Promise<CourseSummary> {
  const { data } = await apiClient.put<{ course: CourseSummary }>(`/courses/${courseId}`, payload);
  return data.course;
}

export async function deleteCourse(courseId: string): Promise<void> {
  await apiClient.delete(`/courses/${courseId}`);
}

export async function createModule(
  courseId: string,
  payload: { title: string; description: string; orderIndex?: number }
): Promise<void> {
  await apiClient.post(`/courses/${courseId}/modules`, payload);
}

export async function updateModule(
  moduleId: string,
  payload: { title?: string; description?: string; orderIndex?: number }
): Promise<void> {
  await apiClient.put(`/modules/${moduleId}`, payload);
}

export async function deleteModule(moduleId: string): Promise<void> {
  await apiClient.delete(`/modules/${moduleId}`);
}

export async function createLesson(
  moduleId: string,
  payload: {
    title: string;
    type: LessonType;
    durationMinutes: number;
    content: string;
    videoUrl?: string | null;
    resourceUrl?: string | null;
    resourceLabel?: string | null;
    quiz?: LessonQuiz | null;
  }
): Promise<{ lesson: Lesson }> {
  const { data } = await apiClient.post<{ lesson: Lesson }>(
    `/modules/${moduleId}/lessons`,
    payload
  );
  return data;
}

export async function updateLesson(
  lessonId: string,
  payload: Partial<{
    title: string;
    type: LessonType;
    durationMinutes: number;
    content: string;
    videoUrl: string | null;
    resourceUrl: string | null;
    resourceLabel: string | null;
    quiz: LessonQuiz | null;
  }>
): Promise<{ lesson: Lesson }> {
  const { data } = await apiClient.put<{ lesson: Lesson }>(`/lessons/${lessonId}`, payload);
  return data;
}

export async function deleteLesson(lessonId: string): Promise<void> {
  await apiClient.delete(`/lessons/${lessonId}`);
}

export interface MinioStatusResponse {
  ok: boolean;
  endpoint: string;
  port: number;
  bucket: string;
  statusCode: number | null;
  message: string;
}

export async function fetchMinioStatus(): Promise<MinioStatusResponse> {
  const { data } = await apiClient.get<MinioStatusResponse>('/media/status');
  return data;
}

export interface UploadedVideoResponse {
  url: string;
  key: string;
  bucket: string;
  sizeBytes: number;
  contentType: string;
}

export async function uploadLessonVideo(
  file: File,
  onProgress?: (percent: number) => void
): Promise<UploadedVideoResponse> {
  const { data } = await apiClient.post<UploadedVideoResponse>('/media/videos/upload', file, {
    headers: {
      'Content-Type': file.type || 'video/mp4',
      'X-File-Name': encodeURIComponent(file.name)
    },
    timeout: 0,
    onUploadProgress: (event) => {
      if (onProgress && event.total && event.total > 0) {
        onProgress(Math.min(100, Math.round((event.loaded / event.total) * 100)));
      }
    }
  });
  return data;
}
