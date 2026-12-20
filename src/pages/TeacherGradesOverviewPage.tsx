import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/client';
import { useAsync } from '../features/common/useAsync';
import { AppHeader } from '../features/layout/AppHeader';
import { useLanguage } from '../features/i18n/LanguageContext';

export default function TeacherGradesOverviewPage() {
  const { language } = useLanguage();
  const isVi = language === 'vi';
  const { data, error, loading } = useAsync(() => api.getTeacherCourses(), []);
  const [query, setQuery] = useState('');
  const courses = useMemo(() => (data ?? []).filter((course) =>
    `${course.code} ${course.title}`.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()),
  ), [data, query]);

  return (
    <div className="page">
      <AppHeader />
      <main className="container">
        <h1 className="page-title">{isVi ? 'Điểm số các lớp đang dạy' : 'Grades for my classes'}</h1>
        <section className="dashboard-section">
          <p className="muted-s">
            {isVi ? 'Chọn một lớp để xem bảng điểm của sinh viên trong lớp đó.' : 'Choose a class to view its student gradebook.'}
          </p>
          <div className="academic-filters">
            <label className="field">
              <span>{isVi ? 'Tìm lớp học' : 'Search classes'}</span>
              <input value={query} onChange={(event) => setQuery(event.target.value)} />
            </label>
          </div>
          {loading && <p className="muted" role="status">{isVi ? 'Đang tải danh sách lớp...' : 'Loading classes...'}</p>}
          {error && <p className="form-error" role="alert">{error.message}</p>}
          {!loading && !error && courses.length > 0 && (
            <div className="admin-table-wrap">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>{isVi ? 'Mã lớp' : 'Class code'}</th>
                    <th>{isVi ? 'Học phần' : 'Course'}</th>
                    <th>{isVi ? 'Học kỳ' : 'Term'}</th>
                    <th>{isVi ? 'Sinh viên' : 'Students'}</th>
                    <th>{isVi ? 'Bảng điểm' : 'Gradebook'}</th>
                  </tr>
                </thead>
                <tbody>
                  {courses.map((course) => (
                    <tr key={course.id}>
                      <td><strong>{course.code}</strong></td>
                      <td>{course.title}</td>
                      <td>{[course.semester, course.year].filter(Boolean).join(' · ') || '—'}</td>
                      <td>{course.students}</td>
                      <td>
                        <Link className="btn btn-outline sm" to={`/teacher/courses/${encodeURIComponent(course.id)}/grades`}>
                          {isVi ? 'Xem điểm' : 'View grades'}
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {!loading && !error && courses.length === 0 && (
            <p className="course-empty-section">
              {data?.length
                ? (isVi ? 'Không tìm thấy lớp học phù hợp.' : 'No matching classes found.')
                : (isVi ? 'Bạn chưa được phân công lớp học nào.' : 'No classes are assigned to you yet.')}
            </p>
          )}
        </section>
      </main>
    </div>
  );
}
