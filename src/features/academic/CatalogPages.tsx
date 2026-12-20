import { Lock, Plus, Trash2 } from 'lucide-react';
import { useState, type FormEvent, type ReactNode } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { api } from '../../api/client';
import { useDialog } from '../common/DialogProvider';
import { useAsync } from '../common/useAsync';
import { KnowledgeGraphCanvas } from '../graph/KnowledgeGraphCanvas';
import {
  dedupeProgramsByCohort,
  dedupeVersionsByCohort,
  statusLabels,
  type AcademicAction,
  type Major,
  type Program,
  type Subject,
} from './model';
import { AcademicNotFound, AcademicUnavailable, useAcademicWorkspace } from './Workspace';

function matches(query: string, ...values: string[]) {
  return values.join(' ').toLocaleLowerCase('vi').includes(query.trim().toLocaleLowerCase('vi'));
}

export const field = (fields: FormData, name: string) => String(fields.get(name) ?? '').trim();

export function AcademicForm({ children, action, verify, command, onSuccess }: {
  children: ReactNode;
  action: string;
  verify?: (fields: FormData) => string | undefined;
  command: (fields: FormData) => AcademicAction;
  onSuccess?: () => void;
}) {
  const { mutate } = useAcademicWorkspace();
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const issue = verify?.(fields);
    setSuccess(false);
    setError(issue ?? '');
    if (issue || busy) return;
    setBusy(true);
    try {
      await mutate(command(fields));
      setSuccess(true);
      onSuccess?.();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Không thể cập nhật dữ liệu.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="admin-form academic-form" onSubmit={submit} onChange={() => { setError(''); setSuccess(false); }}>
      {children}
      <button className="btn btn-primary" type="submit" disabled={busy}>{action}</button>
      {error && <p className="form-error" role="alert">{error}</p>}
      {success && <p className="admin-success" role="status">Đã cập nhật dữ liệu.</p>}
    </form>
  );
}

export function FacultyOverview() {
  const { base, catalog } = useAcademicWorkspace();
  const { data, loading, error } = useAsync(api.getMyProfile, []);
  const versions = dedupeVersionsByCohort(catalog?.versions ?? []);
  const reviewSubjects = (catalog?.subjects ?? []).filter((s) => s.needsBridgeReview);
  const pendingBridges = (catalog?.bridges ?? []).filter((b) => b.status === 'pending');
  const activeDraft = versions.find((v) => v.status !== 'published');
  const deptCount = (catalog?.programs ?? []).reduce((total, item) => total + item.departments.length, 0);
  const publishedSubjects = (catalog?.subjects ?? []).filter((s) => s.graphStatus === 'published').length;
  const counts = {
    draft: versions.filter((item) => item.status !== 'published').length,
    published: versions.filter((item) => item.status === 'published').length,
  };

  return (
    <main className="dashboard-section">
      <div className="admin-heading" style={{ marginBottom: 12 }}>
        <div>
          <h1>Tổng quan Khoa</h1>
          {loading && <p role="status">Đang tải thông tin đơn vị…</p>}
          {error && <p role="alert" className="form-error">{error.message}</p>}
          {data && <p className="muted">{data.fullName} · {data.faculty || 'Chưa có thông tin đơn vị'}</p>}
        </div>
      </div>

      {catalog && (
        <section className="attendance-summary" style={{ margin: '14px 0' }}>
          <div><span>Ngành đào tạo</span><strong>{catalog.majors.filter((m) => !m.archived).length}</strong></div>
          <div><span>Bộ môn</span><strong>{deptCount}</strong></div>
          <div><span>Học phần (Đã có đồ thị)</span><strong>{catalog.subjects.length} ({publishedSubjects})</strong></div>
          <div><span>Khung CTĐT (Nháp / Phát hành)</span><strong>{counts.draft} / {counts.published}</strong></div>
        </section>
      )}

      {(reviewSubjects.length > 0 || pendingBridges.length > 0) && (
        <section className="admin-card" style={{ borderColor: 'var(--orange-border)', background: 'var(--orange-soft)', marginBottom: 16 }}>
          <h2 style={{ color: 'var(--orange)', marginBottom: 8 }}>
            Cần xử lý ngay ({reviewSubjects.length + (pendingBridges.length > 0 && activeDraft ? 1 : 0)})
          </h2>
          <div style={{ display: 'grid', gap: 10 }}>
            {reviewSubjects.map((sub) => (
              <div key={sub.id} className="proposal-card" style={{ background: '#fff' }}>
                <div className="proposal-head">
                  <div>
                    <strong>Môn có đồ thị mới: <code>{sub.code}</code> · {sub.name}</strong>
                    <p className="muted-s">Phát hành v{sub.publishedCourseGraph?.releaseNo ?? '?'} — nên rà lại cầu nối liên môn.</p>
                  </div>
                  <Link className="btn btn-outline sm" to={`${base}/subjects/${sub.id}`}>Xem đồ thị môn</Link>
                </div>
              </div>
            ))}
            {pendingBridges.length > 0 && activeDraft && (
              <div className="proposal-card" style={{ background: '#fff' }}>
                <div className="proposal-head">
                  <div>
                    <strong>{pendingBridges.length} cầu nối liên môn đang chờ rà soát</strong>
                    <p className="muted-s">Kiểm tra tại bước K3 của đồ thị chương trình.</p>
                  </div>
                  <Link className="btn btn-outline sm" to={`${base}/wizard/${activeDraft.id}?step=3`}>Mở K3</Link>
                </div>
              </div>
            )}
          </div>
        </section>
      )}
    </main>
  );
}

