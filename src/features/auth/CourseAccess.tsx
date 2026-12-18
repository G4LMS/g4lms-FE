import { useState } from 'react';
import { Link, Outlet, useParams } from 'react-router-dom';
import { api } from '../../api/client';
import { useAsync } from '../common/useAsync';
import { AppHeader } from '../layout/AppHeader';
import { useAuth } from './AuthContext';

export function CourseAccess({ role }: { role: 'student' | 'teacher' }) {
  const { courseId = '' } = useParams();
  const { user } = useAuth();
  return <CourseAccessCheck key={JSON.stringify([user?.id, role, courseId])} role={role} courseId={courseId} />;
}

function CourseAccessCheck({ role, courseId }: { role: 'student' | 'teacher'; courseId: string }) {
  const [retry, setRetry] = useState(0);
  const { data, loading, error } = useAsync<Array<{ id: string }>>(
    () => role === 'teacher' ? api.getTeacherCourses() : api.getStudentCourses(),
    [role, retry],
  );
  if (data?.some((course) => course.id === courseId)) return <Outlet />;

  return (
    <div className="page">
      <AppHeader />
      <main className="container profile-container">
        <section className="dashboard-section">
          <h1>{loading ? 'Đang kiểm tra học phần' : error ? 'Chưa xác minh được học phần' : 'Học phần ngoài phạm vi truy cập'}</h1>
          {loading && <p role="status">Đang tải danh sách học phần…</p>}
          {error && <p className="form-error" role="alert">{error.message}</p>}
          {!loading && !error && <p>Học phần này không nằm trong danh sách {role === 'teacher' ? 'được phân công' : 'đã ghi danh'}.</p>}
          <div className="wizard-meta-row">
            <Link className="btn btn-outline" to={role === 'teacher' ? '/teacher/courses' : '/courses'}>Về danh sách học phần</Link>
            {error && <button type="button" className="btn btn-primary" onClick={() => setRetry((value) => value + 1)}>Thử lại</button>}
          </div>
        </section>
      </main>
    </div>
  );
}
