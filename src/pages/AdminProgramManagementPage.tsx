import {
  Building2,
  Calendar,
  ChevronDown,
  ChevronRight,
  Layers,
  Pencil,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { api } from '../api/client';
import { useDialog } from '../features/common/DialogProvider';
import { AppHeader } from '../features/layout/AppHeader';
import {
  dedupeProgramsByCohort,
  type AcademicAction,
  type AcademicCatalog,
  type Major,
  type Program,
} from '../features/academic/model';

type SectionRow = AcademicCatalog['sections'][number];
type TermRow = AcademicCatalog['terms'][number];

interface FacultyProgramCardProps {
  facultyName: string;
  facultyCode?: string;
  majors: Array<{
    major: Major;
    programs: Program[];
    sections: SectionRow[];
  }>;
  termById: Map<string, TermRow>;
  subjectById: Map<string, AcademicCatalog['subjects'][number]>;
  onCreateSection: (defaultSubjectId?: string) => void;
  onEditSection: (sec: SectionRow) => void;
  onDeleteSection: (sec: SectionRow) => void;
  busy: boolean;
}

function FacultyProgramCard({
  facultyName,
  facultyCode,
  majors,
  termById,
  subjectById,
  onCreateSection,
  onEditSection,
  onDeleteSection,
  busy,
}: FacultyProgramCardProps) {
  const [expanded, setExpanded] = useState(true);
  const totalSections = majors.reduce((sum, item) => sum + item.sections.length, 0);

  return (
    <section className="dashboard-section" style={{ padding: 0, overflow: 'hidden' }}>
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        aria-expanded={expanded}
        style={{
          width: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          padding: '14px 18px',
          background: '#f8fafc',
          border: 'none',
          borderBottom: expanded ? '1px solid var(--border)' : 'none',
          cursor: 'pointer',
          textAlign: 'left',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <Building2 size={16} color="var(--primary)" />
          <strong style={{ fontSize: 15, color: 'var(--ink)' }}>{facultyName}</strong>
          {facultyCode && <code>{facultyCode}</code>}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span className="pill-badge" style={{ fontVariantNumeric: 'tabular-nums' }}>
            {majors.length} ngành · {totalSections} lớp học phần
          </span>
          {expanded ? <ChevronDown size={16} color="var(--muted)" /> : <ChevronRight size={16} color="var(--muted)" />}
        </div>
      </button>

      {expanded && (
        <div style={{ padding: '14px 18px', display: 'grid', gap: 14 }}>
          {majors.map(({ major, programs, sections }) => {
            const firstSubId = programs[0]?.departments[0]?.subjectIds[0];
            return (
              <div key={major.id} className="proposal-card" style={{ background: '#fff' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 8 }}>
                  <div>
                    <strong style={{ fontSize: 14 }}>
                      <code>{major.code}</code> · {major.name}
                    </strong>
                    <div className="muted-s" style={{ marginTop: 2 }}>
                      {programs.length > 0
                        ? `Khóa áp dụng: ${programs.map((p) => `Khóa ${p.cohort}`).join(', ')}`
                        : 'Chưa có khung chương trình theo khóa'}
                    </div>
                  </div>
                  <button
                    type="button"
                    className="btn btn-outline sm"
                    disabled={busy}
                    onClick={() => onCreateSection(firstSubId)}
                  >
                    <Plus size={12} /> Mở lớp học phần
                  </button>
                </div>

                {sections.length === 0 ? (
                  <p className="muted-s" style={{ margin: 0 }}>Chưa có lớp học phần nào khớp học kỳ / năm đang lọc.</p>
                ) : (
                  <div className="academic-table">
                    <table className="admin-table">
                      <thead>
                        <tr>
                          <th>Mã lớp</th>
                          <th>Tên lớp học phần</th>
                          <th>Học phần</th>
                          <th>Học kỳ</th>
                          <th>Thao tác</th>
                        </tr>
                      </thead>
                      <tbody>
                        {sections.map((sec) => {
                          const sub = subjectById.get(sec.subjectId);
                          const term = termById.get(sec.termId);
                          return (
                            <tr key={sec.id}>
                              <td><code>{sec.code}</code></td>
                              <td><strong>{sec.name}</strong></td>
                              <td>{sub ? `${sub.code} · ${sub.name}` : sec.subjectId}</td>
                              <td><span className="pill-badge">{term ? `${term.code} · ${term.name}` : sec.termId}</span></td>
                              <td style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                                <button type="button" className="btn btn-outline sm" disabled={busy} onClick={() => onEditSection(sec)}>
                                  <Pencil size={12} /> Sửa
                                </button>
                                <button type="button" className="btn btn-reject sm" disabled={busy} onClick={() => onDeleteSection(sec)}>
                                  <Trash2 size={12} /> Xóa
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

export default function AdminProgramManagementPage() {
  const dialog = useDialog();
  const [catalog, setCatalog] = useState<AcademicCatalog | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  // 4-criteria Horizontal Filter Bar
  const [facultyFilter, setFacultyFilter] = useState('');
  const [majorFilter, setMajorFilter] = useState('');
  const [yearFilter, setYearFilter] = useState('');
  const [termFilter, setTermFilter] = useState('');

  // Section Modal (from Course Offering management)
  const [sectionModal, setSectionModal] = useState<{ open: boolean; editingId?: string }>({ open: false });
  const [secCode, setSecCode] = useState('');
  const [secName, setSecName] = useState('');
  const [secTermId, setSecTermId] = useState('');
  const [secSubjectId, setSecSubjectId] = useState('');

  // Term Modal
  const [termModalOpen, setTermModalOpen] = useState(false);
  const [termCode, setTermCode] = useState('');
  const [termName, setTermName] = useState('');
  const [termStart, setTermStart] = useState('');
  const [termEnd, setTermEnd] = useState('');

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const cat = await api.getAcademicCatalog();
      setCatalog(cat);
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

  const resetFilters = () => {
    setFacultyFilter('');
    setMajorFilter('');
    setYearFilter('');
    setTermFilter('');
  };

  // Dependent filter options
  const allFaculties = useMemo(() => {
    const names = new Set<string>();
    (catalog?.faculties ?? []).forEach((f) => names.add(f.name));
    (catalog?.majors ?? []).forEach((m) => names.add(m.faculty));
    return [...names];
  }, [catalog?.faculties, catalog?.majors]);

  const facultyCodeByName = useMemo(
    () => new Map((catalog?.faculties ?? []).map((f) => [f.name, f.code])),
    [catalog?.faculties],
  );

  const dependentMajors = useMemo(
    () => (catalog?.majors ?? []).filter((m) => !facultyFilter || m.faculty === facultyFilter),
    [catalog?.majors, facultyFilter],
  );

  const uniquePrograms = useMemo(
    () => dedupeProgramsByCohort(catalog?.programs ?? []),
    [catalog?.programs],
  );

  const availableYears = useMemo(
    () => [...new Set(uniquePrograms.map((p) => p.cohort.trim()).filter(Boolean))].sort((a, b) => b.localeCompare(a)),
    [uniquePrograms],
  );

  const termById = useMemo(
    () => new Map((catalog?.terms ?? []).map((t) => [t.id, t])),
    [catalog?.terms],
  );
  const subjectById = useMemo(
    () => new Map((catalog?.subjects ?? []).map((s) => [s.id, s])),
    [catalog?.subjects],
  );

  // Group into Faculty -> Majors -> Programs & Sections
  const facultyCards = useMemo(() => {
    const targetFaculties = facultyFilter ? [facultyFilter] : allFaculties;
    return targetFaculties
      .map((facName) => {
        const facMajors = dependentMajors
          .filter((m) => m.faculty === facName && (!majorFilter || m.id === majorFilter))
          .map((major) => {
            const progs = uniquePrograms.filter(
              (p) => p.majorId === major.id && (!yearFilter || p.cohort.trim() === yearFilter),
            );
            const majorSubjectIds = new Set(progs.flatMap((p) => p.departments.flatMap((d) => d.subjectIds)));
            const secs = (catalog?.sections ?? []).filter((s) => {
              if (termFilter && s.termId !== termFilter) return false;
              if (majorSubjectIds.size > 0 && !majorSubjectIds.has(s.subjectId)) return false;
              return true;
            });
            return { major, programs: progs, sections: secs };
          })
          .filter((item) => {
            if (yearFilter && item.programs.length === 0) return false;
            if (termFilter && item.sections.length === 0) return false;
            return true;
          });
        return {
          facultyName: facName,
          facultyCode: facultyCodeByName.get(facName),
          majors: facMajors,
        };
      })
      .filter((card) => card.majors.length > 0);
  }, [facultyFilter, allFaculties, dependentMajors, majorFilter, uniquePrograms, yearFilter, catalog?.sections, termFilter, facultyCodeByName]);

  // Section CRUD handlers
  const openCreateSection = (defaultSubjectId?: string) => {
    setSectionModal({ open: true });
    setSecCode('');
    setSecName('');
    setSecTermId(termFilter || catalog?.terms[0]?.id || '');
    setSecSubjectId(defaultSubjectId || catalog?.subjects[0]?.id || '');
  };

  const openEditSection = (sec: SectionRow) => {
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
        code: secCode.trim().toUpperCase(),
        name: secName.trim(),
        termId: secTermId,
        subjectId: secSubjectId,
      },
      sectionModal.editingId ? `Đã lưu thay đổi lớp ${secCode.trim().toUpperCase()}.` : `Đã mở lớp học phần ${secCode.trim().toUpperCase()}.`,
    );
    if (ok) setSectionModal({ open: false });
  };

  const deleteSection = async (sec: SectionRow) => {
    if (!(await dialog.confirm(`Xóa lớp học phần "${sec.code} · ${sec.name}"? Lớp đã có sinh viên ghi danh sẽ bị chặn xóa.`))) return;
    await mutateCatalog({ type: 'sectionDelete', id: sec.id }, `Đã xóa lớp học phần ${sec.code}.`);
  };

  const submitTerm = async (e: FormEvent) => {
    e.preventDefault();
    const ok = await mutateCatalog(
      { type: 'term', code: termCode.trim().toUpperCase(), name: termName.trim(), startsOn: termStart, endsOn: termEnd },
      `Đã tạo học kỳ ${termCode.trim().toUpperCase()}.`,
    );
    if (ok) {
      setTermModalOpen(false);
      setTermCode('');
      setTermName('');
      setTermStart('');
      setTermEnd('');
    }
  };

  const hasActiveFilters = Boolean(facultyFilter || majorFilter || yearFilter || termFilter);

  return (
    <div className="page">
      <AppHeader />
      <main className="container admin-container">
        <div className="admin-heading" style={{ marginBottom: 16 }}>
          <div>
            <span className="profile-kicker">Phòng Đào tạo</span>
            <h1 className="page-title">Quản trị chương trình</h1>
            <p className="muted">Tra cứu cấu trúc Khoa → Ngành → Năm / Học kỳ và quản lý mở lớp học phần phục vụ ghi danh.</p>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button type="button" className="btn btn-outline" onClick={() => setTermModalOpen(true)}>
              <Calendar size={14} /> Thêm học kỳ
            </button>
            <button type="button" className="btn btn-primary" onClick={() => openCreateSection()}>
              <Plus size={14} /> Tạo lớp học phần
            </button>
          </div>
        </div>

        {/* 1-Row Horizontal Filter Bar: Khoa | Ngành | Năm | Học kỳ */}
        <section className="dashboard-section" style={{ marginBottom: 16, padding: '14px 16px' }}>
          <div className="admin-filter-row">
            <label className="field" style={{ flex: '1 1 180px', margin: 0 }}>
              <span>Khoa</span>
              <select
                aria-label="Khoa"
                value={facultyFilter}
                onChange={(e) => {
                  setFacultyFilter(e.target.value);
                  setMajorFilter('');
                }}
              >
                <option value="">Tất cả Khoa</option>
                {allFaculties.map((f) => <option key={f} value={f}>{f}</option>)}
              </select>
            </label>
            <label className="field" style={{ flex: '1 1 180px', margin: 0 }}>
              <span>Ngành</span>
              <select aria-label="Ngành" value={majorFilter} onChange={(e) => setMajorFilter(e.target.value)}>
                <option value="">Tất cả Ngành</option>
                {dependentMajors.map((m) => <option key={m.id} value={m.id}>{m.code} · {m.name}</option>)}
              </select>
            </label>
            <label className="field" style={{ flex: '0 1 140px', margin: 0 }}>
              <span>Năm</span>
              <select aria-label="Năm" value={yearFilter} onChange={(e) => setYearFilter(e.target.value)}>
                <option value="">Tất cả Năm</option>
                {availableYears.map((y) => <option key={y} value={y}>Khóa {y}</option>)}
              </select>
            </label>
            <label className="field" style={{ flex: '0 1 170px', margin: 0 }}>
              <span>Học kỳ</span>
              <select aria-label="Học kỳ" value={termFilter} onChange={(e) => setTermFilter(e.target.value)}>
                <option value="">Tất cả Học kỳ</option>
                {(catalog?.terms ?? []).map((t) => <option key={t.id} value={t.id}>{t.code} · {t.name}</option>)}
              </select>
            </label>
            {hasActiveFilters && (
              <button type="button" className="btn btn-outline sm" style={{ alignSelf: 'flex-end', minHeight: 36 }} onClick={resetFilters}>
                <RotateCcw size={13} /> Đặt lại bộ lọc
              </button>
            )}
          </div>
        </section>

        {error && <p className="form-error" role="alert" style={{ marginBottom: 12 }}>{error}</p>}
        {message && <p className="admin-success" role="status" style={{ marginBottom: 12 }}>{message}</p>}

        {/* Vertical Stack of FacultyProgramCard Components */}
        {loading && !catalog ? (
          <div className="dashboard-section"><p className="muted">Đang tải dữ liệu chương trình theo Khoa...</p></div>
        ) : facultyCards.length === 0 ? (
          <div className="dashboard-section" style={{ textAlign: 'center', padding: 32 }}>
            <Layers size={26} color="var(--muted)" />
            <p className="muted" style={{ margin: '10px 0 12px' }}>Không có Khoa / ngành nào khớp với bộ lọc hiện tại.</p>
            {hasActiveFilters && (
              <button type="button" className="btn btn-outline sm" onClick={resetFilters}>
                <RotateCcw size={13} /> Đặt lại bộ lọc
              </button>
            )}
          </div>
        ) : (
          <div style={{ display: 'grid', gap: 16 }}>
            {facultyCards.map((card) => (
              <FacultyProgramCard
                key={card.facultyName}
                facultyName={card.facultyName}
                facultyCode={card.facultyCode}
                majors={card.majors}
                termById={termById}
                subjectById={subjectById}
                onCreateSection={openCreateSection}
                onEditSection={openEditSection}
                onDeleteSection={(sec) => void deleteSection(sec)}
                busy={busy}
              />
            ))}
          </div>
        )}

        {/* Modal: Create / Edit Section */}
        {sectionModal.open && (
          <div className="dialog-backdrop" role="presentation" onClick={() => setSectionModal({ open: false })}>
            <form className="dialog-card admin-modal-card" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()} onSubmit={submitSection}>
              <h2 className="dialog-title">{sectionModal.editingId ? 'Chỉnh sửa lớp học phần' : 'Tạo lớp học phần mới'}</h2>
              <div className="form-grid-2">
                <label className="field"><span>Mã lớp *</span><input required value={secCode} onChange={(e) => setSecCode(e.target.value)} placeholder="Nhập mã lớp học phần..." /></label>
                <label className="field">
                  <span>Học kỳ *</span>
                  <select required value={secTermId} onChange={(e) => setSecTermId(e.target.value)}>
                    <option value="">Chọn học kỳ</option>
                    {(catalog?.terms ?? []).map((t) => <option key={t.id} value={t.id}>{t.code} · {t.name}</option>)}
                  </select>
                </label>
              </div>
              <label className="field">
                <span>Học phần *</span>
                <select required value={secSubjectId} onChange={(e) => setSecSubjectId(e.target.value)}>
                  <option value="">Chọn học phần</option>
                  {(catalog?.subjects ?? []).map((s) => <option key={s.id} value={s.id}>{s.code} · {s.name}</option>)}
                </select>
              </label>
              <label className="field"><span>Tên lớp học phần *</span><input required value={secName} onChange={(e) => setSecName(e.target.value)} placeholder="VD: CTDL & GT - Nhóm L02" /></label>
              <div className="dialog-actions">
                <button type="button" className="btn btn-outline" onClick={() => setSectionModal({ open: false })}>Hủy</button>
                <button type="submit" className="btn btn-primary" disabled={busy}>
                  {sectionModal.editingId ? 'Lưu thay đổi' : 'Tạo lớp học phần'}
                </button>
              </div>
            </form>
          </div>
        )}

        {/* Modal: Create Term */}
        {termModalOpen && (
          <div className="dialog-backdrop" role="presentation" onClick={() => setTermModalOpen(false)}>
            <form className="dialog-card admin-modal-card" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()} onSubmit={submitTerm}>
              <h2 className="dialog-title">Tạo học kỳ mới</h2>
              <div className="form-grid-2">
                <label className="field"><span>Mã học kỳ *</span><input required value={termCode} onChange={(e) => setTermCode(e.target.value)} placeholder="VD: HK262" /></label>
                <label className="field"><span>Tên học kỳ *</span><input required value={termName} onChange={(e) => setTermName(e.target.value)} placeholder="VD: Học kỳ 2 (2026–2027)" /></label>
              </div>
              <div className="form-grid-2">
                <label className="field"><span>Ngày bắt đầu *</span><input type="date" required value={termStart} onChange={(e) => setTermStart(e.target.value)} /></label>
                <label className="field"><span>Ngày kết thúc *</span><input type="date" required value={termEnd} onChange={(e) => setTermEnd(e.target.value)} /></label>
              </div>
              <div className="dialog-actions">
                <button type="button" className="btn btn-outline" onClick={() => setTermModalOpen(false)}>Hủy</button>
                <button type="submit" className="btn btn-primary" disabled={busy}>Tạo học kỳ</button>
              </div>
            </form>
          </div>
        )}
      </main>
    </div>
  );
}
