import { Plus, Search, Trash2, Users } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { api } from '../api/client';
import { useDialog } from '../features/common/DialogProvider';
import { AppHeader } from '../features/layout/AppHeader';
import type { AdminCourseOption, AdminEnrollment, AdminStudentOption } from '../types';

export default function AdminEnrollmentsPage() {
  const dialog = useDialog();
  const [students, setStudents] = useState<AdminStudentOption[]>([]);
  const [courses, setCourses] = useState<AdminCourseOption[]>([]);
  const [enrollments, setEnrollments] = useState<AdminEnrollment[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  // Filters
  const [query, setQuery] = useState('');
  const [courseFilter, setCourseFilter] = useState('');

  // Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [studentId, setStudentId] = useState('');
  const [courseId, setCourseId] = useState('');

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await api.getAdminEnrollments();
      setStudents(data.students);
      setCourses(data.courses);
      setEnrollments(data.enrollments);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Không thể tải dữ liệu ghi danh.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const openModal = () => {
    setStudentId(students[0]?.id ?? '');
    setCourseId(courseFilter || courses[0]?.id || '');
    setError('');
    setMessage('');
    setModalOpen(true);
  };

  const handleEnroll = async (e: FormEvent) => {
    e.preventDefault();
    if (!studentId || !courseId) return;
    if (enrollments.some((en) => en.studentId === studentId && en.courseId === courseId)) {
      setError('Sinh viên đã được ghi danh vào lớp học phần này (UC-AM-03 3a).');
      return;
    }
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const created = await api.createAdminEnrollment({ studentId, courseId });
      setEnrollments((prev) => [created, ...prev]);
      setMessage(`Đã ghi danh ${created.studentName} vào lớp ${created.courseCode}.`);
      setModalOpen(false);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Không thể ghi danh sinh viên.');
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (entry: AdminEnrollment) => {
    if (!(await dialog.confirm(`Hủy ghi danh sinh viên ${entry.studentName} khỏi lớp ${entry.courseCode} · ${entry.courseTitle}?`))) return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await api.deleteAdminEnrollment(entry.id);
      setEnrollments((prev) => prev.filter((item) => item.id !== entry.id));
      setMessage(`Đã hủy ghi danh ${entry.studentName}.`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Không thể hủy ghi danh.');
    } finally {
      setBusy(false);
    }
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return enrollments.filter((entry) => {
      if (courseFilter && entry.courseId !== courseFilter) return false;
      if (q && !`${entry.studentName} ${entry.studentEmail} ${entry.courseCode} ${entry.courseTitle}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [enrollments, query, courseFilter]);

  return (
    <div className="page">
      <AppHeader />
      <main className="container admin-container">
        <div className="admin-heading" style={{ marginBottom: 16 }}>
          <div>
            <span className="profile-kicker">Phòng Đào tạo · UC-AM-03</span>
            <h1 className="page-title">Quản lý Ghi danh</h1>
            <p className="muted">Ghi danh hoặc hủy ghi danh sinh viên vào các lớp học phần đang mở.</p>
          </div>
          <button type="button" className="btn btn-primary" onClick={openModal}>
            <Plus size={14} /> Ghi danh sinh viên
          </button>
        </div>

        <section className="dashboard-section">
          <div className="admin-filter-row" style={{ marginBottom: 14 }}>
            <div style={{ position: 'relative', display: 'inline-flex', alignItems: 'center', flex: '1 1 240px' }}>
              <Search size={14} style={{ position: 'absolute', left: 10, color: 'var(--muted)' }} />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Tìm sinh viên, email hoặc mã lớp..."
                style={{ paddingLeft: 32, width: '100%' }}
              />
            </div>
            <select aria-label="Lọc theo lớp học phần" value={courseFilter} onChange={(e) => setCourseFilter(e.target.value)}>
              <option value="">Tất cả lớp học phần ({courses.length})</option>
              {courses.map((c) => <option key={c.id} value={c.id}>{c.code} · {c.title}</option>)}
            </select>
          </div>

          {error && <p className="form-error" role="alert" style={{ marginBottom: 10 }}>{error}</p>}
          {message && <p className="admin-success" role="status" style={{ marginBottom: 10 }}>{message}</p>}

          {loading ? (
            <p className="muted">Đang tải danh sách ghi danh...</p>
          ) : filtered.length === 0 ? (
            <div style={{ textAlign: 'center', padding: 28 }}>
              <Users size={24} color="var(--muted)" />
              <p className="muted" style={{ margin: '8px 0 12px' }}>Chưa có lượt ghi danh nào phù hợp.</p>
              <button type="button" className="btn btn-primary sm" onClick={openModal}>+ Ghi danh sinh viên</button>
            </div>
          ) : (
            <div className="academic-table">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Sinh viên</th>
                    <th>Email</th>
                    <th>Lớp học phần</th>
                    <th>Ngày ghi danh</th>
                    <th>Tiến độ</th>
                    <th>Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((entry) => (
                    <tr key={entry.id}>
                      <td><strong>{entry.studentName}</strong></td>
                      <td>{entry.studentEmail}</td>
                      <td><code>{entry.courseCode}</code> · {entry.courseTitle}</td>
                      <td>{new Date(entry.enrolledAt).toLocaleDateString('vi-VN')}</td>
                      <td style={{ fontVariantNumeric: 'tabular-nums' }}>{entry.progress}%</td>
                      <td>
                        <button type="button" className="btn btn-reject sm" disabled={busy} onClick={() => void handleDelete(entry)}>
                          <Trash2 size={12} /> Hủy ghi danh
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {modalOpen && (
          <div className="dialog-backdrop" role="presentation" onClick={() => setModalOpen(false)}>
            <form className="dialog-card admin-modal-card" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()} onSubmit={handleEnroll}>
              <h2 className="dialog-title">Ghi danh sinh viên vào lớp học phần</h2>
              <label className="field">
                <span>Sinh viên *</span>
                <select required value={studentId} onChange={(e) => setStudentId(e.target.value)}>
                  <option value="">Chọn sinh viên</option>
                  {students.map((s) => <option key={s.id} value={s.id}>{s.name} ({s.email})</option>)}
                </select>
              </label>
              <label className="field">
                <span>Lớp học phần *</span>
                <select required value={courseId} onChange={(e) => setCourseId(e.target.value)}>
                  <option value="">Chọn lớp học phần</option>
                  {courses.map((c) => <option key={c.id} value={c.id}>{c.code} · {c.title}</option>)}
                </select>
              </label>
              {error && <p className="form-error" role="alert">{error}</p>}
              <div className="dialog-actions">
                <button type="button" className="btn btn-outline" onClick={() => setModalOpen(false)}>Hủy</button>
                <button type="submit" className="btn btn-primary" disabled={busy}>
                  {busy ? 'Đang ghi danh...' : 'Xác nhận ghi danh'}
                </button>
              </div>
            </form>
          </div>
        )}
      </main>
    </div>
  );
}