export function MajorsPage() {
  const { base, catalog, mutate } = useAcademicWorkspace();
  const dialog = useDialog();
  const [query, setQuery] = useState('');
  const [creating, setCreating] = useState(false);
  const [editingMajor, setEditingMajor] = useState<Major | null>(null);
  const [actionError, setActionError] = useState('');
  const majors = catalog?.majors ?? [];
  const filtered = majors.filter((major) => matches(query, major.code, major.name));
  return (
    <main className="dashboard-section">
      <div className="admin-heading" style={{ marginBottom: 12 }}>
        <div>
          <h1>Ngành đào tạo</h1>
          <p className="muted">Quản lý danh mục ngành đào tạo thuộc phạm vi Khoa.</p>
        </div>
        <button type="button" className="btn btn-primary" onClick={() => { setEditingMajor(null); setCreating(true); }}>
          <Plus size={14} /> Thêm ngành đào tạo
        </button>
      </div>
      <div className="academic-filters">
        <label className="field"><span>Tìm ngành</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Mã ngành, tên ngành..." /></label>
      </div>
      {(creating || editingMajor) && (
        <div className="dialog-backdrop" role="presentation" onClick={() => { setCreating(false); setEditingMajor(null); }}>
          <div className="dialog-card admin-modal-card" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
            <h2 className="dialog-title">{editingMajor ? `Cập nhật ngành · ${editingMajor.code}` : 'Thêm ngành đào tạo mới'}</h2>
            <AcademicForm key={editingMajor?.id ?? 'new-major'} action={editingMajor ? 'Lưu thay đổi' : 'Thêm ngành đào tạo'}
              onSuccess={() => { setCreating(false); setEditingMajor(null); }}
              command={(fields) => ({
                type: 'major', id: editingMajor?.id, code: field(fields, 'code'), name: field(fields, 'name'),
              })}>
              <div className="form-grid-2">
                <label className="field"><span>Mã ngành *</span><input name="code" required defaultValue={editingMajor?.code} placeholder="VD: KHMT" /></label>
                <label className="field"><span>Tên ngành *</span><input name="name" required defaultValue={editingMajor?.name} placeholder="VD: Khoa học Máy tính" /></label>
              </div>
              <button type="button" className="btn btn-outline sm" onClick={() => { setCreating(false); setEditingMajor(null); }}>Hủy</button>
            </AcademicForm>
          </div>
        </div>
      )}
      {actionError && <p className="form-error" role="alert" style={{ marginBottom: 8 }}>{actionError}</p>}
      {!catalog ? <AcademicUnavailable resource="Danh mục ngành" /> : filtered.length ? (
        <div className="academic-table"><table className="admin-table">
          <thead><tr><th>Mã ngành</th><th>Tên ngành</th><th>Đơn vị</th><th>Trạng thái</th><th>Thao tác</th></tr></thead>
          <tbody>{filtered.map((major) => <tr key={major.id} style={major.archived ? { opacity: 0.65 } : undefined}>
            <td><code>{major.code}</code></td>
            <td>{major.name}</td>
            <td>{major.faculty}</td>
            <td><span className={`pill-badge ${major.archived ? 'muted' : 'green'}`}>{major.archived ? 'Lưu trữ' : 'Hoạt động'}</span></td>
            <td style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <Link className="btn btn-outline sm" to={`${base}/programs?major=${encodeURIComponent(major.id)}`}>Chương trình</Link>
              <button type="button" className="btn btn-outline sm" onClick={() => { setCreating(false); setEditingMajor(major); }}>Sửa</button>
              <button type="button" className="btn btn-outline sm" onClick={() => void mutate({ type: 'majorArchive', id: major.id, archived: !major.archived })}>
                {major.archived ? 'Khôi phục' : 'Lưu trữ'}
              </button>
              <button
                type="button"
                className="btn btn-reject sm"
                onClick={async () => {
                  setActionError('');
                  if (!(await dialog.confirm(`Xóa ngành "${major.code} · ${major.name}"? Ngành đã có khung CTĐT sẽ được chặn xóa cứng.`))) return;
                  try {
                    await mutate({ type: 'majorDelete', id: major.id });
                  } catch (reason) {
                    setActionError(reason instanceof Error ? reason.message : 'Không thể xóa ngành.');
                  }
                }}
              >
                Xóa
              </button>
            </td>
          </tr>)}</tbody>
        </table></div>
      ) : <p className="muted">Không tìm thấy ngành phù hợp.</p>}
    </main>
  );
}

