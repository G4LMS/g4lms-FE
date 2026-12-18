import { useState, type FormEvent, type ReactNode } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { api, USE_MOCK_API } from '../../api/client';
import { useDialog } from '../common/DialogProvider';
import { useAsync } from '../common/useAsync';
import { KnowledgeGraphCanvas } from '../graph/KnowledgeGraphCanvas';
import {
  statusLabels,
  validateGradeScheme,
  type AcademicAction,
  type GradeComponent,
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
  const navigate = useNavigate();
  const { data, loading, error } = useAsync(api.getMyProfile, []);
  const versions = catalog?.versions ?? [];
  const returned = versions.filter((item) => item.status === 'returned');
  const reviewSubjects = (catalog?.subjects ?? []).filter((s) => s.needsBridgeReview);
  const pendingBridges = (catalog?.bridges ?? []).filter((b) => b.status === 'pending');
  const activeDraft = versions.find((v) => v.status === 'draft') ?? versions[0];
  const deptCount = (catalog?.programs ?? []).reduce((total, item) => total + item.departments.length, 0);
  const publishedSubjects = (catalog?.subjects ?? []).filter((s) => s.graphStatus === 'published').length;
  const counts = {
    draft: versions.filter((item) => item.status === 'draft').length,
    submitted: versions.filter((item) => item.status === 'submitted').length,
    returned: returned.length,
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
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <Link className="btn btn-outline" to={`${base}/programs?create=1`}>
            Tạo khung / Thêm môn thủ công
          </Link>
          <button
            type="button"
            className="btn btn-primary"
            disabled={!activeDraft}
            onClick={() => activeDraft && navigate(`${base}/wizard/${activeDraft.id}?mode=pdf`)}
          >
            Khởi tạo từ PDF CTĐT (AI hỗ trợ)
          </button>
        </div>
      </div>

      {catalog && (
        <section className="attendance-summary" style={{ margin: '14px 0' }}>
          <div><span>Ngành đào tạo</span><strong>{catalog.majors.filter((m) => !m.archived).length}</strong></div>
          <div><span>Bộ môn</span><strong>{deptCount}</strong></div>
          <div><span>Học phần (Đã có đồ thị)</span><strong>{catalog.subjects.length} ({publishedSubjects})</strong></div>
          <div><span>Phiên bản CTĐT</span><strong>{catalog.programs.length}</strong></div>
        </section>
      )}
      {catalog && (
        <div className="academic-filters" style={{ marginBottom: 14 }}>
          <span className="pill-badge">{statusLabels.draft}: {counts.draft}</span>
          <span className="pill-badge amber">{statusLabels.submitted}: {counts.submitted}</span>
          <span className="pill-badge red">{statusLabels.returned}: {counts.returned}</span>
          <span className="pill-badge green">{statusLabels.published}: {counts.published}</span>
        </div>
      )}

      {(returned.length > 0 || reviewSubjects.length > 0 || pendingBridges.length > 0) && (
        <section className="admin-card" style={{ borderColor: 'var(--orange-border)', background: 'var(--orange-soft)', marginBottom: 16 }}>
          <h2 style={{ color: 'var(--orange)', marginBottom: 8 }}>
            Cần xử lý ngay ({returned.length + reviewSubjects.length + pendingBridges.length})
          </h2>
          <div style={{ display: 'grid', gap: 10 }}>
            {returned.map((item) => (
              <div key={item.id} className="proposal-card" style={{ background: '#fff' }}>
                <div className="proposal-head">
                  <div>
                    <strong>Bản nháp bị trả lại: {item.program.name} · <code>{item.revision}</code></strong>
                    {item.feedback && <p className="form-error" style={{ marginTop: 4 }}>Lý do: {item.feedback}</p>}
                  </div>
                  <Link className="btn btn-primary sm" to={`${base}/wizard/${item.id}`}>Mở Wizard chỉnh sửa</Link>
                </div>
              </div>
            ))}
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
                    <p className="muted-s">Kiểm tra tại bước K3 của Wizard Đồ thị Chương trình.</p>
                  </div>
                  <Link className="btn btn-outline sm" to={`${base}/wizard/${activeDraft.id}?step=3`}>Mở K3 rà cầu nối</Link>
                </div>
              </div>
            )}
          </div>
        </section>
      )}

      <div className="academic-shortcuts">
        <Link to={`${base}/majors`}>Quản lý ngành đào tạo</Link>
        <Link to={`${base}/programs`}>Khung chương trình &amp; Nhân bản</Link>
        <Link to={`${base}/subjects`}>Danh mục học phần (Catalog)</Link>
        <Link to={`${base}/grade-schemes`}>Cơ cấu điểm học phần (FR11.1)</Link>
        <Link to={`${base}/master-graph`}>Master Graph cấp Khoa</Link>
        <Link to={`${base}/drafts`}>Bản nháp và phản hồi</Link>
      </div>
    </main>
  );
}

