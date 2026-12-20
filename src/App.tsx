import { Link, Navigate, Outlet, Route, Routes } from 'react-router-dom';
import { useAuth } from './features/auth/AuthContext';
import LoginPage from './pages/LoginPage';
import StudentCoursesPage from './pages/StudentCoursesPage';
import StudentCourseGraphPage from './pages/StudentCourseGraphPage';
import TeacherCoursesPage from './pages/TeacherCoursesPage';
import TeacherCourseGraphPage from './pages/TeacherCourseGraphPage';
import TeacherNodeEditorPage from './pages/TeacherNodeEditorPage';
import HomePage from './pages/HomePage';
import DashboardPage from './pages/Dashboard';
import StudentCourseDetailPage from './pages/StudentCourseDetailPage';
import StudentProfilePage from './pages/StudentProfilePage';
import TeacherProfilePage from './pages/TeacherProfilePage';
import TeacherGradesOverviewPage from './pages/TeacherGradesOverviewPage';
import TeacherCourseDetailPage from './pages/TeacherCourseDetailPage';
import CourseAssignmentsPage from './pages/CourseAssignmentsPage';
import StudentQuizPage from './pages/StudentQuizPage';
import StudentGradesOverviewPage from './pages/StudentGradesOverviewPage';
import CourseAnnouncementsPage from './pages/CourseAnnouncementsPage';
import CourseFilesPage from './pages/CourseFilesPage';
import CourseQuizzesPage from './pages/CourseQuizzesPage';
import CourseAttendancePage from './pages/CourseAttendancePage';
import AdminDashboardPage from './pages/AdminDashboardPage';
import AdminAnnouncementsPage from './pages/AdminAnnouncementsPage';
import AdminUsersPage from './pages/AdminUsersPage';
import AdminProgramManagementPage from './pages/AdminProgramManagementPage';
import AdminEnrollmentsPage from './pages/AdminEnrollmentsPage';
import ResetPasswordPage from './pages/ResetPasswordPage';
import StudentNodeLearnPage from './pages/StudentNodeLearnPage';
import StudentPreferencesPage from './pages/StudentPreferencesPage';
import TeacherAdaptiveSettingsPage from './pages/TeacherAdaptiveSettingsPage';
import TeacherClassAnalysisPage from './pages/TeacherClassAnalysisPage';
import MessagesPage from './pages/MessagesPage';
import { FacultyAccountPage } from './pages/FacultyWorkspacePage';
import { AcademicNotFound, AcademicWorkspace } from './features/academic/Workspace';
import { FacultyOverview, MajorsPage, ProgramDetailsPage, ProgramsPage, SubjectDetailsPage, SubjectsPage } from './features/academic/CatalogPages';
import { MasterGraphPage, ProgramVersionPage } from './features/academic/MasterGraphPages';
import { ProgramGraphWizardPage } from './features/academic/ProgramGraphWizardPage';
import { AdminAcademicPage } from './features/academic/AdminAcademicPages';
import { CourseAccess } from './features/auth/CourseAccess';
import { defaultProtectedRoute, roleHome } from './features/auth/roleRoutes';
import { AppHeader } from './features/layout/AppHeader';
import type { Role } from './types';
import type { ReactNode } from 'react';

const LMS_ROLES: Role[] = ['student', 'teacher'];

function Guard({ roles, children }: { roles: readonly Role[]; children: ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) return <p className="container muted" role="status">Đang tải tài khoản…</p>;
  if (!user) return <Navigate to="/login" replace />;
  if (user.passwordResetRequired) return <Navigate to="/change-password" replace />;
  if (!roles.includes(user.role)) return <Navigate to={defaultProtectedRoute(user.role)} replace />;
  return <>{children}</>;
}

function HomeRedirect() {
  const { user } = useAuth();
  return <Navigate to={user?.passwordResetRequired ? '/change-password' : roleHome(user?.role)} replace />;
}

function NotFound() {
  const { user } = useAuth();
  return (
    <div className="page">
      {user && <AppHeader />}
      <main className="container profile-container">
        <h1>Không tìm thấy trang</h1>
        <Link className="btn btn-outline" to={roleHome(user?.role)}>{user ? 'Về trang chính' : 'Đăng nhập'}</Link>
      </main>
    </div>
  );
}

const facultyRoutes = () => <>
  <Route index element={<FacultyOverview />} />
  <Route path="majors" element={<MajorsPage />} />
  <Route path="programs" element={<ProgramsPage />} />
  <Route path="programs/:programId" element={<ProgramDetailsPage />} />
  <Route path="subjects" element={<SubjectsPage />} />
  <Route path="subjects/:subjectId" element={<SubjectDetailsPage />} />
  <Route path="grade-schemes" element={<Navigate to="/faculty/master-graph" replace />} />
  <Route path="master-graph" element={<MasterGraphPage />} />
  <Route path="drafts" element={<Navigate to="/faculty/master-graph" replace />} />
  <Route path="wizard/:versionId" element={<ProgramGraphWizardPage />} />
  <Route path="master-graph/versions/:versionId" element={<ProgramVersionPage />} />
  <Route path="*" element={<AcademicNotFound />} />
</>;