function ProgramForm({ program, onDone }: { program?: Program; onDone?: () => void }) {
  const { catalog } = useAcademicWorkspace();
  return (
    <section className="admin-card">
      <h2>{program ? 'Cập nhật khung chương trình' : 'Thêm chương trình'}</h2>
      <AcademicForm action="Lưu khung chương trình" onSuccess={onDone} command={(fields) => ({
        type: 'program', id: program?.id, majorId: program?.majorId ?? field(fields, 'major'),
        name: field(fields, 'name'), cohort: field(fields, 'cohort'), version: field(fields, 'version'),
      })}>
        {program ? <p>Ngành: {catalog?.majors.find((item) => item.id === program.majorId)?.name}</p> : (
          <label className="field"><span>Ngành</span><select name="major" required defaultValue="">
            <option value="">Chọn ngành</option>
            {catalog?.majors.filter((m) => !m.archived).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select></label>
        )}
        <label className="field"><span>Tên chương trình</span><input name="name" required defaultValue={program?.name} /></label>
        <label className="field"><span>Khóa tuyển sinh</span><input name="cohort" required defaultValue={program?.cohort} /></label>
        <label className="field"><span>Phiên bản chương trình</span><input name="version" required defaultValue={program?.version} /></label>
      </AcademicForm>
    </section>
  );
}

export function ProgramsPage() {
  const { base, catalog, mutate } = useAcademicWorkspace();
  const dialog = useDialog();
  const [params, setParams] = useSearchParams();
  const major = params.get('major') ?? '';
  const [cohort, setCohort] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [newMajorId, setNewMajorId] = useState('');
  const [newCohort, setNewCohort] = useState('');
  const [newName, setNewName] = useState('');
  const [formError, setFormError] = useState('');
  const [actionError, setActionError] = useState('');
  const [actionMessage, setActionMessage] = useState('');
  const [busy, setBusy] = useState(false);

  const all = dedupeProgramsByCohort(catalog?.programs ?? []);
  const versionsByProgram = new Map(
    dedupeVersionsByCohort(catalog?.versions ?? []).map((v) => [v.program.id, v]),
  );
  const programs = all.filter((program) => (!major || program.majorId === major) && (!cohort || program.cohort === cohort));
  const activeMajors = (catalog?.majors ?? []).filter((m) => !m.archived);

  const openCreateModal = () => {
    const defaultMajor = major || activeMajors[0]?.id || '';
    setNewMajorId(defaultMajor);
    setNewCohort(String(new Date().getFullYear() + 1));
    setNewName('');
    setFormError('');
    setModalOpen(true);
  };

  const duplicateCohort = Boolean(
    newMajorId &&
    newCohort.trim() &&
    all.some((p) => p.majorId === newMajorId && p.cohort.trim() === newCohort.trim()),
  );

  const handleCreateProgram = async (e: FormEvent) => {
    e.preventDefault();
    setFormError('');
    const year = newCohort.trim();
    if (!newMajorId || !year) {
      setFormError('Vui lòng chọn ngành và nhập năm / khóa tuyển sinh.');
      return;
    }
    if (duplicateCohort) {
      setFormError(`Ngành này đã có khung chương trình cho khóa ${year}. Mỗi năm chỉ có đúng 1 khung duy nhất.`);
      return;
    }
    const majorObj = activeMajors.find((m) => m.id === newMajorId);
    const resolvedName = newName.trim() || `${majorObj?.name ?? 'Chương trình'} (Khung ${year})`;
    setBusy(true);
    try {
      await mutate({
        type: 'program',
        majorId: newMajorId,
        name: resolvedName,
        cohort: year,
        version: `CTĐT ${year}`,
        createDraft: true,
      });
      setActionMessage(`Đã tạo khung chương trình mới cho Khóa ${year}. Mở đồ thị để thực hiện tuần tự K1–K4.`);
      setModalOpen(false);
    } catch (reason) {
      setFormError(reason instanceof Error ? reason.message : 'Không thể tạo khung chương trình.');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteProgram = async (program: Program) => {
    setActionError('');
    setActionMessage('');
    if (!(await dialog.confirm(`Xóa khung chương trình "${program.name}" (Khóa ${program.cohort})? Thao tác này sẽ xóa cả đồ thị nháp gắn với khung năm này.`))) return;
    setBusy(true);
    try {
      await mutate({ type: 'programDelete', id: program.id });
      setActionMessage(`Đã xóa khung Khóa ${program.cohort}.`);
    } catch (reason) {
      setActionError(reason instanceof Error ? reason.message : 'Không thể xóa khung chương trình.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="dashboard-section">
      <div className="admin-heading" style={{ marginBottom: 12 }}>
        <div>
          <h1>Danh sách khung chương trình đào tạo</h1>
          <p className="muted">Mỗi khóa tuyển sinh của từng ngành có đúng 1 khung chương trình đào tạo và 1 đồ thị duy nhất.</p>
        </div>
        <button type="button" className="btn btn-primary" onClick={openCreateModal}>
          <Plus size={14} /> Thêm khung chương trình
        </button>
      </div>
      <div className="academic-filters">
        <label className="field"><span>Ngành</span><select value={major} onChange={(event) => setParams(event.target.value ? { major: event.target.value } : {})}>
          <option value="">Tất cả ngành</option>
          {catalog?.majors.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select></label>
        <label className="field"><span>Khóa tuyển sinh</span><select value={cohort} onChange={(event) => setCohort(event.target.value)}>
          <option value="">Tất cả khóa</option>
          {[...new Set(all.map((program) => program.cohort))].map((item) => <option key={item} value={item}>Khóa {item}</option>)}
        </select></label>
      </div>
      {actionError && <p className="form-error" role="alert" style={{ marginBottom: 10 }}>{actionError}</p>}
      {actionMessage && <p className="admin-success" role="status" style={{ marginBottom: 10 }}>{actionMessage}</p>}
      {!catalog ? <AcademicUnavailable resource="Khung chương trình" /> : programs.length ? (
        <div className="academic-table"><table className="admin-table"><thead><tr>
          <th>Khung chương trình</th><th>Ngành</th><th>Khóa tuyển sinh</th><th>Bộ môn</th><th>Trạng thái đồ thị</th><th>Thao tác</th>
        </tr></thead><tbody>{programs.map((program) => {
          const graphVer = versionsByProgram.get(program.id);
          const isPublished = graphVer?.status === 'published';
          return (
            <tr key={program.id}>
              <td><Link to={`${base}/programs/${program.id}`}><strong>{program.name}</strong></Link></td>
              <td>{catalog.majors.find((item) => item.id === program.majorId)?.name}</td>
              <td>Khóa {program.cohort}</td>
              <td>{program.departments.length}</td>
              <td>
                <span className={`pill-badge ${isPublished ? 'green' : ''}`}>
                  {isPublished ? <><Lock size={11} /> Đã phát hành · Đã khóa</> : graphVer ? statusLabels[graphVer.status] : 'Chưa có đồ thị'}
                </span>
              </td>
              <td style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {graphVer && (
                  isPublished ? (
                    <Link className="btn btn-outline sm" to={`${base}/master-graph/versions/${graphVer.id}`}>Xem đồ thị</Link>
                  ) : (
                    <Link className="btn btn-primary sm" to={`${base}/wizard/${graphVer.id}`}>Mở đồ thị cần chỉnh sửa</Link>
                  )
                )}
                <Link className="btn btn-outline sm" to={`${base}/programs/${program.id}`}>Quản lý môn &amp; bộ môn</Link>
                {!isPublished && (
                  <button type="button" className="btn btn-reject sm" disabled={busy} onClick={() => void handleDeleteProgram(program)}>
                    <Trash2 size={12} /> Xóa khung
                  </button>
                )}
              </td>
            </tr>
          );
        })}</tbody></table></div>
      ) : <p className="muted">Chưa có khung chương trình phù hợp.</p>}

      {modalOpen && (
        <div className="dialog-backdrop" role="presentation" onClick={() => setModalOpen(false)}>
          <form className="dialog-card admin-modal-card" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()} onSubmit={handleCreateProgram}>
            <h2 className="dialog-title">Tạo khung chương trình mới</h2>
            <div className="form-grid-2">
              <label className="field">
                <span>Ngành đào tạo *</span>
                <select required value={newMajorId} onChange={(e) => setNewMajorId(e.target.value)}>
                  <option value="">Chọn ngành</option>
                  {activeMajors.map((m) => <option key={m.id} value={m.id}>{m.code} · {m.name}</option>)}
                </select>
              </label>
              <label className="field">
                <span>Năm / Khóa tuyển sinh *</span>
                <input required value={newCohort} onChange={(e) => setNewCohort(e.target.value)} placeholder="VD: 2027" />
              </label>
            </div>
            {duplicateCohort && (
              <p className="form-error" role="alert">
                Ngành này đã có khung chương trình cho khóa {newCohort.trim()}. Mỗi năm chỉ có đúng 1 khung duy nhất.
              </p>
            )}
            <label className="field">
              <span>Tên mô tả ngắn (tùy chọn)</span>
              <input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="VD: Khoa học Máy tính (Khung 2027)" />
            </label>
            <p className="muted-s">Khung mới sẽ được khởi tạo ở trạng thái Nháp để thực hiện tuần tự các bước K1–K4.</p>
            {formError && <p className="form-error" role="alert">{formError}</p>}
            <div className="dialog-actions">
              <button type="button" className="btn btn-outline" onClick={() => setModalOpen(false)}>Hủy</button>
              <button type="submit" className="btn btn-primary" disabled={busy || duplicateCohort}>
                {busy ? 'Đang tạo...' : 'Tạo khung chương trình mới'}
              </button>
            </div>
          </form>
        </div>
      )}
    </main>
  );
}

export function ProgramDetailsPage() {
  const { base, catalog, mutate } = useAcademicWorkspace();
  const dialog = useDialog();
  const { programId } = useParams();
  const [editing, setEditing] = useState(false);
  const [creatingDept, setCreatingDept] = useState(false);
  const [addingExisting, setAddingExisting] = useState(false);
  const [creatingSubject, setCreatingSubject] = useState(false);
  if (!catalog) return <main className="dashboard-section"><h1>Chi tiết chương trình</h1><AcademicUnavailable resource="Phiên bản chương trình" /></main>;
  const program = catalog.programs.find((item) => item.id === programId);
  if (!program) return <AcademicNotFound />;

  const includedIds = new Set(program.departments.flatMap((d) => d.subjectIds));
  const availableSubjects = catalog.subjects.filter((s) => !s.archived && !includedIds.has(s.id));
  const versions = catalog.versions.filter((v) => v.program.id === program.id);

  const handleRemoveSubject = async (subject: Subject) => {
    const affectedCount = versions.reduce(
      (sum, v) => sum + v.relations.filter((r) => r.from === subject.id || r.to === subject.id).length,
      0,
    );
    const msg = affectedCount > 0
      ? `Gỡ ${subject.code} · ${subject.name} khỏi khung CTĐT? Cảnh báo: ${affectedCount} quan hệ liên môn gắn với môn này ở bản nháp sẽ bị gỡ.`
      : `Gỡ ${subject.code} · ${subject.name} khỏi khung CTĐT?`;
    if (!(await dialog.confirm(msg))) return;
    await mutate({ type: 'programRemoveSubject', programId: program.id, subjectId: subject.id });
  };

  return (
    <main className="dashboard-section">
      <Link to={`${base}/programs`}>← Danh sách khung chương trình đào tạo</Link>
      <h1>{program.name}</h1>
      <p className="muted">Khóa {program.cohort}</p>
      <div className="academic-filters" style={{ marginTop: 10 }}>
        <button type="button" className="btn btn-outline" aria-expanded={editing} onClick={() => setEditing(!editing)}>Sửa thông tin khung</button>
        <button type="button" className="btn btn-outline" onClick={() => setCreatingDept(!creatingDept)}>+ Thêm bộ môn</button>
        <button type="button" className="btn btn-outline" onClick={() => { setCreatingSubject(false); setAddingExisting(!addingExisting); }}>+ Thêm môn từ Catalog</button>
        <button type="button" className="btn btn-primary" onClick={() => { setAddingExisting(false); setCreatingSubject(!creatingSubject); }}>+ Tạo môn mới &amp; thêm vào khung</button>
      </div>

      {editing && <ProgramForm key={program.id} program={program} onDone={() => setEditing(false)} />}

      {versions.length > 0 && (() => {
        const v = dedupeVersionsByCohort(versions)[0];
        if (!v) return null;
        return (
          <section className="admin-card" style={{ marginBottom: 14 }}>
            <div className="proposal-head">
              <div>
                <h2 style={{ margin: 0 }}>Đồ thị chương trình · Khóa {program.cohort}</h2>
                <span className="muted-s">Cập nhật: {v.date}</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span className={`pill-badge ${v.status === 'published' ? 'green' : ''}`}>
                  {statusLabels[v.status]}
                </span>
                {v.status === 'published' ? (
                  <Link className="btn btn-outline sm" to={`${base}/master-graph/versions/${v.id}`}>Xem đồ thị</Link>
                ) : (
                  <Link className="btn btn-primary sm" to={`${base}/wizard/${v.id}`}>Mở đồ thị cần chỉnh sửa</Link>
                )}
              </div>
            </div>
          </section>
        );
      })()}

      {creatingDept && (
        <section className="admin-card">
          <h2>Thêm bộ môn mới vào {program.name}</h2>
          <AcademicForm action="Thêm bộ môn" onSuccess={() => setCreatingDept(false)} command={(fields) => ({
            type: 'department', programId: program.id, name: field(fields, 'name'),
          })}>
            <label className="field"><span>Tên bộ môn</span><input name="name" required placeholder="VD: Trí tuệ nhân tạo" /></label>
          </AcademicForm>
        </section>
      )}

      {addingExisting && (
        <section className="admin-card">
          <h2>Thêm học phần có sẵn vào khung CTĐT</h2>
          {availableSubjects.length === 0 ? <p className="muted">Tất cả học phần trong Catalog đã nằm trong khung này.</p> : (
            <AcademicForm action="Thêm vào khung" onSuccess={() => setAddingExisting(false)} command={(fields) => ({
              type: 'programAddSubject',
              programId: program.id,
              subjectId: field(fields, 'subjectId'),
              departmentId: field(fields, 'departmentId'),
              plannedSemester: Number(field(fields, 'semester')) || 1,
            })}>
              <label className="field"><span>Học phần</span><select name="subjectId" required defaultValue="">
                <option value="">Chọn học phần</option>
                {availableSubjects.map((s) => <option key={s.id} value={s.id}>{s.code} · {s.name}</option>)}
              </select></label>
              <label className="field"><span>Bộ môn</span><select name="departmentId" required defaultValue={program.departments[0]?.id ?? ''}>
                {program.departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
              </select></label>
              <label className="field"><span>Học kỳ dự kiến</span><input name="semester" type="number" min={1} max={12} defaultValue={1} required /></label>
            </AcademicForm>
          )}
        </section>
      )}

      {creatingSubject && (
        <section className="admin-card">
          <h2>Tạo học phần mới &amp; gắn ngay vào khung CTĐT</h2>
          <AcademicForm action="Tạo &amp; thêm vào khung" onSuccess={() => setCreatingSubject(false)} command={(fields) => ({
            type: 'subject',
            code: field(fields, 'code'),
            name: field(fields, 'name'),
            credits: Number(field(fields, 'credits')) || 3,
            courseType: (field(fields, 'courseType') as 'required' | 'elective') || 'required',
            knowledgeBlock: field(fields, 'knowledgeBlock'),
            addToProgramId: program.id,
            departmentId: field(fields, 'departmentId'),
            plannedSemester: Number(field(fields, 'semester')) || 1,
          })}>
            <label className="field"><span>Mã học phần *</span><input name="code" required placeholder="VD: CO4999" /></label>
            <label className="field"><span>Tên học phần *</span><input name="name" required placeholder="VD: Đồ án chuyên ngành AI" /></label>
            <label className="field"><span>Số tín chỉ</span><input name="credits" type="number" min={1} max={15} defaultValue={3} required /></label>
            <label className="field"><span>Loại môn</span><select name="courseType" defaultValue="required">
              <option value="required">Bắt buộc</option>
              <option value="elective">Tự chọn</option>
            </select></label>
            <label className="field"><span>Bộ môn</span><select name="departmentId" required defaultValue={program.departments[0]?.id ?? ''}>
              {program.departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select></label>
            <label className="field"><span>Học kỳ dự kiến</span><input name="semester" type="number" min={1} max={12} defaultValue={1} required /></label>
          </AcademicForm>
        </section>
      )}

      {program.departments.map((department) => {
        const deptSubjects = catalog.subjects.filter((subject) => department.subjectIds.includes(subject.id));
        return (
          <section className="admin-card" key={department.id}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 8 }}>
              <h2>{department.name} ({deptSubjects.length})</h2>
              {deptSubjects.length === 0 && (
                <button
                  type="button"
                  className="btn btn-outline sm"
                  onClick={async () => {
                    if (!(await dialog.confirm(`Xóa bộ môn rỗng "${department.name}"?`))) return;
                    await mutate({ type: 'departmentDelete', programId: program.id, departmentId: department.id });
                  }}
                >
                  Xóa bộ môn rỗng
                </button>
              )}
            </div>
            {deptSubjects.length === 0 ? <p className="muted">Chưa có học phần nào trong bộ môn này.</p> : (
              <div className="academic-table"><table className="admin-table">
                <thead><tr><th>Học phần</th><th>Tín chỉ</th><th>Học kỳ dự kiến</th><th>Đồ thị môn</th><th>Thao tác</th></tr></thead>
                <tbody>{deptSubjects.map((subject) => (
                  <tr key={subject.id}>
                    <td><Link to={`${base}/subjects/${subject.id}`}><code>{subject.code}</code> · {subject.name}</Link></td>
                    <td>{subject.credits}</td>
                    <td>
                      <input
                        type="number"
                        min={1}
                        max={12}
                        style={{ width: 68 }}
                        value={program.plannedSemesters?.[subject.id] ?? 1}
                        onChange={(e) => void mutate({
                          type: 'programSetSemester',
                          programId: program.id,
                          subjectId: subject.id,
                          semester: Math.max(1, Number(e.target.value) || 1),
                        })}
                      />
                    </td>
                    <td>
                      <span className={`pill-badge ${subject.graphStatus === 'published' ? 'green' : subject.graphStatus === 'draft' ? 'amber' : ''}`}>
                        {subject.graphStatus === 'published'
                          ? `Đã phát hành (v${subject.publishedCourseGraph?.releaseNo ?? 1})`
                          : subject.graphStatus === 'draft' ? 'Nháp' : 'Chưa có'}
                      </span>
                    </td>
                    <td>
                      <button type="button" className="btn btn-outline sm" onClick={() => void handleRemoveSubject(subject)}>Gỡ khỏi khung</button>
                    </td>
                  </tr>
                ))}</tbody>
              </table></div>
            )}
          </section>
        );
      })}
    </main>
  );
}

export function SubjectsPage() {
  const { base, catalog, mutate } = useAcademicWorkspace();
  const dialog = useDialog();
  const [params, setParams] = useSearchParams();
  const [subjectActionError, setSubjectActionError] = useState('');
  const [query, setQuery] = useState('');
  const [graphFilter, setGraphFilter] = useState<'all' | 'published' | 'draft' | 'none'>('all');
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<Subject | null>(null);
  const [importing, setImporting] = useState(false);
  const [importText, setImportText] = useState('CO4999, Đồ án chuyên ngành AI, 3, required, Chuyên ngành, 7');
  const [importNotice, setImportNotice] = useState('');
  const [reorganizing, setReorganizing] = useState(false);

  const programId = params.get('program') ?? catalog?.programs[0]?.id ?? '';
  const program = catalog?.programs.find((item) => item.id === programId);
  const allSubjects = catalog?.subjects ?? [];
  const filteredSubjects = allSubjects.filter((s) => {
    if (!matches(query, s.code, s.name, s.knowledgeBlock ?? '')) return false;
    const status = s.graphStatus ?? 'none';
    if (graphFilter !== 'all' && status !== graphFilter) return false;
    return true;
  });

  const handleImportCsv = async (event: FormEvent) => {
    event.preventDefault();
    setImportNotice('');
    try {
      const trimmed = importText.trim();
      let items: Array<{ code: string; name: string; credits: number; courseType?: 'required' | 'elective'; knowledgeBlock?: string; plannedSemester?: number }> = [];
      if (trimmed.startsWith('[')) {
        items = JSON.parse(trimmed);
      } else {
        items = trimmed.split(/\r?\n/).filter(Boolean).map((line) => {
          const [code = '', name = '', credits = '3', courseType = 'required', knowledgeBlock = '', sem = ''] = line.split(',').map((x) => x.trim());
          return {
            code,
            name,
            credits: Number(credits) || 3,
            courseType: courseType === 'elective' ? 'elective' : 'required',
            knowledgeBlock,
            plannedSemester: sem ? Number(sem) : undefined,
          };
        });
      }
      await mutate({
        type: 'subjectImport',
        programId: program?.id,
        departmentId: program?.departments[0]?.id,
        items,
      });
      setImportNotice(`Đã nhập ${items.length} học phần.`);
      setImporting(false);
    } catch (reason) {
      setImportNotice(reason instanceof Error ? reason.message : 'Dữ liệu CSV/JSON không hợp lệ.');
    }
  };

  const exportCsv = () => {
    const header = 'code,name,credits,courseType,knowledgeBlock,graphStatus\n';
    const body = filteredSubjects.map((s) =>
      `${s.code},"${s.name.replace(/"/g, '""')}",${s.credits},${s.courseType ?? 'required'},"${s.knowledgeBlock ?? ''}",${s.graphStatus ?? 'none'}`
    ).join('\n');
    const blob = new Blob([header + body], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'g4lms-course-catalog.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <main className="dashboard-section">
      <div className="admin-heading" style={{ marginBottom: 12 }}>
        <div>
          <h1>Danh mục học phần</h1>
          <p className="muted">Quản lý danh mục học phần thuộc phạm vi Khoa.</p>
        </div>
        <button type="button" className="btn btn-primary" onClick={() => { setEditing(null); setCreating(true); }}>
          <Plus size={14} /> Thêm học phần
        </button>
      </div>
      <div className="academic-filters">
        <label className="field"><span>Khung chương trình lọc</span><select value={programId} onChange={(event) => setParams({ program: event.target.value })}>
          <option value="">Tất cả học phần</option>
          {dedupeProgramsByCohort(catalog?.programs ?? []).map((item) => <option key={item.id} value={item.id}>{item.name} · Khóa {item.cohort}</option>)}
        </select></label>
        <label className="field"><span>Tìm học phần</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Mã môn, tên môn..." /></label>
        <label className="field"><span>Trạng thái đồ thị</span><select value={graphFilter} onChange={(e) => setGraphFilter(e.target.value as typeof graphFilter)}>
          <option value="all">Tất cả</option>
          <option value="published">Đã phát hành</option>
          <option value="draft">Đang nháp</option>
          <option value="none">Chưa có đồ thị</option>
        </select></label>
        <button type="button" className="btn btn-outline" onClick={() => setImporting(!importing)}>Import CSV/JSON</button>
        <button type="button" className="btn btn-outline" onClick={exportCsv}>Export CSV</button>
        {program && <button type="button" className="btn btn-outline" onClick={() => setReorganizing(!reorganizing)}>Chuyển bộ môn</button>}
      </div>

      {(creating || editing) && (
        <div className="dialog-backdrop" role="presentation" onClick={() => { setCreating(false); setEditing(null); }}>
          <div className="dialog-card admin-modal-card" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
            <h2 className="dialog-title">{editing ? `Cập nhật học phần · ${editing.code}` : 'Thêm học phần mới'}</h2>
            <AcademicForm key={editing?.id ?? 'new-subject'} action={editing ? 'Lưu thay đổi' : 'Thêm học phần'} onSuccess={() => { setCreating(false); setEditing(null); }} command={(fields) => ({
              type: 'subject',
              id: editing?.id,
              code: field(fields, 'code'),
              name: field(fields, 'name'),
              credits: Number(field(fields, 'credits')) || 3,
              courseType: (field(fields, 'courseType') as 'required' | 'elective') || 'required',
              knowledgeBlock: field(fields, 'knowledgeBlock'),
              description: field(fields, 'description'),
              addToProgramId: !editing && program ? (field(fields, 'attachProgram') === 'yes' ? program.id : undefined) : undefined,
              departmentId: program?.departments[0]?.id,
            })}>
              <div className="form-grid-2">
                <label className="field"><span>Mã học phần *</span><input name="code" required defaultValue={editing?.code} placeholder="VD: CO4999" /></label>
                <label className="field"><span>Số tín chỉ *</span><input name="credits" type="number" min={1} max={15} required defaultValue={editing?.credits ?? 3} /></label>
              </div>
              <label className="field"><span>Tên học phần *</span><input name="name" required defaultValue={editing?.name} placeholder="VD: Hệ thống thông minh" /></label>
              <div className="form-grid-2">
                <label className="field"><span>Loại môn</span><select name="courseType" defaultValue={editing?.courseType ?? 'required'}>
                  <option value="required">Bắt buộc</option>
                  <option value="elective">Tự chọn</option>
                </select></label>
                <label className="field"><span>Khối kiến thức</span><input name="knowledgeBlock" defaultValue={editing?.knowledgeBlock} placeholder="VD: Chuyên ngành" /></label>
              </div>
              <label className="field"><span>Mô tả ngắn</span><textarea name="description" rows={2} defaultValue={editing?.description} /></label>
              {!editing && program && (
                <label className="field"><span>Gắn luôn vào {program.name}?</span><select name="attachProgram" defaultValue="yes">
                  <option value="yes">Có, gắn vào bộ môn đầu tiên của khung</option>
                  <option value="no">Chỉ lưu vào Danh mục học phần</option>
                </select></label>
              )}
              <button type="button" className="btn btn-outline sm" onClick={() => { setCreating(false); setEditing(null); }}>Hủy</button>
            </AcademicForm>
          </div>
        </div>
      )}

      {importing && (
        <section className="admin-card">
          <h2>Import danh sách học phần (CSV hoặc JSON)</h2>
          <p className="muted-s">Định dạng CSV mỗi dòng: <code>mã, tên, tín chỉ, required/elective, khối kiến thức, học kỳ</code></p>
          <form className="admin-form" onSubmit={handleImportCsv}>
            <textarea rows={4} value={importText} onChange={(e) => setImportText(e.target.value)} />
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="submit" className="btn btn-primary">Nhập học phần</button>
              <button type="button" className="btn btn-outline" onClick={() => setImporting(false)}>Đóng</button>
            </div>
            {importNotice && <p className="form-error">{importNotice}</p>}
          </form>
        </section>
      )}

      {reorganizing && program && (
        <section className="admin-card">
          <h2>Điều chuyển học phần giữa các bộ môn ({program.name})</h2>
          <AcademicForm key={programId} action="Lưu nhóm học phần" onSuccess={() => setReorganizing(false)} command={(fields) => ({
            type: 'group', programId: program.id, subjectId: field(fields, 'subject'), departmentId: field(fields, 'department'),
          })}>
            <label className="field"><span>Học phần</span><select name="subject" required defaultValue="">
              <option value="">Chọn học phần</option>
              {allSubjects.filter((s) => program.departments.some((d) => d.subjectIds.includes(s.id))).map((subject) => (
                <option key={subject.id} value={subject.id}>{subject.code} · {subject.name}</option>
              ))}
            </select></label>
            <label className="field"><span>Bộ môn đích</span><select name="department" required defaultValue="">
              <option value="">Chọn bộ môn</option>
              {program.departments.map((department) => <option key={department.id} value={department.id}>{department.name}</option>)}
            </select></label>
          </AcademicForm>
        </section>
      )}

      {subjectActionError && <p className="form-error" role="alert" style={{ marginBottom: 8 }}>{subjectActionError}</p>}
      {!catalog ? <AcademicUnavailable resource="Danh mục học phần" /> : (
        <div className="academic-table"><table className="admin-table">
          <thead><tr><th>Mã</th><th>Tên học phần</th><th>TC</th><th>Khối kiến thức</th><th>Trạng thái Đồ thị Môn (Live)</th><th>Thao tác</th></tr></thead>
          <tbody>{filteredSubjects.map((subject) => {
            const gStatus = subject.graphStatus ?? 'none';
            return (
              <tr key={subject.id} style={subject.archived ? { opacity: 0.65 } : undefined}>
                <td><code>{subject.code}</code></td>
                <td>
                  <Link to={`${base}/subjects/${subject.id}`}>{subject.name}</Link>
                  {subject.needsBridgeReview && <span className="pill-badge amber" style={{ marginLeft: 6 }}>Có bản mới</span>}
                </td>
                <td>{subject.credits}</td>
                <td>{subject.knowledgeBlock || '—'}</td>
                <td>
                  {gStatus === 'published' ? (
                    <span className="pill-badge green">
                      Đã phát hành (v{subject.publishedCourseGraph?.releaseNo ?? 1} · Kỳ {subject.publishedCourseGraph?.effectiveTermNo ?? 261})
                    </span>
                  ) : gStatus === 'draft' ? (
                    <span className="pill-badge amber">Đang biên soạn (nháp)</span>
                  ) : (
                    <span className="pill-badge">Chưa có đồ thị</span>
                  )}
                </td>
                <td style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  <Link className="btn btn-outline sm" to={`${base}/subjects/${subject.id}`}>Xem đồ thị</Link>
                  <button type="button" className="btn btn-outline sm" onClick={() => { setCreating(false); setEditing(subject); }}>Sửa</button>
                  <button type="button" className="btn btn-outline sm" onClick={() => void mutate({ type: 'subjectArchive', id: subject.id, archived: !subject.archived })}>
                    {subject.archived ? 'Khôi phục' : 'Lưu trữ'}
                  </button>
                  <button
                    type="button"
                    className="btn btn-reject sm"
                    onClick={async () => {
                      setSubjectActionError('');
                      if (!(await dialog.confirm(`Xóa học phần "${subject.code} · ${subject.name}"? Học phần đang gắn trong CTĐT hoặc đã phát hành đồ thị sẽ được chặn xóa cứng.`))) return;
                      try {
                        await mutate({ type: 'subjectDelete', id: subject.id });
                      } catch (reason) {
                        setSubjectActionError(reason instanceof Error ? reason.message : 'Không thể xóa học phần.');
                      }
                    }}
                  >
                    Xóa
                  </button>
                </td>
              </tr>
            );
          })}</tbody>
        </table></div>
      )}
    </main>
  );
}

export function SubjectDetailsPage() {
  const { base, catalog, mutate } = useAcademicWorkspace();
  const { subjectId } = useParams();
  const subject = catalog?.subjects.find((item) => item.id === subjectId);
  const courseId = subject?.publishedCourseId;
  const { data, error, loading } = useAsync(() => courseId ? api.getKnowledgeGraph(courseId) : Promise.resolve(null), [courseId]);
  if (!catalog) return <main className="dashboard-section"><h1>Chi tiết học phần</h1><AcademicUnavailable resource="Bản phát hành đồ thị học phần" /></main>;
  if (!subject) return <AcademicNotFound />;
  const graph = data;

  return (
    <main className="dashboard-section">
      <Link to={`${base}/subjects`}>← Danh mục học phần</Link>
      <h1><code>{subject.code}</code> · {subject.name}</h1>
      <p className="muted">
        {subject.credits} tín chỉ · {subject.courseType === 'elective' ? 'Tự chọn' : 'Bắt buộc'}
        {subject.knowledgeBlock ? ` · ${subject.knowledgeBlock}` : ''}
      </p>
      {subject.publishedCourseGraph && (
        <div className="academic-filters" style={{ margin: '10px 0' }}>
          <span className="pill-badge green">Đã phát hành v{subject.publishedCourseGraph.releaseNo} · Kỳ {subject.publishedCourseGraph.effectiveTermNo}</span>
          <span className="pill-badge">{subject.publishedCourseGraph.conceptCount} khái niệm · {subject.publishedCourseGraph.loCount} LO</span>
          <span className="muted-s">Cập nhật: {subject.publishedCourseGraph.publishedAt}</span>
          {subject.needsBridgeReview && (
            <button type="button" className="btn btn-outline sm" onClick={() => void mutate({ type: 'subjectClearBridgeReview', id: subject.id })}>
              Đánh dấu đã rà cầu nối liên môn
            </button>
          )}
        </div>
      )}
      <h2>Đồ thị tri thức học phần đã phát hành (Chỉ đọc · Tầng 2)</h2>
      {graph ? (
        <div className="academic-graph">
          <KnowledgeGraphCanvas key={subject.id} courseId={courseId ?? subject.id} data={graph} role="viewer" editMode={false} rightOpen defaultShowAll />
        </div>
      ) : error ? (
        <p className="form-error" role="alert">{error.message}</p>
      ) : courseId && loading ? (
        <p role="status">Đang tải đồ thị học phần…</p>
      ) : (
        <p className="muted">Chưa có đồ thị học phần đã phát hành.</p>
      )}
    </main>
  );
}