export function MajorsPage() {
  const { base, catalog, mutate } = useAcademicWorkspace();
  const [query, setQuery] = useState('');
  const [creating, setCreating] = useState(false);
  const [editingMajor, setEditingMajor] = useState<Major | null>(null);
  const majors = catalog?.majors ?? [];
  const filtered = majors.filter((major) => matches(query, major.code, major.name));
  return (
    <main className="dashboard-section">
      <h1>Ngành đào tạo</h1>
      <div className="academic-filters">
        <label className="field"><span>Tìm ngành</span><input value={query} onChange={(event) => setQuery(event.target.value)} /></label>
        <button type="button" className="btn btn-outline" aria-expanded={creating} onClick={() => { setEditingMajor(null); setCreating(!creating); }}>
          {creating ? 'Đóng biểu mẫu' : 'Thêm ngành đào tạo'}
        </button>
      </div>
      {(creating || editingMajor) && (
        <section className="admin-card">
          <h2>{editingMajor ? `Cập nhật ngành · ${editingMajor.code}` : 'Thêm ngành đào tạo mới'}</h2>
          <AcademicForm key={editingMajor?.id ?? 'new-major'} action="Lưu ngành đào tạo"
            onSuccess={() => { setCreating(false); setEditingMajor(null); }}
            command={(fields) => ({
              type: 'major', id: editingMajor?.id, code: field(fields, 'code'), name: field(fields, 'name'),
            })}>
            <label className="field"><span>Mã ngành</span><input name="code" required defaultValue={editingMajor?.code} placeholder="VD: KHMT" /></label>
            <label className="field"><span>Tên ngành</span><input name="name" required defaultValue={editingMajor?.name} placeholder="VD: Khoa học Máy tính" /></label>
          </AcademicForm>
        </section>
      )}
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
  const { base, catalog } = useAcademicWorkspace();
  const [params, setParams] = useSearchParams();
  const major = params.get('major') ?? '';
  const [cohort, setCohort] = useState('');
  const [creating, setCreating] = useState(params.get('create') === '1');
  const [cloning, setCloning] = useState<Program | null>(null);
  const all = catalog?.programs ?? [];
  const programs = all.filter((program) => (!major || program.majorId === major) && (!cohort || program.cohort === cohort));
  return (
    <main className="dashboard-section">
      <h1>Chương trình đào tạo</h1>
      <div className="academic-filters">
        <label className="field"><span>Ngành</span><select value={major} onChange={(event) => setParams(event.target.value ? { major: event.target.value } : {})}>
          <option value="">Tất cả ngành</option>
          {catalog?.majors.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select></label>
        <label className="field"><span>Khóa tuyển sinh</span><select value={cohort} onChange={(event) => setCohort(event.target.value)}>
          <option value="">Tất cả khóa</option>
          {[...new Set(all.map((program) => program.cohort))].map((item) => <option key={item}>{item}</option>)}
        </select></label>
        <button type="button" className="btn btn-primary" aria-expanded={creating} onClick={() => { setCloning(null); setCreating(!creating); }}>
          {creating ? 'Đóng biểu mẫu' : '+ Thêm chương trình'}
        </button>
      </div>
      {creating && <ProgramForm onDone={() => setCreating(false)} />}
      {cloning && (
        <section className="admin-card">
          <h2>Nhân bản (Clone) từ {cloning.name} ({cloning.version})</h2>
          <AcademicForm key={cloning.id} action="Tạo bản nhân bản" onSuccess={() => setCloning(null)} command={(fields) => ({
            type: 'programClone',
            sourceProgramId: cloning.id,
            cohort: field(fields, 'cohort'),
            version: field(fields, 'version'),
            name: field(fields, 'name'),
          })}>
            <label className="field"><span>Tên chương trình mới</span><input name="name" defaultValue={cloning.name} /></label>
            <label className="field"><span>Khóa tuyển sinh mới</span><input name="cohort" required placeholder="VD: 2027" /></label>
            <label className="field"><span>Phiên bản mới</span><input name="version" required placeholder="VD: CTĐT 2027.1" /></label>
          </AcademicForm>
        </section>
      )}
      {!catalog ? <AcademicUnavailable resource="Khung chương trình" /> : programs.length ? (
        <div className="academic-table"><table className="admin-table"><thead><tr>
          <th>Chương trình</th><th>Ngành</th><th>Khóa</th><th>Phiên bản</th><th>Bộ môn</th><th>Thao tác</th>
        </tr></thead><tbody>{programs.map((program) => (
          <tr key={program.id}><td><Link to={`${base}/programs/${program.id}`}>{program.name}</Link></td>
            <td>{catalog.majors.find((item) => item.id === program.majorId)?.name}</td>
            <td>{program.cohort}</td><td><code>{program.version}</code></td><td>{program.departments.length}</td>
            <td style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <Link className="btn btn-outline sm" to={`${base}/programs/${program.id}`}>Quản lý môn &amp; bộ môn</Link>
              <button type="button" className="btn btn-outline sm" onClick={() => { setCreating(false); setCloning(program); }}>Nhân bản</button>
            </td>
          </tr>
        ))}</tbody></table></div>
      ) : <p className="muted">Chưa có chương trình phù hợp.</p>}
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
      <Link to={`${base}/programs`}>← Chương trình đào tạo</Link>
      <h1>{program.name}</h1>
      <p className="muted">Khóa {program.cohort} · <code>{program.version}</code></p>
      <div className="academic-filters" style={{ marginTop: 10 }}>
        <button type="button" className="btn btn-outline" aria-expanded={editing} onClick={() => setEditing(!editing)}>Sửa thông tin khung</button>
        <button type="button" className="btn btn-outline" onClick={() => setCreatingDept(!creatingDept)}>+ Thêm bộ môn</button>
        <button type="button" className="btn btn-outline" onClick={() => { setCreatingSubject(false); setAddingExisting(!addingExisting); }}>+ Thêm môn từ Catalog</button>
        <button type="button" className="btn btn-primary" onClick={() => { setAddingExisting(false); setCreatingSubject(!creatingSubject); }}>+ Tạo môn mới &amp; thêm vào khung</button>
        <Link to={`${base}/master-graph?program=${program.id}`} className="btn btn-outline">Xem Master Graph</Link>
      </div>

      {editing && <ProgramForm key={program.id} program={program} onDone={() => setEditing(false)} />}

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
  const [params, setParams] = useSearchParams();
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
      <h1>Danh mục Học phần (Course Catalog động)</h1>
      <div className="academic-filters">
        <label className="field"><span>Chương trình lọc</span><select value={programId} onChange={(event) => setParams({ program: event.target.value })}>
          <option value="">Tất cả học phần Catalog</option>
          {catalog?.programs.map((item) => <option key={item.id} value={item.id}>{item.name} · {item.version}</option>)}
        </select></label>
        <label className="field"><span>Tìm học phần</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Mã môn, tên môn..." /></label>
        <label className="field"><span>Trạng thái đồ thị</span><select value={graphFilter} onChange={(e) => setGraphFilter(e.target.value as typeof graphFilter)}>
          <option value="all">Tất cả</option>
          <option value="published">Đã phát hành</option>
          <option value="draft">Đang nháp</option>
          <option value="none">Chưa có đồ thị</option>
        </select></label>
        <button type="button" className="btn btn-primary" onClick={() => { setEditing(null); setCreating(!creating); }}>+ Tạo môn học mới</button>
        <button type="button" className="btn btn-outline" onClick={() => setImporting(!importing)}>Import CSV/JSON</button>
        <button type="button" className="btn btn-outline" onClick={exportCsv}>Export CSV</button>
        {program && <button type="button" className="btn btn-outline" onClick={() => setReorganizing(!reorganizing)}>Chuyển bộ môn</button>}
      </div>

      {(creating || editing) && (
        <section className="admin-card">
          <h2>{editing ? `Cập nhật học phần · ${editing.code}` : 'Tạo học phần mới trong Catalog'}</h2>
          <AcademicForm key={editing?.id ?? 'new-subject'} action="Lưu học phần" onSuccess={() => { setCreating(false); setEditing(null); }} command={(fields) => ({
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
            <label className="field"><span>Mã học phần *</span><input name="code" required defaultValue={editing?.code} placeholder="VD: CO4999" /></label>
            <label className="field"><span>Tên học phần *</span><input name="name" required defaultValue={editing?.name} placeholder="VD: Hệ thống thông minh" /></label>
            <label className="field"><span>Số tín chỉ</span><input name="credits" type="number" min={1} max={15} required defaultValue={editing?.credits ?? 3} /></label>
            <label className="field"><span>Loại môn</span><select name="courseType" defaultValue={editing?.courseType ?? 'required'}>
              <option value="required">Bắt buộc</option>
              <option value="elective">Tự chọn</option>
            </select></label>
            <label className="field"><span>Khối kiến thức</span><input name="knowledgeBlock" defaultValue={editing?.knowledgeBlock} placeholder="VD: Chuyên ngành" /></label>
            <label className="field"><span>Mô tả ngắn</span><textarea name="description" rows={2} defaultValue={editing?.description} /></label>
            {!editing && program && (
              <label className="field"><span>Gắn luôn vào {program.name}?</span><select name="attachProgram" defaultValue="yes">
                <option value="yes">Có, gắn vào bộ môn đầu tiên của khung</option>
                <option value="no">Chỉ lưu vào Catalog gốc</option>
              </select></label>
            )}
          </AcademicForm>
        </section>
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

      {!catalog ? <AcademicUnavailable resource="Danh mục học phần" /> : (
        <div className="academic-table"><table className="admin-table">
          <thead><tr><th>Mã</th><th>Tên học phần</th><th>TC</th><th>Khối kiến thức</th><th>Trạng thái Đồ thị Môn (Live)</th><th>Cơ cấu điểm</th><th>Thao tác</th></tr></thead>
          <tbody>{filteredSubjects.map((subject) => {
            const hasScheme = catalog.schemes.some((sc) => sc.subjectId === subject.id);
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
                <td><span className={`pill-badge ${hasScheme ? 'green' : ''}`}>{hasScheme ? 'Đã cấu hình' : 'Chưa áp dụng'}</span></td>
                <td style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  <Link className="btn btn-outline sm" to={`${base}/subjects/${subject.id}`}>Xem đồ thị</Link>
                  <button type="button" className="btn btn-outline sm" onClick={() => { setCreating(false); setEditing(subject); }}>Sửa</button>
                  <button type="button" className="btn btn-outline sm" onClick={() => void mutate({ type: 'subjectArchive', id: subject.id, archived: !subject.archived })}>
                    {subject.archived ? 'Khôi phục' : 'Lưu trữ'}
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
  const graph = USE_MOCK_API ? (subject.publishedGraph ?? data) : data;
  const schemes = catalog.schemes.filter((s) => s.subjectId === subject.id);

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
      {schemes.length > 0 && (
        <p className="muted-s" style={{ marginBottom: 10 }}>
          Cơ cấu điểm áp dụng: {schemes[0].components.map((c) => `${c.name} (${c.weight}%)`).join(' · ')}
        </p>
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

function GradeEditor({ original, programId, subjectId }: { original: GradeComponent[]; programId: string; subjectId: string }) {
  const [rows, setRows] = useState(original.length ? original : [
    { name: 'Quá trình', weight: 20 },
    { name: 'Bài tập lớn', weight: 30 },
    { name: 'Cuối kỳ', weight: 50 },
  ]);
  const total = rows.reduce((sum, row) => sum + row.weight, 0);
  function update(index: number, fields: Partial<GradeComponent>) {
    setRows((items) => items.map((item, current) => current === index ? { ...item, ...fields } : item));
  }
  return (
    <AcademicForm action="Lưu cơ cấu điểm (FR11.1)" verify={() => validateGradeScheme(rows)}
      command={() => ({ type: 'grade', programId, subjectId, components: rows })}>
      {rows.map((row, index) => <div className="academic-filters" key={index}>
        <label className="field"><span>Tên thành phần {index + 1}</span><input required value={row.name} onChange={(event) => update(index, { name: event.target.value })} /></label>
        <label className="field"><span>Tỷ trọng (%) {index + 1}</span><input required type="number" min={0.01} max={100} step="0.01"
          value={row.weight || ''} onChange={(event) => update(index, { weight: Number(event.target.value) })} /></label>
        <button className="btn btn-outline sm" type="button" onClick={() => setRows(rows.filter((_, current) => index !== current))}>Bỏ</button>
      </div>)}
      <p role="status">Tổng tỷ trọng: <strong>{Number(total.toFixed(2))}%</strong></p>
      <button className="btn btn-outline" type="button" onClick={() => setRows([...rows, { name: '', weight: 0 }])}>+ Thêm thành phần</button>
    </AcademicForm>
  );
}

export function GradeSchemesPage() {
  const { catalog } = useAcademicWorkspace();
  const [programId, setProgramId] = useState('');
  const [subjectId, setSubjectId] = useState('');
  const program = catalog?.programs.find((item) => item.id === programId) ?? catalog?.programs[0];
  const subjects = catalog?.subjects.filter((subject) =>
    program?.departments.some((department) => department.subjectIds.includes(subject.id))) ?? [];
  const subject = subjects.find((item) => item.id === subjectId) ?? subjects[0];
  const scheme = catalog?.schemes.find((item) => item.subjectId === subject?.id && item.programId === program?.id);
  return (
    <main className="dashboard-section">
      <h1>Cơ cấu điểm học phần (FR11.1)</h1>
      <p className="muted">Cơ cấu điểm khai báo tại đây sẽ tự động đồng bộ sang form tạo bài tập của Giảng viên (FR11.2).</p>
      <div className="academic-filters" style={{ marginTop: 10 }}>
        <label className="field"><span>Phạm vi chương trình</span><select value={program?.id ?? ''} onChange={(event) => { setProgramId(event.target.value); setSubjectId(''); }}>
          {!program && <option value="">Chưa có dữ liệu chương trình</option>}
          {catalog?.programs.map((item) => <option key={item.id} value={item.id}>{item.name} · {item.version}</option>)}
        </select></label>
        <label className="field"><span>Học phần</span><select value={subject?.id ?? ''} onChange={(event) => setSubjectId(event.target.value)}>
          {!subject && <option value="">Chưa có học phần</option>}
          {subjects.map((item) => <option key={item.id} value={item.id}>{item.code} · {item.name}</option>)}
        </select></label>
      </div>
      {!catalog && <AcademicUnavailable resource="Cơ cấu điểm áp dụng theo phiên bản" />}
      {scheme ? <p className="admin-success">Đã cấu hình · Phiên bản {scheme.version}</p> : <p className="muted">Chưa áp dụng cơ cấu điểm cho học phần đang chọn (có thể cấu hình ngay bên dưới).</p>}
      {program && subject && <GradeEditor key={`${program.id}:${subject.id}`} original={scheme?.components ?? []} programId={program.id} subjectId={subject.id} />}
    </main>
  );
}
