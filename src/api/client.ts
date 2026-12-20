import { serializeKnowledgeGraph } from '../features/graph/graphSerializer';
import type {
  AdminAnnouncementRecord, AdminCourseOption, AdminCourseRecord, AdminEnrollment, AdminStats, AdminStudentOption, AdminUser, Announcement, Assignment, AssignmentSubmissionRecord,
  AttendanceSession, ChapterLessonItem, ClusterView, ConversationMessage, ConversationSummary,
  CourseFile, CourseGraphDraftSummary, CourseOutlineData, CourseOverallGrade, CourseRecommendation, CourseRelationItem, CreateAnnouncementInput, CreateAssignmentInput, CreateAttendanceSessionInput,
  CreateConversationInput, CreateQuizInput, CreateTeacherCourseInput, DashboardData, HeatSpot, HomeSlide,
  KnowledgeEdgeType, KnowledgeGraphData, KnowledgeNodeType,
  LearningOutcome, LoginHeroStat, MessageContact, MessagePreview, NodeDetail, NodeEditorData,
  NotificationRecord, OutlineDraftResponse, PdfFile, ProfileDetails, ProfileRecord, PublicationStatusResponse, PublishCourseResponse, QueueSummary, Quiz, QuizAttempt, RelationEndpointOption, ReviewDecision, Role, RosterStudent, StudentAttendanceData,
  StudentCourse, StudentGradeItem, StudentGraph, StudentLearningPath, StudentLearningProfile, SubmitAssignmentInput, SubmitQuizInput, TeacherCourse,
  TeacherCourseTopic, TeacherGradeRow, TeacherGraphData, UpdateAnnouncementInput, UpdateAssignmentInput, UpdateAttendanceSessionInput, UpdateGradebookRowInput, UpdateTeacherCourseInput, User, WorkflowJobResponse,
  AdaptiveCourseSettings, CourseUsageSummary, SourceReadinessResponse, Step3SnapshotSummary, Step3WorkspaceResponse,
  ConceptQuiz, ContentHistoryItem, ContentItem, CourseConceptsContentOverview, UpsertConceptQuizInput,
  CourseOnboardingConfig, StudentOnboardingResult, MasterGraphBridge,
} from '../types';

import type {
  CrossCourseComparisonInput, CrossCourseDecisions, CrossCourseEdge, CycleRepairProposal,
  SyllabusRevision, SyllabusRevisionApproval,
} from '../types/semesterAuthoring';
import type { AcademicAction, AcademicCatalog } from '../features/academic/model';

export const BASE_URL = import.meta.env.VITE_API_BASE_URL ?? import.meta.env.VITE_API_URL ?? '/api';
const sessionKey = 'g4lms.user';

export class ApiError extends Error {
  constructor(message: string, public readonly status: number, public readonly code?: string, public readonly details?: Record<string, unknown>) {
    super(message);
    this.name = 'ApiError';
  }
}

let refreshInFlight: Promise<User | null> | null = null;

async function tryRefreshSession(): Promise<User | null> {
  if (refreshInFlight) return refreshInFlight;
  refreshInFlight = (async () => {
    try {
      const response = await fetch(`${BASE_URL}/auth/refresh`, {
        method: 'POST',
        credentials: 'include',
      });
      if (!response.ok) return null;
      const data = (await response.json()) as { user: Omit<User, 'accessToken'>; accessToken: string };
      const refreshed: User = { ...data.user, accessToken: data.accessToken };
      localStorage.setItem(sessionKey, JSON.stringify(refreshed));
      window.dispatchEvent(new Event('g4lms:user-updated'));
      return refreshed;
    } catch {
      return null;
    } finally {
      refreshInFlight = null;
    }
  })();
  return refreshInFlight;
}

async function request<T>(path: string, init: RequestInit = {}, _retried = false): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !(init.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  const user = readUser(sessionKey);
  if (user?.accessToken) headers.set('Authorization', `Bearer ${user.accessToken}`);
  const response = await fetch(`${BASE_URL}${path}`, {
    ...init,
    headers,
    credentials: init.credentials ?? 'include',
  });
  if (response.status === 401 && !path.endsWith('/auth/login') && !path.endsWith('/auth/refresh')) {
    if (!_retried) {
      const refreshed = await tryRefreshSession();
      if (refreshed?.accessToken) {
        return request<T>(path, init, true);
      }
    }
    localStorage.removeItem(sessionKey);
    window.dispatchEvent(new Event('g4lms:unauthorized'));
  }
  if (response.status === 204) return undefined as T;
  const contentType = response.headers.get('content-type') ?? '';
  if (response.ok && contentType.includes('application/pdf')) return await response.blob() as T;
  const payload: unknown = contentType.includes('application/json')
    ? await response.json()
    : await response.text();
  if (!response.ok) {
    const error = payload && typeof payload === 'object' ? payload as Record<string, unknown> : {};
    const detail = error.detail;
    const fields = detail && typeof detail === 'object' && !Array.isArray(detail)
      ? { ...error, ...detail } : error;
    const code = typeof fields.code === 'string' ? fields.code : undefined;
    const validation = Array.isArray(fields.errors) ? fields.errors : Array.isArray(detail) ? detail : [];
    const messages = validation.map((item: unknown) => {
      if (typeof item === 'string') return item;
      if (!item || typeof item !== 'object') return '';
      const data = item as Record<string, unknown>;
      return [data.code, data.message ?? data.msg ?? data.detail]
        .filter((value): value is string => typeof value === 'string').join(': ');
    });
    const knownMessage = {
      invalid_lesson_week: 'Tuần dự kiến nằm ngoài lịch được chấp nhận cho chương.',
      lesson_week_confirmation_required: 'Cần xác nhận tuần dự kiến trước khi ghép chương.',
      RELEASE_TERM_MUST_ADVANCE: 'Học kỳ phát hành phải sau học kỳ của bản phát hành gần nhất.',
      PUBLISH_VALIDATION_FAILED: 'Bản nháp chưa đủ điều kiện phát hành.',
      chapter_requires_review: 'Cần rà soát các chương bị ảnh hưởng trước khi phát hành.',
      chapter_disposition_required: 'Cần chọn phương án cho các chương cũ còn học liệu.',
      chapter_source_disposition_incomplete: 'Cần xử lý các trang học liệu còn thiếu phương án.',
    }[code ?? ''];
    const serverMessage = [fields.message, detail].find((value): value is string => typeof value === 'string');
    const fallback = response.status === 409
      ? 'Dữ liệu đã thay đổi hoặc có xung đột. Hãy tải lại bản nháp và rà soát.'
      : `Yêu cầu thất bại (${response.status}).`;
    throw new ApiError(
      [knownMessage ?? serverMessage ?? fallback, knownMessage ? serverMessage : undefined, ...messages]
        .filter(Boolean).join(' '),
      response.status, code, fields,
    );
  }
  return payload as T;
}

function readUser(key: string): User | null {
  try {
    const rawUser = localStorage.getItem(key);
    const user = rawUser ? JSON.parse(rawUser) as User : null;
    if (!user || !user.accessToken) return null;
    return user;
  } catch {
    return null;
  }
}

export const getStoredUser = () => readUser(sessionKey);

export function storeUser(user: User | null): void {
  if (user) localStorage.setItem(sessionKey, JSON.stringify(user));
  else localStorage.removeItem(sessionKey);
}

