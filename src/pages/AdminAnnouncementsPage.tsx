import { Bell, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { api } from '../api/client';
import { useDialog } from '../features/common/DialogProvider';
import { AppHeader } from '../features/layout/AppHeader';
import type { AdminAnnouncementRecord, AdminCourseRecord } from '../types';

export default function AdminAnnouncementsPage() {
  const dialog = useDialog();
  const [announcements, setAnnouncements] = useState<AdminAnnouncementRecord[]>([]);
  const [courses, setCourses] = useState<AdminCourseRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  // Filter
  const [query, setQuery] = useState('');
  const [scopeFilter, setScopeFilter] = useState<'all' | 'global' | 'course'>('all');

  // Form Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<AdminAnnouncementRecord | null>(null);
  const [annTitle, setAnnTitle] = useState('');
  const [annBody, setAnnBody] = useState('');
  const [annIsGlobal, setAnnIsGlobal] = useState(true);
  const [annCourseId, setAnnCourseId] = useState('');
  const [annStatus, setAnnStatus] = useState<'draft' | 'published'>('published');

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [annList, courseList] = await Promise.all([
        api.getAdminAnnouncements(),
        api.getAdminCourses().catch(() => []),
      ]);
      setAnnouncements(annList);
      setCourses(courseList);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Không thể tải danh sách thông báo.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const openCreate = () => {
    setEditing(null);
    setAnnTitle('');
    setAnnBody('');
    setAnnIsGlobal(true);
    setAnnCourseId('');
    setAnnStatus('published');
    setError('');
    setMessage('');
    setModalOpen(true);
  };

  const openEdit = (item: AdminAnnouncementRecord) => {
    setEditing(item);
    setAnnTitle(item.title);
    setAnnBody(item.body);
    setAnnIsGlobal(item.isGlobal);
    setAnnCourseId(item.courseId ?? '');
    setAnnStatus(item.status);
    setError('');
    setMessage('');
    setModalOpen(true);
  };

  const saveAnnouncement = async (event: FormEvent) => {
    event.preventDefault();
    if (!annTitle.trim() || !annBody.trim()) {
      setError('Vui lòng nhập đầy đủ tiêu đề và nội dung thông báo.');
      return;
    }
    setBusy(true);
    setError('');
    setMessage('');
    try {
      if (editing) {
        const updated = await api.updateAdminAnnouncement(editing.id, {
          title: annTitle.trim(),
          body: annBody.trim(),
          status: annStatus,
          isGlobal: annIsGlobal,
        });
        setAnnouncements((current) => current.map((item) => (item.id === updated.id ? updated : item)));
        setMessage('Đã cập nhật thông báo.');
      } else {
        const created = await api.createAdminAnnouncement({
          title: annTitle.trim(),
          body: annBody.trim(),
          isGlobal: annIsGlobal,
          courseId: annIsGlobal ? null : (annCourseId || null),
          status: annStatus,
        });
        setAnnouncements((current) => [created, ...current]);
        setMessage('Đã tạo thông báo mới.');
      }
      setModalOpen(false);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Không thể lưu thông báo.');
    } finally {
      setBusy(false);
    }
  };

  const deleteAnnouncement = async (item: AdminAnnouncementRecord) => {
    if (!(await dialog.confirm(`Xóa thông báo "${item.title}"?`))) return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await api.deleteAdminAnnouncement(item.id);
      setAnnouncements((current) => current.filter((entry) => entry.id !== item.id));
      setMessage('Đã xóa thông báo.');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Không thể xóa thông báo.');
    } finally {
      setBusy(false);
    }
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return announcements.filter((item) => {
      if (scopeFilter === 'global' && !item.isGlobal) return false;
      if (scopeFilter === 'course' && item.isGlobal) return false;
      if (q && !`${item.title} ${item.body} ${item.courseName ?? ''}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [announcements, query, scopeFilter]);

  return (
    <div className="page">
      <AppHeader />
      <main className="container admin-container">
        <div className="admin-heading" style={{ marginBottom: 16 }}>
          <div>
            <span className="profile-kicker">Phòng Đào tạo</span>
            <h1 className="page-title">Thông báo Toàn trường</h1>
            <p className="muted">Đăng và quản lý thông báo học vụ chung toàn trường hoặc theo lớp học phần.</p>
          </div>
          <button type="button" className="btn btn-primary" onClick={openCreate}>
            <Plus size={14} /> Tạo thông báo mới
          </button>
        </div>

        <section className="dashboard-section">
          <div className="admin-filter-row" style={{ marginBottom: 14 }}>
            <div style={{ position: 'relative', display: 'inline-flex', alignItems: 'center', flex: '1 1 240px' }}>
              <Search size={14} style={{ position: 'absolute', left: 10, color: 'var(--muted)' }} />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Tìm tiêu đề hoặc nội dung thông báo..."
                style={{ paddingLeft: 32, width: '100%' }}
              />
            </div>
            <select aria-label="Lọc phạm vi" value={scopeFilter} onChange={(e) => setScopeFilter(e.target.value as 'all' | 'global' | 'course')}>
              <option value="all">Tất cả phạm vi ({announcements.length})</option>
              <option value="global">Toàn trường</option>
              <option value="course">Theo khóa học</option>
            </select>
          </div>

          {error && <p className="form-error" role="alert" style={{ marginBottom: 10 }}>{error}</p>}
          {message && <p className="admin-success" role="status" style={{ marginBottom: 10 }}>{message}</p>}

          {loading ? (
            <p className="muted">Đang tải danh sách thông báo...</p>
          ) : filtered.length === 0 ? (
            <div style={{ textAlign: 'center', padding: 28 }}>
              <Bell size={24} color="var(--muted)" />
              <p className="muted" style={{ margin: '8px 0 12px' }}>Chưa có thông báo nào phù hợp.</p>
              <button type="button" className="btn btn-primary sm" onClick={openCreate}>+ Tạo thông báo mới</button>
            </div>
          ) : (
            <div className="announcement-list">
              {filtered.map((item) => (
                <article className="announcement-card" key={item.id}>
                  <div className="announcement-card-heading">
                    <h2>{item.title}</h2>
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                      <span className="pill-badge">{item.isGlobal ? 'Toàn trường' : (item.courseName ?? 'Khóa học')}</span>
                      <span className={`pill-badge ${item.status === 'published' ? 'green' : 'amber'}`}>
                        {item.status === 'published' ? 'Đã đăng' : 'Bản nháp'}
                      </span>
                    </div>
                  </div>
                  <p>{item.body}</p>
                  <div className="announcement-card-footer">
                    <span className="muted-s">
                      {item.authorName} · {new Date(item.createdAt).toLocaleDateString('vi-VN')}
                    </span>
                    <div className="admin-row-actions">
                      <button className="btn btn-outline sm" type="button" disabled={busy} onClick={() => openEdit(item)}>
                        <Pencil size={12} /> Sửa
                      </button>
                      <button className="btn btn-reject sm" type="button" disabled={busy} onClick={() => void deleteAnnouncement(item)}>
                        <Trash2 size={12} /> Xóa
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        {modalOpen && (
          <div className="dialog-backdrop" role="presentation" onClick={() => setModalOpen(false)}>
            <form className="dialog-card admin-modal-card" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()} onSubmit={saveAnnouncement}>
              <h2 className="dialog-title">{editing ? 'Chỉnh sửa thông báo' : 'Tạo thông báo mới'}</h2>
              <label className="field">
                <span>Tiêu đề thông báo *</span>
                <input value={annTitle} onChange={(e) => setAnnTitle(e.target.value)} required maxLength={160} placeholder="Nhập tiêu đề thông báo..." />
              </label>
              <label className="field">
                <span>Nội dung thông báo *</span>
                <textarea rows={4} value={annBody} onChange={(e) => setAnnBody(e.target.value)} required maxLength={5000} placeholder="Nhập nội dung chi tiết..." />
              </label>
              <div className="form-grid-2">
                <label className="field">
                  <span>Phạm vi thông báo</span>
                  <select value={annIsGlobal ? 'global' : 'course'} onChange={(e) => setAnnIsGlobal(e.target.value === 'global')}>
                    <option value="global">Thông báo toàn trường</option>
                    <option value="course">Theo khóa học cụ thể</option>
                  </select>
                </label>
                <label className="field">
                  <span>Trạng thái</span>
                  <select value={annStatus} onChange={(e) => setAnnStatus(e.target.value as 'draft' | 'published')}>
                    <option value="published">Đăng ngay</option>
                    <option value="draft">Lưu nháp</option>
                  </select>
                </label>
              </div>
              {!annIsGlobal && (
                <label className="field">
                  <span>Chọn khóa học *</span>
                  <select value={annCourseId} onChange={(e) => setAnnCourseId(e.target.value)} required>
                    <option value="">-- Chọn khóa học --</option>
                    {courses.map((course) => (
                      <option key={course.id} value={course.id}>{course.code} - {course.title}</option>
                    ))}
                  </select>
                </label>
              )}
              <div className="dialog-actions">
                <button type="button" className="btn btn-outline" onClick={() => setModalOpen(false)}>Hủy</button>
                <button type="submit" className="btn btn-primary" disabled={busy}>
                  {busy ? 'Đang lưu...' : editing ? 'Lưu thay đổi' : 'Đăng thông báo'}
                </button>
              </div>
            </form>
          </div>
        )}
      </main>
    </div>
  );
}
