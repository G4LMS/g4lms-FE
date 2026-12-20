import { BookOpen, Building2, Calendar, ClipboardCheck, Layers, Pencil, Plus, Trash2, Users } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../api/client';
import { useDialog } from '../features/common/DialogProvider';
import { AppHeader } from '../features/layout/AppHeader';
import { statusLabels, type AcademicAction, type AcademicCatalog } from '../features/academic/model';
import type { AdminCourseOption, AdminEnrollment, AdminStudentOption } from '../types';

type ProgramTab = 'sections' | 'enrollments' | 'terms' | 'reviews';

export default function AdminProgramManagementPage() {
  const dialog = useDialog();
  const [params, setParams] = useSearchParams();
  const rawTab = params.get('tab');
  const activeTab: ProgramTab =
    rawTab === 'enrollments' || rawTab === 'terms' || rawTab === 'reviews' ? rawTab : 'sections';

  const setTab = (tab: ProgramTab) => setParams(tab === 'sections' ? {} : { tab });

  const [catalog, setCatalog] = useState<AcademicCatalog | null>(null);
  const [enrollData, setEnrollData] = useState<{
    students: AdminStudentOption[];
    courses: AdminCourseOption[];
    enrollments: AdminEnrollment[];
  }>({ students: [], courses: [], enrollments: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  // Filters
  const [sectionQuery, setSectionQuery] = useState('');
  const [filterTermId, setFilterTermId] = useState('');
  const [filterSubjectId, setFilterSubjectId] = useState('');
  const [enrollQuery, setEnrollQuery] = useState('');
  const [reviewFilter, setReviewFilter] = useState<'submitted' | 'returned' | 'published' | 'all'>('submitted');

  // Section Modal
  const [sectionModal, setSectionModal] = useState<{ open: boolean; editingId?: string }>({ open: false });
  const [secCode, setSecCode] = useState('');
  const [secName, setSecName] = useState('');
  const [secTermId, setSecTermId] = useState('');
  const [secSubjectId, setSecSubjectId] = useState('');

  // Enrollment Modal
  const [enrollModalOpen, setEnrollModalOpen] = useState(false);
  const [enrollStudentId, setEnrollStudentId] = useState('');
  const [enrollCourseId, setEnrollCourseId] = useState('');

  // Term Modal
  const [termModal, setTermModal] = useState<{ open: boolean; editingId?: string }>({ open: false });
  const [termCode, setTermCode] = useState('');
  const [termName, setTermName] = useState('');
  const [termStart, setTermStart] = useState('');
  const [termEnd, setTermEnd] = useState('');

  // Faculty Modal
  const [facModal, setFacModal] = useState<{ open: boolean; editingId?: string }>({ open: false });
  const [facCode, setFacCode] = useState('');
  const [facName, setFacName] = useState('');

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [cat, enr] = await Promise.all([
        api.getAcademicCatalog().catch(() => null),
        api.getAdminEnrollments().catch(() => ({ students: [], courses: [], enrollments: [] })),
      ]);
      if (cat) setCatalog(cat);
      setEnrollData(enr);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Không thể tải dữ liệu quản trị chương trình.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const mutateCatalog = async (action: AcademicAction, successText: string) => {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const next = await api.updateAcademicCatalog(action);
      setCatalog(next);
      setMessage(successText);
      return true;
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Thao tác chưa thành công.');
      return false;
    } finally {
      setBusy(false);
    }
  };

  const openCreateSection = () => {
    setSectionModal({ open: true });
    setSecCode('');
    setSecName('');
    setSecTermId(catalog?.terms[0]?.id ?? '');
    setSecSubjectId(catalog?.subjects[0]?.id ?? '');
  };

  const openEditSection = (sec: AcademicCatalog['sections'][number]) => {
    setSectionModal({ open: true, editingId: sec.id });
    setSecCode(sec.code);
    setSecName(sec.name);
    setSecTermId(sec.termId);
    setSecSubjectId(sec.subjectId);
  };

  const submitSection = async (e: FormEvent) => {
    e.preventDefault();
    const ok = await mutateCatalog(
      {
        type: 'section',
        id: sectionModal.editingId,
        code: secCode.trim(),
        name: secName.trim(),
        termId: secTermId,
        subjectId: secSubjectId,
      },
      sectionModal.editingId ? `Đã cập nhật lớp học phần ${secCode.trim()}.` : `Đã tạo lớp học phần ${secCode.trim()}.`,
    );
    if (ok) setSectionModal({ open: false });
  };

  const deleteSection = async (sec: AcademicCatalog['sections'][number]) => {
    if (!(await dialog.confirm(`Xóa lớp học phần "${sec.code} · ${sec.name}"? Lớp đã có sinh viên ghi danh sẽ bị chặn xóa.`))) return;
    await mutateCatalog({ type: 'sectionDelete', id: sec.id }, `Đã xóa lớp học phần ${sec.code}.`);
  };

  const submitEnrollment = async (e: FormEvent) => {
    e.preventDefault();
    if (!enrollStudentId || !enrollCourseId) return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await api.createAdminEnrollment({ studentId: enrollStudentId, courseId: enrollCourseId });
      setEnrollModalOpen(false);
      setEnrollStudentId('');
      setEnrollCourseId('');
      setMessage('Đã ghi danh sinh viên thành công.');
      await loadAll();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Không thể ghi danh sinh viên.');
    } finally {
      setBusy(false);
    }
  };

  const removeEnrollment = async (enr: AdminEnrollment) => {
    if (!(await dialog.confirm(`Hủy ghi danh sinh viên ${enr.studentName} khỏi ${enr.courseCode}?`))) return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await api.deleteAdminEnrollment(enr.id);
      setEnrollData((curr) => ({ ...curr, enrollments: curr.enrollments.filter((x) => x.id !== enr.id) }));
      setMessage(`Đã hủy ghi danh ${enr.studentName}.`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Không thể hủy ghi danh.');
    } finally {
      setBusy(false);
    }
  };

  const openCreateTerm = () => {
    setTermModal({ open: true });
    setTermCode('');
    setTermName('');
    setTermStart('');
    setTermEnd('');
  };

  const openEditTerm = (t: AcademicCatalog['terms'][number]) => {
    setTermModal({ open: true, editingId: t.id });
    setTermCode(t.code);
    setTermName(t.name);
    setTermStart(t.startsOn);
    setTermEnd(t.endsOn);
  };

  const submitTerm = async (e: FormEvent) => {
    e.preventDefault();
    if (termEnd < termStart) {
      setError('Ngày kết thúc phải từ ngày bắt đầu trở đi.');
      return;
    }
    const ok = await mutateCatalog(
      { type: 'term', id: termModal.editingId, code: termCode.trim(), name: termName.trim(), startsOn: termStart, endsOn: termEnd },
      termModal.editingId ? `Đã cập nhật học kỳ ${termCode.trim()}.` : `Đã tạo học kỳ ${termCode.trim()}.`,
    );
    if (ok) setTermModal({ open: false });
  };

  const deleteTerm = async (t: AcademicCatalog['terms'][number]) => {
    if (!(await dialog.confirm(`Xóa học kỳ "${t.code} · ${t.name}"? Học kỳ đã có lớp học phần sẽ bị chặn xóa.`))) return;
    await mutateCatalog({ type: 'termDelete', id: t.id }, `Đã xóa học kỳ ${t.code}.`);
  };

  const submitFaculty = async (e: FormEvent) => {
    e.preventDefault();
    const ok = await mutateCatalog(
      { type: 'faculty', id: facModal.editingId, code: facCode.trim(), name: facName.trim() },
      facModal.editingId ? `Đã cập nhật Khoa ${facName.trim()}.` : `Đã thêm Khoa ${facName.trim()}.`,
    );
    if (ok) setFacModal({ open: false });
  };

  const deleteFaculty = async (f: AcademicCatalog['faculties'][number]) => {
    if (!(await dialog.confirm(`Xóa Khoa "${f.name}"? Khoa đang có ngành trực thuộc sẽ bị chặn xóa.`))) return;
    await mutateCatalog({ type: 'facultyDelete', id: f.id }, `Đã xóa Khoa ${f.name}.`);
  };

  const sections = useMemo(() => {
    const list = catalog?.sections ?? [];
    return list.filter((s) => {
      if (filterTermId && s.termId !== filterTermId) return false;
      if (filterSubjectId && s.subjectId !== filterSubjectId) return false;
      if (sectionQuery.trim()) {
        const q = sectionQuery.trim().toLowerCase();
        if (!`${s.code} ${s.name}`.toLowerCase().includes(q)) return false;
      }
      return true;
    });
  }, [catalog?.sections, filterTermId, filterSubjectId, sectionQuery]);

  const filteredEnrollments = useMemo(() => {
    const q = enrollQuery.trim().toLowerCase();
    if (!q) return enrollData.enrollments;
    return enrollData.enrollments.filter((e) =>
      `${e.studentName} ${e.studentEmail} ${e.courseCode} ${e.courseTitle}`.toLowerCase().includes(q),
    );
  }, [enrollData.enrollments, enrollQuery]);

  const versions = catalog?.versions ?? [];
  const submittedCount = versions.filter((v) => v.status === 'submitted').length;
  const filteredVersions = versions.filter((v) => reviewFilter === 'all' || v.status === reviewFilter);

  const primaryCta = () => {
    if (activeTab === 'sections') return <button type="button" className="btn btn-primary" onClick={openCreateSection}><Plus size={14} /> Tạo lớp học phần</button>;
    if (activeTab === 'enrollments') return <button type="button" className="btn btn-primary" onClick={() => setEnrollModalOpen(true)}><Plus size={14} /> Ghi danh sinh viên</button>;
    if (activeTab === 'terms') return <button type="button" className="btn btn-primary" onClick={openCreateTerm}><Plus size={14} /> Tạo học kỳ</button>;
    return (
      <button type="button" className="btn btn-primary" onClick={() => { setFacModal({ open: true }); setFacCode(''); setFacName(''); }}>
        <Plus size={14} /> Thêm Khoa mới
      </button>
    );
  };

  return (
    <div className="page">
      <AppHeader />
      <main className="container admin-container">
        <div className="admin-heading" style={{ marginBottom: 16 }}>
          <div>
            <span className="profile-kicker">Phòng Đào tạo</span>
            <h1 className="page-title">Quản trị chương trình</h1>
            <p className="muted">Quản lý lớp học phần, ghi danh sinh viên, học kỳ, danh mục Khoa và xét duyệt đồ thị CTĐT.</p>
          </div>
          {primaryCta()}
        </div>

        {/* 4 KPI Cards */}
        <section className="attendance-summary" style={{ marginBottom: 18 }}>
          <div><span><Calendar size={13} /> Học kỳ</span><strong>{catalog?.terms.length ?? 0}</strong></div>
          <div><span><Layers size={13} /> Lớp học phần</span><strong>{catalog?.sections.length ?? 0}</strong></div>
          <div><span><Users size={13} /> Lượt ghi danh</span><strong>{enrollData.enrollments.length}</strong></div>
          <div><span><ClipboardCheck size={13} /> CTĐT chờ duyệt</span><strong>{submittedCount}</strong></div>
        </section>

        {/* Clean Horizontal Tabs */}
        <div className="tabs-pill course-detail-tabs" style={{ marginBottom: 18 }}>
          <button type="button" className={activeTab === 'sections' ? 'on' : ''} onClick={() => setTab('sections')}>
            <Layers size={14} /> Lớp học phần ({catalog?.sections.length ?? 0})
          </button>
          <button type="button" className={activeTab === 'enrollments' ? 'on' : ''} onClick={() => setTab('enrollments')}>
            <Users size={14} /> Ghi danh ({enrollData.enrollments.length})
          </button>
          <button type="button" className={activeTab === 'terms' ? 'on' : ''} onClick={() => setTab('terms')}>
            <Calendar size={14} /> Học kỳ ({catalog?.terms.length ?? 0})
          </button>
          <button type="button" className={activeTab === 'reviews' ? 'on' : ''} onClick={() => setTab('reviews')}>
            <Building2 size={14} /> Khoa &amp; Duyệt CTĐT {submittedCount > 0 ? `(${submittedCount})` : ''}
          </button>
        </div>

        {error && <p className="form-error" role="alert" style={{ marginBottom: 12 }}>{error}</p>}
        {message && <p className="admin-success" role="status" style={{ marginBottom: 12 }}>{message}</p>}

        {loading && !catalog ? (
          <div className="dashboard-section"><p className="muted">Đang tải dữ liệu quản trị chương trình...</p></div>
        ) : activeTab === 'sections' ? (
          <section className="dashboard-section">
            <div className="admin-filter-row" style={{ marginBottom: 14 }}>
              <input
                value={sectionQuery}
                onChange={(e) => setSectionQuery(e.target.value)}
                placeholder="Tìm theo mã lớp hoặc tên lớp..."
                style={{ flex: '1 1 220px' }}
              />
              <select value={filterTermId} onChange={(e) => setFilterTermId(e.target.value)}>
                <option value="">Tất cả học kỳ</option>
                {(catalog?.terms ?? []).map((t) => <option key={t.id} value={t.id}>{t.code} · {t.name}</option>)}
              </select>
              <select value={filterSubjectId} onChange={(e) => setFilterSubjectId(e.target.value)}>
                <option value="">Tất cả học phần</option>
                {(catalog?.subjects ?? []).map((s) => <option key={s.id} value={s.id}>{s.code} · {s.name}</option>)}
              </select>
            </div>

            {sections.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '28px 16px' }}>
                <BookOpen size={24} color="var(--muted)" />
                <p className="muted" style={{ margin: '8px 0 12px' }}>Chưa có lớp học phần phù hợp.</p>
                <button type="button" className="btn btn-primary sm" onClick={openCreateSection}>+ Tạo lớp học phần</button>
              </div>
            ) : (
              <div className="academic-table">
                <table className="admin-table">
                  <thead><tr><th>Mã lớp</th><th>Tên lớp học phần</th><th>Học phần</th><th>Học kỳ</th><th>Thao tác</th></tr></thead>
                  <tbody>
                    {sections.map((sec) => {
                      const sub = catalog?.subjects.find((s) => s.id === sec.subjectId);
                      const term = catalog?.terms.find((t) => t.id === sec.termId);
                      return (
                        <tr key={sec.id}>
                          <td><code>{sec.code}</code></td>
                          <td><strong>{sec.name}</strong></td>
                          <td>{sub ? `${sub.code} · ${sub.name}` : sec.subjectId}</td>
                          <td>{term ? `${term.code} · ${term.name}` : sec.termId}</td>
                          <td style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                            <button type="button" className="btn btn-outline sm" onClick={() => openEditSection(sec)}><Pencil size={12} /> Sửa</button>
                            <button type="button" className="btn btn-outline sm" onClick={() => setTab('enrollments')}>Ghi danh</button>
                            <button type="button" className="btn btn-reject sm" disabled={busy} onClick={() => void deleteSection(sec)}><Trash2 size={12} /> Xóa</button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        ) : activeTab === 'enrollments' ? (
          <section className="dashboard-section">
            <div className="admin-filter-row" style={{ marginBottom: 14 }}>
              <input
                value={enrollQuery}
                onChange={(e) => setEnrollQuery(e.target.value)}
                placeholder="Tìm sinh viên, email hoặc mã lớp/khóa học..."
                style={{ flex: '1 1 260px' }}
              />
            </div>
            {filteredEnrollments.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '28px 16px' }}>
                <Users size={24} color="var(--muted)" />
                <p className="muted" style={{ margin: '8px 0 12px' }}>Chưa có lượt ghi danh nào.</p>
                <button type="button" className="btn btn-primary sm" onClick={() => setEnrollModalOpen(true)}>+ Ghi danh sinh viên</button>
              </div>
            ) : (
              <div className="academic-table">
                <table className="admin-table">
                  <thead><tr><th>Sinh viên</th><th>Khóa học / Lớp</th><th>Ngày ghi danh</th><th>Tiến độ</th><th>Thao tác</th></tr></thead>
                  <tbody>
                    {filteredEnrollments.map((enr) => (
                      <tr key={enr.id}>
                        <td><strong>{enr.studentName}</strong><div className="muted-xs">{enr.studentEmail}</div></td>
                        <td><code>{enr.courseCode}</code> · {enr.courseTitle}</td>
                        <td>{new Date(enr.enrolledAt).toLocaleDateString('vi-VN')}</td>
                        <td>{enr.progress}%</td>
                        <td>
                          <button type="button" className="btn btn-reject sm" disabled={busy} onClick={() => void removeEnrollment(enr)}>
                            Hủy ghi danh
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        ) : activeTab === 'terms' ? (
          <section className="dashboard-section">
            {(catalog?.terms ?? []).length === 0 ? (
              <div style={{ textAlign: 'center', padding: '28px 16px' }}>
                <Calendar size={24} color="var(--muted)" />
                <p className="muted" style={{ margin: '8px 0 12px' }}>Chưa có học kỳ nào.</p>
                <button type="button" className="btn btn-primary sm" onClick={openCreateTerm}>+ Tạo học kỳ</button>
              </div>
            ) : (
              <div className="academic-table">
                <table className="admin-table">
                  <thead><tr><th>Mã học kỳ</th><th>Tên học kỳ</th><th>Ngày bắt đầu</th><th>Ngày kết thúc</th><th>Thao tác</th></tr></thead>
                  <tbody>
                    {(catalog?.terms ?? []).map((t) => (
                      <tr key={t.id}>
                        <td><code>{t.code}</code></td>
                        <td><strong>{t.name}</strong></td>
                        <td>{t.startsOn}</td>
                        <td>{t.endsOn}</td>
                        <td style={{ display: 'flex', gap: 6 }}>
                          <button type="button" className="btn btn-outline sm" onClick={() => openEditTerm(t)}><Pencil size={12} /> Sửa</button>
                          <button type="button" className="btn btn-reject sm" disabled={busy} onClick={() => void deleteTerm(t)}><Trash2 size={12} /> Xóa</button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        ) : (
          <div style={{ display: 'grid', gap: 16 }}>
            <section className="dashboard-section">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginBottom: 12, flexWrap: 'wrap' }}>
                <h2 className="admin-card-title" style={{ margin: 0 }}>Danh mục Khoa ({catalog?.faculties.length ?? 0})</h2>
                <Link className="btn btn-outline sm" to="/admin/master-graph">Tra cứu Master Graph (Chỉ đọc)</Link>
              </div>
              <div className="academic-table">
                <table className="admin-table">
                  <thead><tr><th>Mã Khoa</th><th>Tên Khoa</th><th>Thao tác</th></tr></thead>
                  <tbody>
                    {(catalog?.faculties ?? []).map((f) => (
                      <tr key={f.id}>
                        <td><code>{f.code}</code></td>
                        <td><strong>{f.name}</strong></td>
                        <td style={{ display: 'flex', gap: 6 }}>
                          <button type="button" className="btn btn-outline sm" onClick={() => { setFacModal({ open: true, editingId: f.id }); setFacCode(f.code); setFacName(f.name); }}>
                            <Pencil size={12} /> Sửa
                          </button>
                          <button type="button" className="btn btn-reject sm" disabled={busy} onClick={() => void deleteFaculty(f)}>
                            <Trash2 size={12} /> Xóa Khoa
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            <section className="dashboard-section">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginBottom: 12, flexWrap: 'wrap' }}>
                <h2 className="admin-card-title" style={{ margin: 0 }}>Hàng đợi xét duyệt &amp; Phát hành CTĐT</h2>
                <div className="notif-filter-pills">
                  <button type="button" className={reviewFilter === 'submitted' ? 'on' : ''} onClick={() => setReviewFilter('submitted')}>Chờ duyệt ({submittedCount})</button>
                  <button type="button" className={reviewFilter === 'returned' ? 'on' : ''} onClick={() => setReviewFilter('returned')}>Đã trả lại</button>
                  <button type="button" className={reviewFilter === 'published' ? 'on' : ''} onClick={() => setReviewFilter('published')}>Đã phát hành</button>
                  <button type="button" className={reviewFilter === 'all' ? 'on' : ''} onClick={() => setReviewFilter('all')}>Tất cả</button>
                </div>
              </div>
              {filteredVersions.length === 0 ? <p className="muted">Không có phiên bản CTĐT nào trong mục này.</p> : (
                <div className="academic-table">
                  <table className="admin-table">
                    <thead><tr><th>Chương trình</th><th>Phiên bản</th><th>Trạng thái</th><th>Cập nhật</th><th>Thao tác</th></tr></thead>
                    <tbody>
                      {filteredVersions.map((v) => (
                        <tr key={v.id}>
                          <td><strong>{v.program.name}</strong> · Khóa {v.program.cohort}</td>
                          <td><code>{v.revision}</code></td>
                          <td><span className={`pill-badge ${v.status === 'published' ? 'green' : v.status === 'returned' ? 'red' : 'amber'}`}>{statusLabels[v.status]}</span></td>
                          <td>{v.date}</td>
                          <td><Link className="btn btn-outline sm" to={`/admin/master-graph/versions/${v.id}`}>Xem &amp; Xét duyệt</Link></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>
        )}

        {/* Section Modal */}
        {sectionModal.open && (
          <div className="dialog-backdrop" role="presentation" onClick={() => setSectionModal({ open: false })}>
            <form className="dialog-card admin-modal-card" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()} onSubmit={submitSection}>
              <h2 className="dialog-title">{sectionModal.editingId ? 'Chỉnh sửa lớp học phần' : 'Tạo lớp học phần mới'}</h2>
              <div className="form-grid-2">
                <label className="field"><span>Mã lớp *</span><input required value={secCode} onChange={(e) => setSecCode(e.target.value)} placeholder="VD: CO2003-L02" /></label>
                <label className="field"><span>Học kỳ *</span><select required value={secTermId} onChange={(e) => setSecTermId(e.target.value)}>
                  <option value="">Chọn học kỳ</option>
                  {(catalog?.terms ?? []).map((t) => <option key={t.id} value={t.id}>{t.code} · {t.name}</option>)}
                </select></label>
              </div>
              <label className="field"><span>Học phần *</span><select required value={secSubjectId} onChange={(e) => setSecSubjectId(e.target.value)}>
                <option value="">Chọn học phần</option>
                {(catalog?.subjects ?? []).map((s) => <option key={s.id} value={s.id}>{s.code} · {s.name}</option>)}
              </select></label>
              <label className="field"><span>Tên lớp học phần *</span><input required value={secName} onChange={(e) => setSecName(e.target.value)} placeholder="VD: Cấu trúc dữ liệu & Giải thuật · L02" /></label>
              <div className="dialog-actions">
                <button type="button" className="btn btn-outline" onClick={() => setSectionModal({ open: false })}>Hủy</button>
                <button type="submit" className="btn btn-primary" disabled={busy}>
                  {sectionModal.editingId ? 'Lưu thay đổi' : 'Tạo lớp học phần'}
                </button>
              </div>
            </form>
          </div>
        )}

        {/* Enrollment Modal */}
        {enrollModalOpen && (
          <div className="dialog-backdrop" role="presentation" onClick={() => setEnrollModalOpen(false)}>
            <form className="dialog-card admin-modal-card" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()} onSubmit={submitEnrollment}>
              <h2 className="dialog-title">Ghi danh sinh viên vào lớp học phần</h2>
              <label className="field"><span>Sinh viên *</span><select required value={enrollStudentId} onChange={(e) => setEnrollStudentId(e.target.value)}>
                <option value="">Chọn sinh viên</option>
                {enrollData.students.map((s) => <option key={s.id} value={s.id}>{s.name} · {s.email}</option>)}
              </select></label>
              <label className="field"><span>Khóa học / Lớp học phần *</span><select required value={enrollCourseId} onChange={(e) => setEnrollCourseId(e.target.value)}>
                <option value="">Chọn khóa học / lớp</option>
                {enrollData.courses.map((c) => <option key={c.id} value={c.id}>{c.code} · {c.title} ({c.semester} {c.year})</option>)}
              </select></label>
              <div className="dialog-actions">
                <button type="button" className="btn btn-outline" onClick={() => setEnrollModalOpen(false)}>Hủy</button>
                <button type="submit" className="btn btn-primary" disabled={busy || !enrollStudentId || !enrollCourseId}>Xác nhận ghi danh</button>
              </div>
            </form>
          </div>
        )}

        {/* Term Modal */}
        {termModal.open && (
          <div className="dialog-backdrop" role="presentation" onClick={() => setTermModal({ open: false })}>
            <form className="dialog-card admin-modal-card" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()} onSubmit={submitTerm}>
              <h2 className="dialog-title">{termModal.editingId ? 'Chỉnh sửa học kỳ' : 'Tạo học kỳ mới'}</h2>
              <div className="form-grid-2">
                <label className="field"><span>Mã học kỳ *</span><input required value={termCode} onChange={(e) => setTermCode(e.target.value)} placeholder="VD: HK262" /></label>
                <label className="field"><span>Tên học kỳ *</span><input required value={termName} onChange={(e) => setTermName(e.target.value)} placeholder="VD: Học kỳ 2 (2026–2027)" /></label>
                <label className="field"><span>Ngày bắt đầu *</span><input type="date" required value={termStart} onChange={(e) => setTermStart(e.target.value)} /></label>
                <label className="field"><span>Ngày kết thúc *</span><input type="date" required value={termEnd} onChange={(e) => setTermEnd(e.target.value)} /></label>
              </div>
              <div className="dialog-actions">
                <button type="button" className="btn btn-outline" onClick={() => setTermModal({ open: false })}>Hủy</button>
                <button type="submit" className="btn btn-primary" disabled={busy}>{termModal.editingId ? 'Lưu thay đổi' : 'Tạo học kỳ'}</button>
              </div>
            </form>
          </div>
        )}

        {/* Faculty Modal */}
        {facModal.open && (
          <div className="dialog-backdrop" role="presentation" onClick={() => setFacModal({ open: false })}>
            <form className="dialog-card admin-modal-card" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()} onSubmit={submitFaculty}>
              <h2 className="dialog-title">{facModal.editingId ? 'Chỉnh sửa Khoa' : 'Thêm Khoa mới'}</h2>
              <div className="form-grid-2">
                <label className="field"><span>Mã Khoa *</span><input required value={facCode} onChange={(e) => setFacCode(e.target.value)} placeholder="VD: CSE" /></label>
                <label className="field"><span>Tên Khoa *</span><input required value={facName} onChange={(e) => setFacName(e.target.value)} placeholder="VD: Khoa KH&KT Máy tính" /></label>
              </div>
              <div className="dialog-actions">
                <button type="button" className="btn btn-outline" onClick={() => setFacModal({ open: false })}>Hủy</button>
                <button type="submit" className="btn btn-primary" disabled={busy}>{facModal.editingId ? 'Lưu thay đổi' : 'Thêm Khoa'}</button>
              </div>
            </form>
          </div>
        )}
      </main>
    </div>
  );
}