const adminAcademicRoutes = () => <>
  <Route path="master-graph" element={<Navigate to="/admin/program-management" replace />} />
  <Route path="master-graph/drafts" element={<Navigate to="/admin/program-management" replace />} />
  <Route path="program-reviews" element={<Navigate to="/admin/program-management" replace />} />
  <Route path="master-graph/versions/:versionId" element={<Navigate to="/admin/program-management" replace />} />
  <Route path="faculties" element={<Navigate to="/admin/program-management" replace />} />
  <Route path="permissions" element={<Navigate to="/admin/users?tab=faculty-delegation" replace />} />
  <Route path="student-records" element={<AdminAcademicPage key="student-records" section="student-records" />} />
  <Route path="terms" element={<Navigate to="/admin/program-management" replace />} />
  <Route path="sections" element={<Navigate to="/admin/program-management" replace />} />
  <Route path="section-enrollments" element={<Navigate to="/admin/enrollments" replace />} />
</>;

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<HomeRedirect />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/change-password" element={<ResetPasswordPage />} />
      <Route path="/home" element={<Guard roles={LMS_ROLES}><HomePage /></Guard>} />
      <Route path="/dashboard" element={<Guard roles={LMS_ROLES}><DashboardPage /></Guard>} />
      <Route path="/messages" element={<Guard roles={['student', 'teacher', 'faculty', 'admin']}><MessagesPage /></Guard>} />

      <Route path="/preferences" element={<Guard roles={['student']}><StudentPreferencesPage /></Guard>} />
      <Route path="/profile/student" element={<Guard roles={['student']}><StudentProfilePage /></Guard>} />
      <Route path="/grades" element={<Guard roles={['student']}><StudentGradesOverviewPage /></Guard>} />
      <Route path="/courses" element={<Guard roles={['student']}><StudentCoursesPage /></Guard>} />
      <Route path="/courses/:courseId" element={<Guard roles={['student']}><CourseAccess role="student" /></Guard>}>
        <Route index element={<Navigate to="content" replace />} />
        <Route path="content" element={<StudentCourseDetailPage tab="content" />} />
        <Route path="grades" element={<StudentCourseDetailPage tab="grades" />} />
        <Route path="assignments" element={<CourseAssignmentsPage />} />
        <Route path="announcements" element={<CourseAnnouncementsPage />} />
        <Route path="quizzes" element={<CourseQuizzesPage />} />
        <Route path="quizzes/:quizId" element={<StudentQuizPage />} />
        <Route path="attendance" element={<CourseAttendancePage />} />
        <Route path="graph" element={<StudentCourseGraphPage />} />
        <Route path="learn/:nodeId" element={<StudentNodeLearnPage />} />
        <Route path="*" element={<NotFound />} />
      </Route>

      <Route path="/profile/teacher" element={<Guard roles={['teacher']}><TeacherProfilePage /></Guard>} />
      <Route path="/teacher/grades" element={<Guard roles={['teacher']}><TeacherGradesOverviewPage /></Guard>} />
      <Route path="/teacher/courses" element={<Guard roles={['teacher']}><TeacherCoursesPage /></Guard>} />
      <Route path="/teacher/courses/:courseId" element={<Guard roles={['teacher']}><CourseAccess role="teacher" /></Guard>}>
        <Route index element={<Navigate to="content" replace />} />
        <Route path="content" element={<TeacherCourseDetailPage tab="content" />} />
        <Route path="students" element={<TeacherCourseDetailPage tab="students" />} />
        <Route path="analytics" element={<TeacherClassAnalysisPage />} />
        <Route path="grades" element={<TeacherCourseDetailPage key="grades" tab="grades" />} />
        <Route path="grade-scheme" element={<TeacherCourseDetailPage key="grade-scheme" tab="grade-scheme" />} />
        <Route path="assignments" element={<CourseAssignmentsPage />} />
        <Route path="announcements" element={<CourseAnnouncementsPage />} />
        <Route path="quizzes" element={<CourseQuizzesPage />} />
        <Route path="attendance" element={<CourseAttendancePage />} />
        <Route path="files" element={<CourseFilesPage />} />
        <Route path="graph" element={<TeacherCourseGraphPage />} />
        <Route path="adaptive" element={<TeacherAdaptiveSettingsPage />} />
        <Route path="nodes/:nodeId" element={<TeacherNodeEditorPage />} />
        <Route path="*" element={<NotFound />} />
      </Route>

      <Route path="/faculty" element={<Guard roles={['faculty']}><AcademicWorkspace role="faculty" /></Guard>}>
        {facultyRoutes()}
        <Route path="profile" element={<FacultyAccountPage />} />
      </Route>

      <Route path="/admin" element={<Guard roles={['admin']}><Outlet /></Guard>}>
        <Route index element={<AdminDashboardPage />} />
        <Route path="announcements" element={<AdminAnnouncementsPage />} />
        <Route path="users" element={<AdminUsersPage />} />
        <Route path="program-management" element={<AdminProgramManagementPage />} />
        <Route path="enrollments" element={<AdminEnrollmentsPage />} />
        <Route element={<AcademicWorkspace role="admin" />}>
          {adminAcademicRoutes()}
        </Route>
      </Route>
      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}