const json = (method: string, body: unknown): RequestInit => ({
  method,
  body: JSON.stringify(body),
});

const coursePath = (id: string) => `/courses/${encodeURIComponent(id)}`;
const chapterPath = (id: string, chapter: string) => `${coursePath(id)}/chapters/${encodeURIComponent(chapter)}`;

function authoringRequest<T>(path: string, init?: RequestInit) {
  return request<T>(path, init);
}

function authoringJob<T>(path: string, input: unknown, key: string) {
  return authoringRequest<T>(path, { ...json('POST', input), headers: { 'Idempotency-Key': key } });
}

export const api = {
  login: async (identity: string, password: string, role?: Role): Promise<User> => {
    if (!password.trim()) throw new ApiError('Nhập mật khẩu để đăng nhập Core LMS.', 400);
    const response = await request<{ user: Omit<User, 'accessToken'>; accessToken: string }>(
      '/auth/login',
      json('POST', role ? { identity, password, role } : { identity, password }),
    );
    return { ...response.user, accessToken: response.accessToken };
  },
  logout: (): Promise<void> => request('/auth/logout', { method: 'POST' }),
  getDashboard: (): Promise<DashboardData> => request('/dashboard'),
  getHomeSlides: (): Promise<HomeSlide[]> => request('/home/slides'),
  getLoginHeroStats: (): Promise<LoginHeroStat[]> => request('/home/login-stats'),
  getProfileDetails: async (role: Role): Promise<ProfileDetails> => {
    const rec = await request<ProfileRecord>('/me/profile');
    return {
      id: rec.studentCode ?? rec.staffCode ?? rec.id,
      labelVi: role === 'student' ? 'Khoa / Ngành' : 'Khoa / Bộ môn',
      labelEn: role === 'student' ? 'Faculty' : 'Department',
      fieldVi: rec.faculty || '—',
      fieldEn: rec.faculty || '—',
      extra: role === 'student' ? (rec.classYear || '—') : (rec.title || '—'),
    };
  },
  getMyProfile: (): Promise<ProfileRecord> => request('/me/profile'),
  updateMyProfile: (input: { fullName: string; dateOfBirth: string | null }): Promise<ProfileRecord> =>
    request('/me/profile', json('PATCH', input)),
  // TODO(BE-CONTRACT): Replace with Core LMS program catalog endpoints (FR02 / UC-DT-01..03) once available.
  getAcademicCatalog: async (): Promise<AcademicCatalog | null> => null,
  updateAcademicCatalog: async (_action: AcademicAction): Promise<AcademicCatalog> => {
    throw new ApiError('Core LMS chưa bàn giao hợp đồng API cho thao tác quản trị chương trình này.', 503);
  },
  changePassword: (input: { currentPassword: string; newPassword: string }): Promise<{ user: User; accessToken: string }> =>
    request('/auth/change-password', json('POST', input)),
  getAdminUsers: (): Promise<AdminUser[]> => request('/admin/users'),
  createAdminUser: (input: {
    email: string;
    fullName: string;
    role: Role;
    initialPassword: string;
  }): Promise<AdminUser> => request('/admin/users', json('POST', input)),
  updateAdminUser: (
    userId: string,
    input: { fullName?: string; email?: string; role?: Role; active?: boolean },
  ): Promise<AdminUser> => request(`/admin/users/${encodeURIComponent(userId)}`, json('PATCH', input)),
  resetAdminUserPassword: (userId: string, temporaryPassword: string): Promise<void> =>
    request(`/admin/users/${encodeURIComponent(userId)}/reset-password`, json('POST', { temporaryPassword })),
  deleteAdminUser: (userId: string): Promise<void> =>
    request(`/admin/users/${encodeURIComponent(userId)}`, { method: 'DELETE' }),
  getAdminEnrollments: (): Promise<{
    students: AdminStudentOption[];
    courses: AdminCourseOption[];
    enrollments: AdminEnrollment[];
  }> => request('/admin/enrollments'),
  createAdminEnrollment: (input: { studentId: string; courseId: string }): Promise<AdminEnrollment> =>
    request('/admin/enrollments', json('POST', input)),
  deleteAdminEnrollment: (enrollmentId: string): Promise<void> =>
    request(`/admin/enrollments/${encodeURIComponent(enrollmentId)}`, { method: 'DELETE' }),
  getAdminStats: (): Promise<AdminStats> => request('/admin/stats'),
  getAdminCourses: (): Promise<AdminCourseRecord[]> => request('/admin/courses'),
  createAdminCourse: (input: {
    code: string;
    title: string;
    description?: string;
    faculty: string;
    semester?: string;
    year?: number;
    theme?: TeacherCourse['theme'];
    published?: boolean;
    lecturerId?: string | null;
  }): Promise<AdminCourseRecord> => request('/admin/courses', json('POST', input)),
  updateAdminCourse: (courseId: string, input: UpdateTeacherCourseInput): Promise<AdminCourseRecord> =>
    request(`/admin/courses/${encodeURIComponent(courseId)}`, json('PATCH', input)),
  deleteAdminCourse: (courseId: string): Promise<void> =>
    request(`/admin/courses/${encodeURIComponent(courseId)}`, { method: 'DELETE' }),
  getAdminAnnouncements: (): Promise<AdminAnnouncementRecord[]> => request('/admin/announcements'),
  createAdminAnnouncement: (input: {
    title: string;
    body: string;
    courseId?: string | null;
    isGlobal?: boolean;
    status?: 'draft' | 'published';
  }): Promise<AdminAnnouncementRecord> => request('/admin/announcements', json('POST', input)),
  updateAdminAnnouncement: (
    announcementId: string,
    input: { title?: string; body?: string; status?: 'draft' | 'published'; isGlobal?: boolean },
  ): Promise<AdminAnnouncementRecord> =>
    request(`/admin/announcements/${encodeURIComponent(announcementId)}`, json('PATCH', input)),
  deleteAdminAnnouncement: (announcementId: string): Promise<void> =>
    request(`/admin/announcements/${encodeURIComponent(announcementId)}`, { method: 'DELETE' }),
  getHomeAnnouncements: (): Promise<AdminAnnouncementRecord[]> =>
    request('/home/announcements'),
  getNotifications: (): Promise<NotificationRecord[]> =>
    request('/notifications'),
  markNotificationsRead: (): Promise<void> =>
    request('/notifications/read-all', json('POST', {})),
  getMessages: (): Promise<MessagePreview[]> =>
    request('/messages'),
  getConversations: (): Promise<ConversationSummary[]> =>
    request('/conversations'),
  getMessageContacts: (): Promise<MessageContact[]> =>
    request('/conversations/contacts'),
  getConversationMessages: (conversationId: string): Promise<ConversationMessage[]> =>
    request(`/conversations/${encodeURIComponent(conversationId)}/messages`),
  createConversation: async (input: CreateConversationInput): Promise<ConversationSummary> =>
    request('/conversations', json('POST', input)),
  sendMessage: async (conversationId: string, body: string): Promise<ConversationMessage> =>
    request(`/conversations/${encodeURIComponent(conversationId)}/messages`, json('POST', { body })),
  markConversationRead: (conversationId: string): Promise<void> =>
    request(`/conversations/${encodeURIComponent(conversationId)}/read`, json('PATCH', {})),
  getStudentCourses: (): Promise<StudentCourse[]> =>
    request('/student/courses'),
  getTeacherCourses: (): Promise<TeacherCourse[]> =>
    request('/teacher/courses'),
  createTeacherCourse: (input: CreateTeacherCourseInput): Promise<TeacherCourse> =>
    request('/teacher/courses', json('POST', input)),
  updateTeacherCourse: (courseId: string, input: UpdateTeacherCourseInput): Promise<TeacherCourse> =>
    request(`/teacher/courses/${encodeURIComponent(courseId)}`, json('PATCH', input)),
  deleteTeacherCourse: (courseId: string): Promise<void> =>
    request(`/teacher/courses/${encodeURIComponent(courseId)}`, { method: 'DELETE' }),
  getCourseSections: (courseId: string) =>
    request(`/courses/${encodeURIComponent(courseId)}/sections`),
  createCourseSection: (courseId: string, input: { titleVi: string; titleEn?: string }) =>
    request(`/courses/${encodeURIComponent(courseId)}/sections`, json('POST', input)),
  getStudentGrades: (courseId: string): Promise<StudentGradeItem[]> =>
    request(`/student/courses/${encodeURIComponent(courseId)}/grades`),
  getStudentGradeSummary: (): Promise<CourseOverallGrade[]> =>
    request('/student/grades'),
  getStudentAttendance: (courseId: string): Promise<StudentAttendanceData> =>
    request(`/student/courses/${encodeURIComponent(courseId)}/attendance`),
  getTeacherAttendance: (courseId: string): Promise<AttendanceSession[]> =>
    request(`/teacher/courses/${encodeURIComponent(courseId)}/attendance`),
  createAttendanceSession: (courseId: string, input: CreateAttendanceSessionInput): Promise<AttendanceSession> =>
    request(`/teacher/courses/${encodeURIComponent(courseId)}/attendance/sessions`, json('POST', input)),
  updateAttendanceSession: (
    courseId: string,
    sessionId: string,
    input: UpdateAttendanceSessionInput,
  ): Promise<AttendanceSession> =>
    request(`/teacher/courses/${encodeURIComponent(courseId)}/attendance/sessions/${encodeURIComponent(sessionId)}`, json('PATCH', input)),
  deleteAttendanceSession: (courseId: string, sessionId: string): Promise<void> =>
    request(`/teacher/courses/${encodeURIComponent(courseId)}/attendance/sessions/${encodeURIComponent(sessionId)}`, { method: 'DELETE' }),
  getTeacherRoster: (courseId: string): Promise<RosterStudent[]> =>
    request(`/teacher/courses/${encodeURIComponent(courseId)}/students`),
  getTeacherGradebook: (courseId: string): Promise<TeacherGradeRow[]> =>
    request(`/teacher/courses/${encodeURIComponent(courseId)}/gradebook`),
  updateTeacherGradebookRow: (
    courseId: string,
    studentId: string,
    input: UpdateGradebookRowInput,
  ): Promise<TeacherGradeRow> =>
    request(`/teacher/courses/${encodeURIComponent(courseId)}/gradebook/${encodeURIComponent(studentId)}`, json('PATCH', input)),
  getTeacherCourseTopics: (courseId: string): Promise<TeacherCourseTopic[]> =>
    request(`/teacher/courses/${encodeURIComponent(courseId)}/topics`),
  getAssignments: (courseId: string, role: Role): Promise<Assignment[]> =>
    request(`/${role}/courses/${encodeURIComponent(courseId)}/assignments`),
  getAnnouncements: (courseId: string, role: Role): Promise<Announcement[]> =>
    request(`/${role}/courses/${encodeURIComponent(courseId)}/announcements`),
  createAnnouncement: (courseId: string, input: CreateAnnouncementInput): Promise<Announcement> =>
    request(`/teacher/courses/${encodeURIComponent(courseId)}/announcements`, json('POST', input)),
  updateAnnouncementStatus: (courseId: string, announcementId: string, status: Announcement['status']): Promise<Announcement> =>
    request(`/teacher/courses/${encodeURIComponent(courseId)}/announcements/${encodeURIComponent(announcementId)}`, json('PATCH', { status })),
  updateAnnouncement: (courseId: string, announcementId: string, input: UpdateAnnouncementInput): Promise<Announcement> =>
    request(`/teacher/courses/${encodeURIComponent(courseId)}/announcements/${encodeURIComponent(announcementId)}`, json('PATCH', input)),
  deleteAnnouncement: (courseId: string, announcementId: string): Promise<void> =>
    request(`/teacher/courses/${encodeURIComponent(courseId)}/announcements/${encodeURIComponent(announcementId)}`, { method: 'DELETE' }),
  createAssignment: (courseId: string, input: CreateAssignmentInput): Promise<Assignment> =>
    request(`/teacher/courses/${encodeURIComponent(courseId)}/assignments`, json('POST', input)),
  updateAssignmentStatus: (courseId: string, assignmentId: string, status: Assignment['status']): Promise<Assignment> =>
    request(`/teacher/courses/${encodeURIComponent(courseId)}/assignments/${encodeURIComponent(assignmentId)}`, json('PATCH', { status })),
  updateAssignment: (courseId: string, assignmentId: string, input: UpdateAssignmentInput): Promise<Assignment> =>
    request(`/teacher/courses/${encodeURIComponent(courseId)}/assignments/${encodeURIComponent(assignmentId)}`, json('PATCH', input)),
  deleteAssignment: (courseId: string, assignmentId: string): Promise<void> =>
    request(`/teacher/courses/${encodeURIComponent(courseId)}/assignments/${encodeURIComponent(assignmentId)}`, { method: 'DELETE' }),
  submitAssignment: (courseId: string, assignmentId: string, input: SubmitAssignmentInput): Promise<Assignment> => {
    const attachmentName = input.attachmentName ?? input.file?.name;
    const text = input.text.trim() || (attachmentName ? `Đã đính kèm tệp: ${attachmentName}` : '');
    return request(`/student/courses/${encodeURIComponent(courseId)}/assignments/${encodeURIComponent(assignmentId)}/submissions`, json('POST', {
        text,
        attachmentName,
        attachmentUrl: input.attachmentUrl,
      }));
  },
  getAssignmentSubmissions: (courseId: string, assignmentId: string): Promise<AssignmentSubmissionRecord[]> =>
    request(`/teacher/courses/${encodeURIComponent(courseId)}/assignments/${encodeURIComponent(assignmentId)}/submissions`),
  gradeSubmission: (
    courseId: string,
    assignmentId: string,
    submissionId: string,
    input: { score: number; feedback?: string | null },
  ): Promise<AssignmentSubmissionRecord> =>
    request(`/teacher/courses/${encodeURIComponent(courseId)}/assignments/${encodeURIComponent(assignmentId)}/submissions/${encodeURIComponent(submissionId)}`, json('PATCH', input)),
  getStudentLearningProfile: (courseId?: string): Promise<StudentLearningProfile> => {
    const query = courseId ? `?course_id=${encodeURIComponent(courseId)}` : '';
    return request(`/student/learning-profile${query}`);
  },
  getCourseRecommendations: (courseId: string): Promise<CourseRecommendation[]> =>
    request(`/student/courses/${encodeURIComponent(courseId)}/recommendations`),

  getQuiz: (courseId: string, quizId: string): Promise<Quiz> =>
    request(`/student/courses/${encodeURIComponent(courseId)}/quizzes/${encodeURIComponent(quizId)}`),
  startQuizAttempt: (courseId: string, quizId: string, unlimited = false): Promise<QuizAttempt> =>
    request(`/student/courses/${encodeURIComponent(courseId)}/quizzes/${encodeURIComponent(quizId)}/attempts`, json('POST', {})),
  submitQuizAttempt: (courseId: string, quizId: string, attemptId: string, input: SubmitQuizInput): Promise<QuizAttempt> =>
    request(`/student/courses/${encodeURIComponent(courseId)}/quizzes/${encodeURIComponent(quizId)}/attempts/${encodeURIComponent(attemptId)}/submit`, json('POST', input)),
  getQuizzes: (courseId: string, role: Role): Promise<Quiz[]> =>
    request(`/${role}/courses/${encodeURIComponent(courseId)}/quizzes`),
  createQuiz: (courseId: string, input: CreateQuizInput): Promise<Quiz> =>
    request(`/teacher/courses/${encodeURIComponent(courseId)}/quizzes`, json('POST', input)),
  updateQuizStatus: (courseId: string, quizId: string, status: Quiz['status']): Promise<Quiz> =>
    request(`/teacher/courses/${encodeURIComponent(courseId)}/quizzes/${encodeURIComponent(quizId)}`, json('PATCH', { status })),
  getLearningOutcomes: (courseId: string): Promise<LearningOutcome[]> =>
    request(`/student/courses/${encodeURIComponent(courseId)}/learning-outcomes`),
  getStudentGraph: (courseId: string, clusterId?: string): Promise<StudentGraph> => {
    const query = clusterId ? `?cluster_id=${encodeURIComponent(clusterId)}` : '';
    return request(`/student/courses/${encodeURIComponent(courseId)}/graph${query}`);
  },
  getNodeDetail: (nodeId: string): Promise<NodeDetail> =>
    request(`/student/nodes/${encodeURIComponent(nodeId)}`, { cache: 'no-store' }),
  getStudentLearningPath: async (courseId: string): Promise<StudentLearningPath> => {
    const path = await request<StudentLearningPath>(
      `/student/courses/${encodeURIComponent(courseId)}/learning-path`,
      { cache: 'no-store' },
    );
    if (!Array.isArray(path?.steps) || path.steps.some((step) =>
      typeof step?.nodeId !== 'string' || typeof step.status !== 'string'
    )) {
      throw new ApiError('Máy chủ trả về lộ trình không hợp lệ.', 502);
    }
    return path;
  },
  getKnowledgeGraph: (courseId: string): Promise<KnowledgeGraphData> =>
    request(`/courses/${encodeURIComponent(courseId)}/knowledge-graph`, { cache: 'no-store' }),
  getAuthoringGraph: (courseId: string): Promise<KnowledgeGraphData> =>
    request(`/courses/${encodeURIComponent(courseId)}/authoring-graph`),
  listGraphDrafts: (courseId: string): Promise<CourseGraphDraftSummary[]> =>
    request(`/courses/${encodeURIComponent(courseId)}/graph-drafts`),
  saveKnowledgeGraph: (
    courseId: string,
    graph: KnowledgeGraphData,
    options?: { effectiveTermNo?: number; baseRevision?: number | null; title?: string; note?: string },
  ): Promise<KnowledgeGraphData> => {
    const serialized = serializeKnowledgeGraph(graph);
    return request<Record<string, unknown>>(
      `/courses/${encodeURIComponent(courseId)}/graph-drafts`,
      json('POST', {
        ...(options?.effectiveTermNo ? { effectiveTermNo: options.effectiveTermNo } : {}),
        baseRevision: options?.baseRevision ?? null,
        payload: serialized,
        title: options?.title ?? 'Knowledge Graph Draft',
        note: options?.note ?? 'Synced from UI',
      }),
    ).then(() => serialized);
  },
  generateKnowledgeGraph: async (courseId: string): Promise<KnowledgeGraphData> => {
    const res = await request<KnowledgeGraphData & { jobId?: string; status?: string }>(
      `/teacher/courses/${encodeURIComponent(courseId)}/knowledge-graph/generate`,
      json('POST', {}),
    );
    if (res.jobId && res.status && res.status !== 'completed') {
      for (let attempt = 0; attempt < 60; attempt += 1) {
        await new Promise((resolve) => setTimeout(resolve, 1000));
        const job = await request<{ status: string; errorMessage?: string }>(
          `/teacher/courses/${encodeURIComponent(courseId)}/knowledge-graph/jobs/${encodeURIComponent(res.jobId)}`,
        );
        if (job.status === 'completed') {
          return api.getKnowledgeGraph(courseId);
        }
        if (job.status === 'failed') {
          throw new Error(job.errorMessage || 'Trích xuất đồ thị từ PDF thất bại.');
        }
      }
      throw new Error('Tác vụ trích xuất đồ thị mất quá nhiều thời gian.');
    }
    return res;
  },
  getCourseGraph: (courseId: string): Promise<TeacherGraphData> =>
    request(`/courses/${encodeURIComponent(courseId)}/graph`),
  getCourseClusterView: (courseId: string, clusterId: string): Promise<ClusterView> =>
    request(`/courses/${encodeURIComponent(courseId)}/clusters/${encodeURIComponent(clusterId)}`),
  getTeacherGraph: (courseId: string): Promise<TeacherGraphData> =>
    request(`/teacher/courses/${encodeURIComponent(courseId)}/graph`),
  getClusterView: (clusterId: string): Promise<ClusterView> =>
    request(`/teacher/clusters/${encodeURIComponent(clusterId)}`),
  createGraphNode: (
    courseId: string,
    input: {
      name: string;
      nodeType?: KnowledgeNodeType;
      clusterId?: string | null;
      description?: string;
      x?: number;
      y?: number;
      lo?: string[];
      properties?: Record<string, unknown>;
    },
  ): Promise<Record<string, unknown>> =>
    request(`/teacher/courses/${encodeURIComponent(courseId)}/graph/nodes`, json('POST', input)),
  updateGraphNode: (
    courseId: string,
    nodeId: string,
    input: {
      name?: string;
      description?: string;
      status?: 'approved' | 'draft' | 'pending_review' | 'outside_cluster' | 'proposed';
      approved?: boolean;
      lo?: string[];
      properties?: Record<string, unknown>;
    },
  ): Promise<Record<string, unknown>> =>
    request(`/teacher/courses/${encodeURIComponent(courseId)}/graph/nodes/${encodeURIComponent(nodeId)}`, json('PATCH', input)),
  deleteGraphNode: (courseId: string, nodeId: string): Promise<void> =>
    request(`/teacher/courses/${encodeURIComponent(courseId)}/graph/nodes/${encodeURIComponent(nodeId)}`, { method: 'DELETE' }),
  createGraphEdge: (
    courseId: string,
    input: { fromId: string; toId: string; kind: KnowledgeEdgeType | 'prereq' | 'related' | 'concept'; clusterId?: string | null; properties?: Record<string, unknown> },
  ): Promise<{ from: string; to: string; kind: string }> =>
    request(`/teacher/courses/${encodeURIComponent(courseId)}/graph/edges`, json('POST', { fromId: input.fromId, toId: input.toId, kind: input.kind, properties: input.properties ?? {} })),
  deleteGraphEdge: (
    courseId: string,
    input: { fromId: string; toId: string; edgeType?: string | null; clusterId?: string | null },
  ): Promise<void> =>
    request(`/teacher/courses/${encodeURIComponent(courseId)}/graph/edges`, json('DELETE', { fromId: input.fromId, toId: input.toId, edgeType: input.edgeType ?? null })),
  approveGraphEdge: (
    courseId: string,
    input: { fromId: string; toId: string; edgeType?: string | null },
  ): Promise<void> =>
    request(`/teacher/courses/${encodeURIComponent(courseId)}/graph/edges/approve`, json('POST', { fromId: input.fromId, toId: input.toId, edgeType: input.edgeType ?? null })),
  mergeGraphNodes: (
    courseId: string,
    input: { keepId: string; mergeId: string; clusterId?: string | null },
  ): Promise<{ id: string }> =>
    request(`/teacher/courses/${encodeURIComponent(courseId)}/graph/nodes/merge`, json('POST', { keepId: input.keepId, mergeId: input.mergeId })),
  getReviewQueue: (courseId: string): Promise<QueueSummary> =>
    request(`/teacher/courses/${encodeURIComponent(courseId)}/review-queue`),
  getHeatSpot: (clusterId?: string): Promise<HeatSpot> => {
    const query = clusterId ? `?cluster_id=${encodeURIComponent(clusterId)}` : '';
    return request(`/teacher/analytics/heatmap${query}`);
  },
  getCoursePdfs: (courseId: string): Promise<PdfFile[]> =>
    request(`/teacher/courses/${encodeURIComponent(courseId)}/documents`),
  getCourseFiles: (courseId: string): Promise<CourseFile[]> =>
    request(`/teacher/courses/${encodeURIComponent(courseId)}/documents`),
  uploadCourseFile: (courseId: string, file: File): Promise<CourseFile> => {
    const form = new FormData();
    form.append('file', file);
    return request(`/teacher/courses/${encodeURIComponent(courseId)}/documents`, { method: 'POST', body: form });
  },
  downloadCourseFile: async (courseId: string, fileId: string, fallbackName: string): Promise<void> => {
    const url = `${BASE_URL}/courses/${encodeURIComponent(courseId)}/documents/${encodeURIComponent(fileId)}/download`;
    const fetchWithAuth = async (): Promise<Response> => {
      const headers = new Headers();
      const user = getStoredUser();
      if (user?.accessToken) headers.set('Authorization', `Bearer ${user.accessToken}`);
      return fetch(url, { headers, credentials: 'include' });
    };
    let res = await fetchWithAuth();
    if (res.status === 401) {
      const refreshed = await tryRefreshSession();
      if (refreshed?.accessToken) {
        res = await fetchWithAuth();
      }
    }
    if (!res.ok) {
      throw new ApiError(`Không thể tải tệp (${res.status}).`, res.status);
    }
    const blob = await res.blob();
    const objUrl = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = objUrl;
    anchor.download = fallbackName;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    URL.revokeObjectURL(objUrl);
  },
  getLoChains: (courseId: string) =>
    request(`/courses/${encodeURIComponent(courseId)}/learning-outcomes/chains`),
  getCourseConceptsContentOverview: (courseId: string): Promise<CourseConceptsContentOverview> =>
    request(`/teacher/courses/${encodeURIComponent(courseId)}/concepts/content-overview`),
  getNodeEditor: (nodeId: string): Promise<NodeEditorData> =>
    request(`/teacher/nodes/${encodeURIComponent(nodeId)}`),
  updateConceptMetadata: (
    nodeId: string,
    input: { title?: string; durationMin?: number },
  ): Promise<NodeEditorData> =>
    request(`/teacher/nodes/${encodeURIComponent(nodeId)}`, json('PATCH', input)),
  upsertNodeContent: (
    nodeId: string,
    input: {
      id?: string | null;
      title: string;
      role: 'definition' | 'example' | 'video' | 'reference';
      bodyText?: string | null;
      url?: string | null;
      pageFrom?: number | null;
      pageTo?: number | null;
      status: 'draft' | 'approved';
    },
  ): Promise<ContentItem> => {
    const isUuid = (val: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(val);
    const payload = {
      title: input.title.trim(),
      role: input.role,
      body_text: input.bodyText?.trim() || null,
      url: input.url?.trim() || null,
      page_from: input.pageFrom ?? null,
      page_to: input.pageFrom != null ? (input.pageTo ?? input.pageFrom) : null,
      status: input.status,
    };
    if (input.id && isUuid(input.id)) {
      return request<ContentItem>(
        `/teacher/nodes/${encodeURIComponent(nodeId)}/contents/${encodeURIComponent(input.id)}`,
        json('PUT', payload),
      );
    }
    return request<ContentItem>(`/teacher/nodes/${encodeURIComponent(nodeId)}/contents`, json('POST', payload));
  },
  deleteNodeContent: (nodeId: string, contentId: string): Promise<void> =>
    request(`/teacher/nodes/${encodeURIComponent(nodeId)}/contents/${encodeURIComponent(contentId)}`, { method: 'DELETE' }),
  getContentHistory: (contentId: string): Promise<ContentHistoryItem[]> =>
    request(`/teacher/contents/${encodeURIComponent(contentId)}/history`),
  deleteNodeItem: (nodeId: string, itemId: string): Promise<void> =>
    request(`/teacher/nodes/${encodeURIComponent(nodeId)}/items/${encodeURIComponent(itemId)}`, { method: 'DELETE' }),
  upsertConceptQuiz: (nodeId: string, input: UpsertConceptQuizInput): Promise<ConceptQuiz> =>
    request(`/teacher/nodes/${encodeURIComponent(nodeId)}/quiz`, json('PUT', input)),
  deleteConceptQuiz: (nodeId: string, quizId: string): Promise<void> =>
    request(`/teacher/nodes/${encodeURIComponent(nodeId)}/quizzes/${encodeURIComponent(quizId)}`, { method: 'DELETE' }),
  saveNodeEditor: async (
    courseId: string,
    nodeId: string,
    input: {
      name?: string;
      description?: string;
      contents?: NodeEditorData['contents'];
      questions?: NodeEditorData['questions'];
      passThreshold?: number;
      unlockRule?: NodeEditorData['unlockRule'];
    },
  ): Promise<NodeEditorData> => {
    const isUuid = (val: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(val);
    if (input.name !== undefined) {
      await request(
        `/teacher/nodes/${encodeURIComponent(nodeId)}`,
        json('PATCH', { title: input.name }),
      );
    }
    if (input.contents) {
      for (const item of input.contents) {
        const body = {
          title: item.title,
          role: item.role ?? (item.kind === 'Example' ? 'example' : 'definition'),
          body_text: item.bodyText || item.source || item.title,
          url: item.url ?? null,
          page_from: item.pageFrom ?? null,
          page_to: item.pageFrom != null ? (item.pageTo ?? item.pageFrom) : null,
          status: item.status,
        };
        if (isUuid(item.id)) {
          await request(`/teacher/nodes/${encodeURIComponent(nodeId)}/contents/${encodeURIComponent(item.id)}`, json('PUT', body));
        } else {
          await request(`/teacher/nodes/${encodeURIComponent(nodeId)}/contents`, json('POST', body));
        }
      }
    }
    if (input.questions) {
      const bloomMap: Record<string, number> = {
        'Nhớ': 1,
        'Hiểu': 2,
        'Áp dụng': 3,
        'Phân tích': 4,
        'Đánh giá': 5,
        'Sáng tạo': 6,
      };
      for (const q of input.questions) {
        const body = {
          stem: q.text,
          options: q.options ?? [],
          correct_answer: q.correctAnswer ?? { option_id: '' },
          explanation: q.explanation ?? '',
          bloom_level: bloomMap[q.bloom] ?? q.bloomLevel ?? 2,
          status: q.status,
        };
        if (isUuid(q.id)) {
          await request(`/teacher/nodes/${encodeURIComponent(nodeId)}/items/${encodeURIComponent(q.id)}`, json('PUT', body));
        } else {
          await request(`/teacher/nodes/${encodeURIComponent(nodeId)}/items`, json('POST', body));
        }
      }
    }
    return api.getNodeEditor(nodeId);
  },

  /* ==================== D1–D5 Course Graph Authoring Workflow ==================== */
  uploadCourseSyllabus: (courseId: string, file: File): Promise<{ syllabusId: string }> => {
    const form = new FormData();
    form.append('file', file);
    return request(`/courses/${encodeURIComponent(courseId)}/syllabus`, { method: 'POST', body: form });
  },
  createOutlineJob: (
    courseId: string,
    syllabusId: string,
    idempotencyKey: string,
  ): Promise<{ jobId: string; status: string }> =>
    request(`/courses/${encodeURIComponent(courseId)}/outline-jobs`, { method: 'POST', headers: { 'Idempotency-Key': idempotencyKey }, body: JSON.stringify({ syllabusId }) }),
  getOutlineDraft: (courseId: string): Promise<OutlineDraftResponse> =>
    request(`/courses/${encodeURIComponent(courseId)}/outline/draft`),
  saveOutlineDraft: (
    courseId: string,
    outline: CourseOutlineData,
    expectedRevision: number,
  ): Promise<OutlineDraftResponse> =>
    request(`/courses/${encodeURIComponent(courseId)}/outline/draft`, json('PUT', { outline, expectedRevision })),
  approveOutline: (
    courseId: string,
    expectedRevision: number,
  ): Promise<{ state: 'OUTLINE_APPROVED'; revision: number }> =>
    request(`/courses/${encodeURIComponent(courseId)}/outline/approval`, json('POST', { expectedRevision })),

  reopenChapter: (
    courseId: string,
    chapterId: string,
    expectedRevision: number,
  ): Promise<{ draftId: string; state: 'DRAFT'; revision: number }> =>
    request(`/courses/${encodeURIComponent(courseId)}/chapters/${encodeURIComponent(chapterId)}/reopen`, json('POST', { expectedRevision })),
  uploadChapterDocument: (
    courseId: string,
    chapterId: string,
    file: File,
  ): Promise<{ documentId: string; revision: number }> => {
    const form = new FormData();
    form.append('file', file);
    return request(`/courses/${encodeURIComponent(courseId)}/chapters/${encodeURIComponent(chapterId)}/documents`, { method: 'POST', body: form });
  },
  createLessonJob: (
    courseId: string,
    chapterId: string,
    expectedRevision: number,
    idempotencyKey: string,
  ): Promise<{ jobId: string; status: string }> =>
    request(`/courses/${encodeURIComponent(courseId)}/chapters/${encodeURIComponent(chapterId)}/lesson-jobs`, { method: 'POST', headers: { 'Idempotency-Key': idempotencyKey }, body: JSON.stringify({ expectedRevision }) }),
  getChapterLessons: (
    courseId: string,
    chapterId: string,
    cursor?: string | null,
    limit = 20,
  ): Promise<{ items: ChapterLessonItem[]; nextCursor: string | null; revision: number }> => {
    const params = new URLSearchParams({ limit: String(limit) });
    if (cursor) params.set('cursor', cursor);
    return request(`/courses/${encodeURIComponent(courseId)}/chapters/${encodeURIComponent(chapterId)}/lessons?${params.toString()}`);
  },
  reviewChapterLesson: (
    courseId: string,
    chapterId: string,
    lessonId: string,
    input: { decision: ReviewDecision; changes?: Partial<ChapterLessonItem> & { week?: number }; reviewNote?: string; expectedRevision: number },
  ): Promise<{ lesson: ChapterLessonItem; revision: number }> =>
    request(`/courses/${encodeURIComponent(courseId)}/chapters/${encodeURIComponent(chapterId)}/lessons/${encodeURIComponent(lessonId)}`, json('PATCH', input)),
  batchReviewChapterLessons: (
    courseId: string,
    chapterId: string,
    input: {
      items: Array<{ lessonId: string; decision: ReviewDecision; changes?: Partial<ChapterLessonItem> & { week?: number }; reviewNote?: string }>;
      expectedRevision: number;
    },
  ): Promise<{ updatedCount: number; revision: number }> =>
    request(`/courses/${encodeURIComponent(courseId)}/chapters/${encodeURIComponent(chapterId)}/lessons/batch-review`, json('POST', input)),
  createChapterLesson: (
    courseId: string,
    chapterId: string,
    input: {
      title: string;
      content: string;
      level?: 'topic' | 'lesson';
      loCodes?: string[];
      outcome?: string;
      durationMin?: number;
      aliases?: string[];
      slideId?: string;
      week?: number;
      reviewNote?: string;
      expectedRevision: number;
    },
  ): Promise<{ lesson: ChapterLessonItem; revision: number }> =>
    request(`/courses/${encodeURIComponent(courseId)}/chapters/${encodeURIComponent(chapterId)}/lessons`, json('POST', input)),
  updateMasterLessonWeeks: (courseId: string, chapterId: string, input: {
    expectedRevision: number;
    weeks: Record<string, number>;
  }): Promise<{ revision: number; masterVersion: number }> =>
    authoringRequest(`/courses/${encodeURIComponent(courseId)}/chapters/${encodeURIComponent(chapterId)}/master-lesson-weeks`, json('PUT', input)),
  deleteChapterLesson: (
    courseId: string,
    chapterId: string,
    lessonId: string,
    expectedRevision: number,
  ): Promise<{ deleted: boolean; mode?: 'removed' | 'rejected'; revision: number }> =>
    request(`/courses/${encodeURIComponent(courseId)}/chapters/${encodeURIComponent(chapterId)}/lessons/${encodeURIComponent(lessonId)}?expectedRevision=${encodeURIComponent(String(expectedRevision))}`, { method: 'DELETE' }),
  approveChapterLessons: (
    courseId: string,
    chapterId: string,
    expectedRevision: number,
  ): Promise<{ state: 'LESSON_APPROVED'; revision: number }> =>
    request(`/courses/${encodeURIComponent(courseId)}/chapters/${encodeURIComponent(chapterId)}/lesson-approval`, json('POST', { expectedRevision })),
  discardChapterLessons: (
    courseId: string,
    chapterId: string,
    expectedRevision: number,
  ): Promise<{ state: 'DRAFT'; revision: number }> =>
    request(`/courses/${encodeURIComponent(courseId)}/chapters/${encodeURIComponent(chapterId)}/lessons/discard`, json('POST', { expectedRevision })),

  listStep3Snapshots: (courseId: string): Promise<Step3SnapshotSummary[]> =>
    request(`/courses/${encodeURIComponent(courseId)}/step3/snapshots`),
  getStep3Workspace: (
    courseId: string,
    params: { focusWeekId: string; weekIds: string[]; snapshotId?: string | null },
  ): Promise<Step3WorkspaceResponse> => {
    const qs = new URLSearchParams({ focusWeekId: params.focusWeekId });
    if (params.weekIds.length > 0) qs.set('weekIds', params.weekIds.join(','));
    if (params.snapshotId === null) qs.set('snapshotId', 'none');
    else if (params.snapshotId) qs.set('snapshotId', params.snapshotId);
    return request(`/courses/${encodeURIComponent(courseId)}/step3/workspace?${qs.toString()}`);
  },
  saveStep3Snapshot: (
    courseId: string,
    body: {
      focusWeekId: string;
      selectedWeekIds: string[];
      baseSnapshotId?: string | null;
      title?: string;
      note?: string;
      expectedRevision: number;
    },
  ): Promise<{ snapshot: Step3SnapshotSummary; snapshots: Step3SnapshotSummary[]; revision: number }> =>
    request(`/courses/${encodeURIComponent(courseId)}/step3/snapshots`, json('POST', body)),

  createRelationJob: (
    courseId: string,
    chapterIds: string[],
    expectedRevision: number,
    idempotencyKey: string,
    options?: {
      contextWeekIds?: string[];
      baseSnapshotId?: string | null;
      useExplicitContext?: boolean;
      compareChapterIds?: string[];
    },
  ): Promise<{ jobId: string; status: string }> => {
    const weekId = chapterIds[0];
    if (!weekId) return Promise.reject(new ApiError('Hãy chọn chương cần sinh quan hệ.', 400));
    return request(`/courses/${encodeURIComponent(courseId)}/chapters/${encodeURIComponent(weekId)}/relation-jobs`, {
        method: 'POST',
        headers: { 'Idempotency-Key': idempotencyKey },
        body: JSON.stringify({
          expectedRevision,
          ...(options?.compareChapterIds?.length ? { compareChapterIds: options.compareChapterIds } : {}),
          ...(options?.useExplicitContext
            ? {
                useExplicitContext: true,
                contextWeekIds: options.contextWeekIds ?? [],
                baseSnapshotId: options.baseSnapshotId ?? null,
              }
            : {}),
        }),
      });
  },
  getCourseRelations: (
    courseId: string,
    cursor?: string | null,
    limit = 20,
    weekId = 'week_1',
  ): Promise<{
    items: CourseRelationItem[];
    nextCursor: string | null;
    revision: number;
    endpoints?: RelationEndpointOption[];
  }> => {
    const params = new URLSearchParams({ limit: String(limit) });
    if (cursor) params.set('cursor', cursor);
    return request(`/courses/${encodeURIComponent(courseId)}/weeks/${encodeURIComponent(weekId)}/relations?${params.toString()}`);
  },
  reviewCourseRelation: (
    courseId: string,
    relationId: string,
    input: { decision: ReviewDecision; changes?: Partial<CourseRelationItem>; reviewNote?: string; expectedRevision: number },
    weekId = 'week_1',
  ): Promise<{ relation: CourseRelationItem; revision: number }> =>
    request(`/courses/${encodeURIComponent(courseId)}/weeks/${encodeURIComponent(weekId)}/relations/${encodeURIComponent(relationId)}`, json('PATCH', input)),
  createCourseRelation: (
    courseId: string,
    input: {
      sourceId: string;
      targetId: string;
      relationType: 'PREREQUISITE' | 'PART_OF' | 'RELATED_TO';
      strength?: 'hard' | 'soft' | null;
      reason: string;
      requiredKnowledge?: string;
      reviewNote?: string;
      contextWeekIds?: string[];
      baseSnapshotId?: string | null;
      expectedRevision: number;
    },
    weekId = 'week_1',
  ): Promise<{ relation: CourseRelationItem; revision: number }> =>
    request(`/courses/${encodeURIComponent(courseId)}/weeks/${encodeURIComponent(weekId)}/relations`, json('POST', input)),
  deleteCourseRelation: (
    courseId: string,
    relationId: string,
    expectedRevision: number,
    weekId = 'week_1',
  ): Promise<{ deleted: boolean; revision: number }> =>
    request(`/courses/${encodeURIComponent(courseId)}/weeks/${encodeURIComponent(weekId)}/relations/${encodeURIComponent(relationId)}?expectedRevision=${encodeURIComponent(String(expectedRevision))}`, { method: 'DELETE' }),
  batchReviewCourseRelations: (
    courseId: string,
    input: {
      items: Array<{ relationId: string; decision: ReviewDecision; changes?: Partial<CourseRelationItem>; reviewNote?: string }>;
      expectedRevision: number;
    },
    weekId = 'week_1',
  ): Promise<{ updatedCount: number; revision: number }> =>
    request(`/courses/${encodeURIComponent(courseId)}/weeks/${encodeURIComponent(weekId)}/relations/batch-review`, json('POST', input)),
  discardCourseRelations: (courseId: string, expectedRevision: number, weekId?: string): Promise<{ revision: number }> =>
    request(`/courses/${encodeURIComponent(courseId)}/relations/discard`, json('POST', weekId ? { expectedRevision, weekId } : { expectedRevision })),
  rebaseWeek: (
    courseId: string,
    weekId: string,
    expectedRevision: number,
  ): Promise<{ weekId: string; revision: number; masterVersion: number }> =>
    request(`/courses/${encodeURIComponent(courseId)}/weeks/${encodeURIComponent(weekId)}/rebase`, json('POST', { expectedRevision })),
  publishWeekToMaster: (
    courseId: string,
    weekId: string,
    expectedRevision: number,
  ): Promise<{ state: 'PUBLISHED'; weekId: string; revision: number; masterVersion: number }> =>
    request(`/courses/${encodeURIComponent(courseId)}/weeks/${encodeURIComponent(weekId)}/publish`, json('POST', { expectedRevision })),
  mergeChapter: (courseId: string, chapterId: string, input: {
    expectedRevision: number;
    reviewNote?: string;
    acknowledgedRemovedEdgeIds: string[];
  }): Promise<{ revision: number; masterVersion: number }> =>
    authoringRequest(`/courses/${encodeURIComponent(courseId)}/chapters/${encodeURIComponent(chapterId)}/publish`, json('POST', input)),
  getCrossCourseComparisons: (courseId: string) =>
    authoringRequest<CrossCourseEdge[] | { items: CrossCourseEdge[] }>(`${coursePath(courseId)}/cross-course-comparisons`),
  generateCrossCourseComparison: (courseId: string, input: CrossCourseComparisonInput, key: string) =>
    authoringJob<WorkflowJobResponse>(`${coursePath(courseId)}/cross-course-comparisons`, input, key),
  reviewCrossCourseComparison: (courseId: string, input: { expectedRevision: number; decisions: CrossCourseDecisions }) =>
    authoringRequest<unknown>(`${coursePath(courseId)}/cross-course-comparisons/review`, json('POST', input)),
  getPublishedCrossCourseLinks: (courseId: string, publicationId: string) =>
    authoringRequest<CrossCourseEdge[] | { items: CrossCourseEdge[] }>(
      `${coursePath(courseId)}/publications/${encodeURIComponent(publicationId)}/cross-course-links`,
    ),
  getMergeCycle: (courseId: string, chapterId: string) =>
    authoringRequest<{ proposal?: CycleRepairProposal | null; cyclePath?: string[] }>(
      `${chapterPath(courseId, chapterId)}/merge-cycle`,
    ),
  generateMergeCycleRepair: (courseId: string, chapterId: string, expectedRevision: number, key: string) =>
    authoringJob<WorkflowJobResponse>(
      `${chapterPath(courseId, chapterId)}/merge-cycle/generate`, { expectedRevision }, key,
    ),
  approveMergeCycleRepair: (courseId: string, chapterId: string, expectedRevision: number, fingerprint: string) =>
    authoringRequest<unknown>(
      `${chapterPath(courseId, chapterId)}/merge-cycle/approval`, json('POST', { expectedRevision, fingerprint }),
    ),
  getSyllabusRevision: (courseId: string) =>
    authoringRequest<SyllabusRevision>(`${coursePath(courseId)}/syllabus-revision`),
  uploadSyllabusRevision: (courseId: string, expectedRevision: number, file: File) => {
    const body = new FormData();
    body.append('file', file);
    return authoringRequest<SyllabusRevision>(
      `${coursePath(courseId)}/syllabus-revision?expectedRevision=${expectedRevision}`, { method: 'POST', body },
    );
  },
  generateSyllabusRevision: (courseId: string, expectedRevision: number, key: string) =>
    authoringJob<WorkflowJobResponse>(`${coursePath(courseId)}/syllabus-revision/generate`, { expectedRevision }, key),
  approveSyllabusRevision: (courseId: string, input: SyllabusRevisionApproval) =>
    authoringRequest<SyllabusRevision>(`${coursePath(courseId)}/syllabus-revision/approval`, json('POST', input)),
  getAuthoringSourcePdf: (courseId: string, documentId: string) =>
    authoringRequest<Blob>(`${coursePath(courseId)}/source-documents/${encodeURIComponent(documentId)}`),
  getPublicationStatus: (courseId: string, publicationId: string): Promise<PublicationStatusResponse> =>
    request(`/courses/${encodeURIComponent(courseId)}/publications/${encodeURIComponent(publicationId)}`),

  publishCourseGraph: (
    courseId: string,
    expectedRevision: number,
    expectedMasterVersion: number,
    idempotencyKey: string,
    draftId: string | undefined,
    effectiveTermNo: number,
  ): Promise<PublishCourseResponse> =>
    request(`/courses/${encodeURIComponent(courseId)}/publish`, {
        method: 'POST',
        headers: { 'Idempotency-Key': idempotencyKey },
        body: JSON.stringify({
          expectedRevision,
          expectedMasterVersion,
          effectiveTermNo,
          ...(draftId ? { draftId } : {}),
        }),
      }),
  recoverCoursePublish: (courseId: string, publicationId: string): Promise<PublishCourseResponse> =>
    request(`/courses/${encodeURIComponent(courseId)}/publish/recover`, json('POST', { publicationId })),

  getWorkflowJob: (jobId: string): Promise<WorkflowJobResponse> =>
    request(`/jobs/${encodeURIComponent(jobId)}`),
  listActiveWorkflowJobs: (
    courseId: string,
  ): Promise<Array<WorkflowJobResponse & { kind: 'outline' | 'lesson' | 'relation' }>> =>
    request(`/courses/${encodeURIComponent(courseId)}/jobs`),
  cancelWorkflowJob: (jobId: string): Promise<WorkflowJobResponse> =>
    request(`/jobs/${encodeURIComponent(jobId)}/cancel`, { method: 'POST' }),
  cancelPendingWorkflowJobs: (
    courseId: string,
  ): Promise<{
    cancelledCount: number;
    cancelledJobIds: string[];
    jobs: Array<WorkflowJobResponse & { kind: 'outline' | 'lesson' | 'relation' }>;
  }> =>
    request(`/courses/${encodeURIComponent(courseId)}/jobs/cancel-pending`, { method: 'POST' }),
  resumeWorkflowJob: (jobId: string, idempotencyKey: string): Promise<{ jobId: string; status: 'QUEUED' }> =>
    request(`/jobs/${encodeURIComponent(jobId)}/resume`, { method: 'POST', headers: { 'Idempotency-Key': idempotencyKey } }),
  getChapterSourceReadiness: (courseId: string, chapterId: string): Promise<SourceReadinessResponse> =>
    request(`/courses/${encodeURIComponent(courseId)}/chapters/${encodeURIComponent(chapterId)}/source-readiness`),
  excludeChapterOcrPages: (
    courseId: string,
    chapterId: string,
    body: { expectedRevision: number; slideIds?: string[]; reason?: string },
  ): Promise<{ revision: number; remainingOcrPages: Array<{ slideId: string; file: string; page: number }>; excludedCount: number }> =>
    request(`/courses/${encodeURIComponent(courseId)}/chapters/${encodeURIComponent(chapterId)}/exclude-ocr-pages`, json('POST', body)),
  getCourseUsage: (courseId: string): Promise<CourseUsageSummary> =>
    request(`/courses/${encodeURIComponent(courseId)}/usage`),
  getAdaptiveSettings: (courseId: string): Promise<AdaptiveCourseSettings> =>
    request(`/teacher/courses/${encodeURIComponent(courseId)}/adaptive-settings`),
  saveAdaptiveSettings: (courseId: string, settings: AdaptiveCourseSettings): Promise<AdaptiveCourseSettings> =>
    request(`/teacher/courses/${encodeURIComponent(courseId)}/adaptive-settings`, json('PUT', settings)),
  getCourseOnboardingConfig: (courseId: string): Promise<CourseOnboardingConfig> =>
    request(`/courses/${encodeURIComponent(courseId)}/onboarding-config`),
  saveCourseOnboardingConfig: (courseId: string, config: CourseOnboardingConfig): Promise<CourseOnboardingConfig> =>
    request(`/teacher/courses/${encodeURIComponent(courseId)}/onboarding-config`, json('PUT', config)),
  getStudentOnboardingResult: (courseId: string): Promise<StudentOnboardingResult> =>
    request(`/student/courses/${encodeURIComponent(courseId)}/onboarding`),
  submitStudentOnboarding: (
    courseId: string,
    input: {
      survey?: StudentOnboardingResult['survey'];
      diagnosticAnswers: Record<string, number>;
    },
  ): Promise<StudentOnboardingResult> =>
    request(`/student/courses/${encodeURIComponent(courseId)}/onboarding`, json('POST', input)),
  proposeMasterGraphBridges: (courseId: string): Promise<{ bridges: MasterGraphBridge[] }> =>
    request(`/teacher/courses/${encodeURIComponent(courseId)}/master-graph/bridges/propose`, json('POST', {})),
  integrateMasterGraph: (
    courseId: string,
    bridges: MasterGraphBridge[],
  ): Promise<{ integratedCount: number; masterVersion: number; warnings: string[] }> =>
    request(`/teacher/courses/${encodeURIComponent(courseId)}/master-graph/integrate`, json('POST', { bridges })),

};
