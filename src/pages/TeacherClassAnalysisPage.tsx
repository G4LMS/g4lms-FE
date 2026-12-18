import { Link, useParams } from 'react-router-dom';
import { api } from '../api/client';
import { useAsync } from '../features/common/useAsync';
import { AppHeader } from '../features/layout/AppHeader';

const bands = [
  { label: 'Dưới 5', min: 0, max: 5 },
  { label: '5 đến dưới 6,5', min: 5, max: 6.5 },
  { label: '6,5 đến dưới 8', min: 6.5, max: 8 },
  { label: '8 đến 10', min: 8, max: 10 },
];

export default function TeacherClassAnalysisPage() {
  const { courseId = '' } = useParams();
  const { data, loading, error } = useAsync(() => api.getTeacherGradebook(courseId), [courseId]);
  const scores = (data ?? []).flatMap(({ totalScore }) =>
    typeof totalScore === 'number' && Number.isFinite(totalScore) && totalScore >= 0 && totalScore <= 10 ? [totalScore] : []);
  return (
    <div className="page">
      <AppHeader />
      <main className="container">
        <Link to={`/teacher/courses/${courseId}/students`}>Quay lại danh sách sinh viên</Link>
        <h1>Phân tích lớp học phần</h1>
        <section className="dashboard-section">
          <h2>Phân phối điểm tổng kết</h2>
          {loading && <p role="status">Đang tải bảng điểm lớp…</p>}
          {error && <p role="alert" className="form-error">{error.message}</p>}
          {!loading && !error && (!scores.length ? <p className="muted">Chưa đủ dữ liệu điểm tổng kết để thống kê.</p> : <>
            <p>{scores.length} hồ sơ có điểm hợp lệ trong {data?.length} hồ sơ bảng điểm.</p>
            <div className="academic-table"><table className="admin-table">
              <thead><tr><th>Khoảng điểm</th><th>Số sinh viên</th><th>Tỷ lệ</th></tr></thead>
              <tbody>{bands.map(({ label, min, max }) => {
                const count = scores.filter((score) => score >= min && (max === 10 ? score <= max : score < max)).length;
                return <tr key={min}><td>{label}</td><td>{count}</td><td>{(100 * count / scores.length).toLocaleString('vi', { maximumFractionDigits: 1 })}%</td></tr>;
              })}</tbody>
            </table></div>
          </>)}
        </section>
        <section className="dashboard-section">
          <h2>Khái niệm sinh viên gặp khó khăn</h2>
          <p className="muted">Chưa có hợp đồng dữ liệu thống kê khái niệm theo đúng lớp và ngưỡng quan sát của UC-AN-02.</p>
        </section>
      </main>
    </div>
  );
}
