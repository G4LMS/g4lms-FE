import { useState, type FormEvent, type ReactNode } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { api } from '../../api/client';
import { useAsync } from '../common/useAsync';
import { KnowledgeGraphCanvas } from '../graph/KnowledgeGraphCanvas';
import { validateGradeScheme, type AcademicAction, type GradeComponent, type Major, type Program } from './model';
import { AcademicNotFound, AcademicUnavailable, useAcademicWorkspace } from './Workspace';

function matches(query: string, ...values: string[]) {
  return values.join(' ').toLocaleLowerCase('vi').includes(query.trim().toLocaleLowerCase('vi'));
}

export const field = (fields: FormData, name: string) => String(fields.get(name) ?? '').trim();

export function AcademicForm({ children, action, verify, command }: {
  children: ReactNode;
  action: string;
  verify?: (fields: FormData) => string | undefined;
  command: (fields: FormData) => AcademicAction;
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
      {success && <p className="admin-success" role="status">Đã cập nhật dữ liệu kiểm thử cục bộ.</p>}
    </form>
  );
}

export function FacultyOverview() {
  const { base } = useAcademicWorkspace();
  const { data, loading, error } = useAsync(api.getMyProfile, []);
  return (
    <main className="dashboard-section">
      <h1>Tổng quan Khoa</h1>
      {loading && <p role="status">Đang tải thông tin đơn vị…</p>}
      {error && <p role="alert" className="form-error">{error.message}</p>}
      {data && <p>{data.fullName} · {data.faculty || 'Chưa có thông tin đơn vị'}</p>}
      <div className="academic-shortcuts">
        <Link to={`${base}/majors`}>Quản lý ngành đào tạo</Link>
        <Link to={`${base}/programs`}>Duyệt khung chương trình</Link>
        <Link to={`${base}/drafts`}>Xem bản nháp và phản hồi</Link>
        <Link to={`${base}/grade-schemes`}>Thiết lập cơ cấu điểm</Link>
      </div>
    </main>
  );
}

function MajorForm({ major }: { major?: Major }) {
  return (
    <section className="admin-card">
      <h2>{major ? `Cập nhật ngành ${major.code}` : 'Thêm ngành'}</h2>
      <AcademicForm action={major ? 'Yêu cầu lưu thay đổi' : 'Yêu cầu tạo ngành'}
        command={(fields) => ({ type: 'major', id: major?.id, code: field(fields, 'code'), name: field(fields, 'name') })}
        verify={(fields) => ['code', 'name'].some((name) => !String(fields.get(name) ?? '').trim())
          ? 'Mã ngành và tên ngành không được để trống.' : undefined}>
        <label className="field"><span>Mã ngành</span><input name="code" required defaultValue={major?.code} maxLength={30} /></label>
        <label className="field"><span>Tên ngành</span><input name="name" required defaultValue={major?.name} maxLength={120} /></label>
        {major && <p className="muted-s">Đơn vị quản lý: {major.faculty}</p>}
      </AcademicForm>
    </section>
  );
}

export function MajorsPage() {
  const { base, catalog } = useAcademicWorkspace();
  const [query, setQuery] = useState('');
  const [faculty, setFaculty] = useState('');
  const [editing, setEditing] = useState<string | null>(null);
  const majors = catalog?.majors ?? [];
  const filtered = majors.filter((major) => (!faculty || major.faculty === faculty) && matches(query, major.code, major.name));
  return (
    <main className="dashboard-section">
      <h1>Ngành đào tạo</h1>
      <div className="academic-filters">
        <label className="field"><span>Tìm ngành</span><input value={query} onChange={(event) => setQuery(event.target.value)} /></label>
        <label className="field"><span>Khoa</span><select value={faculty} onChange={(event) => setFaculty(event.target.value)}>
          <option value="">Tất cả</option>
          {[...new Set(majors.map((item) => item.faculty))].map((name) => <option key={name}>{name}</option>)}
        </select></label>
        <button type="button" className="btn btn-primary" onClick={() => setEditing('new')}>Thêm ngành</button>
      </div>
      {!catalog ? <AcademicUnavailable resource="Danh mục ngành" /> : filtered.length ? (
        <div className="academic-table"><table className="admin-table">
          <thead><tr><th>Mã ngành</th><th>Tên ngành</th><th>Khoa</th><th>Chương trình</th><th>Thao tác</th></tr></thead>
          <tbody>{filtered.map((major) => <tr key={major.id}><td>{major.code}</td><td>{major.name}</td><td>{major.faculty}</td>
            <td><Link to={`${base}/programs?major=${encodeURIComponent(major.id)}`}>Xem chương trình</Link></td>
            <td><button type="button" className="btn btn-outline sm" onClick={() => setEditing(major.id)}>Sửa {major.code}</button></td>
          </tr>)}</tbody>
        </table></div>
      ) : <p className="muted">Không tìm thấy ngành phù hợp.</p>}
      {editing && <div className="academic-panel">
        <button type="button" className="btn btn-outline sm" onClick={() => setEditing(null)}>Đóng biểu mẫu ngành</button>
        <MajorForm key={editing} major={majors.find((major) => major.id === editing)} />
      </div>}
    </main>
  );
}

function ProgramForm({ program }: { program?: Program }) {
  const { catalog } = useAcademicWorkspace();
  return (
    <section className="admin-card">
      <h2>{program ? 'Cập nhật khung chương trình' : 'Thêm chương trình'}</h2>
      <AcademicForm action="Yêu cầu lưu chương trình" command={(fields) => ({
        type: 'program', id: program?.id, majorId: program?.majorId ?? field(fields, 'major'),
        name: field(fields, 'name'), cohort: field(fields, 'cohort'), version: field(fields, 'version'),
      })}>
        {program ? <p>Ngành: {catalog?.majors.find((item) => item.id === program.majorId)?.name}</p> : (
          <label className="field"><span>Ngành</span><select name="major" required defaultValue="">
            <option value="">Chọn ngành</option>
            {catalog?.majors.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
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
  const [creating, setCreating] = useState(false);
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
        <button type="button" className="btn btn-outline" aria-expanded={creating} onClick={() => setCreating(!creating)}>Thêm chương trình</button>
      </div>
      {creating && <ProgramForm />}
      {!catalog ? <AcademicUnavailable resource="Khung chương trình" /> : programs.length ? (
        <div className="academic-table"><table className="admin-table"><thead><tr>
          <th>Chương trình</th><th>Ngành</th><th>Khóa</th><th>Phiên bản</th><th>Bộ môn</th>
        </tr></thead><tbody>{programs.map((program) => (
          <tr key={program.id}><td><Link to={`${base}/programs/${program.id}`}>{program.name}</Link></td>
            <td>{catalog.majors.find((item) => item.id === program.majorId)?.name}</td>
            <td>{program.cohort}</td><td>{program.version}</td><td>{program.departments.length}</td></tr>
        ))}</tbody></table></div>
      ) : <p className="muted">Chưa có chương trình phù hợp.</p>}
    </main>
  );
}

export function ProgramDetailsPage() {
  const { base, catalog } = useAcademicWorkspace();
  const { programId } = useParams();
  const [editing, setEditing] = useState(false);
  if (!catalog) return <main className="dashboard-section"><h1>Chi tiết chương trình</h1><AcademicUnavailable resource="Phiên bản chương trình" /></main>;
  const program = catalog.programs.find((item) => item.id === programId);
  if (!program) return <AcademicNotFound />;
  return (
    <main className="dashboard-section">
      <Link to={`${base}/programs`}>Chương trình đào tạo</Link>
      <h1>{program.name}</h1>
      <p>Khóa {program.cohort} · {program.version}</p>
      <div className="academic-filters">
        <button type="button" className="btn btn-outline" aria-expanded={editing} onClick={() => setEditing(!editing)}>Sửa chương trình</button>
        <Link to={`${base}/master-graph?program=${program.id}`} className="btn btn-outline">Xem Master Graph</Link>
        <Link to={`${base}/subjects?program=${program.id}`} className="btn btn-outline">Tổ chức học phần</Link>
      </div>
      {editing && <ProgramForm key={program.id} program={program} />}
      {program.departments.map((department) => <section className="admin-card" key={department.id}>
        <h2>{department.name}</h2>
        <ul>{catalog.subjects.filter((subject) => department.subjectIds.includes(subject.id)).map((subject) => (
          <li key={subject.id}><Link to={`${base}/subjects/${subject.id}`}>{subject.code} · {subject.name}</Link> · {subject.credits} tín chỉ</li>
        ))}</ul>
      </section>)}
    </main>
  );
}

export function SubjectsPage() {
  const { base, catalog } = useAcademicWorkspace();
  const [params, setParams] = useSearchParams();
  const [query, setQuery] = useState('');
  const [reorganizing, setReorganizing] = useState(false);
  const programId = params.get('program') ?? catalog?.programs[0]?.id ?? '';
  const program = catalog?.programs.find((item) => item.id === programId);
  const subjects = catalog?.subjects.filter((subject) =>
    program?.departments.some((department) => department.subjectIds.includes(subject.id))) ?? [];
  return (
    <main className="dashboard-section">
      <h1>Bộ môn và học phần</h1>
      <div className="academic-filters">
        <label className="field"><span>Chương trình đang áp dụng</span><select value={programId} onChange={(event) => setParams({ program: event.target.value })}>
          {!program && <option value="">Chọn chương trình</option>}
          {catalog?.programs.map((item) => <option key={item.id} value={item.id}>{item.name} · {item.version}</option>)}
        </select></label>
        <label className="field"><span>Tìm học phần</span><input value={query} onChange={(event) => setQuery(event.target.value)} /></label>
        <button type="button" className="btn btn-outline" onClick={() => setReorganizing(!reorganizing)}>Chuyển nhóm học phần</button>
      </div>
      {reorganizing && <AcademicForm key={programId} action="Yêu cầu lưu nhóm học phần" command={(fields) => ({
        type: 'group', programId, subjectId: field(fields, 'subject'), departmentId: field(fields, 'department'),
      })}>
        <label className="field"><span>Học phần</span><select name="subject" required defaultValue="">
          <option value="">Chọn học phần</option>
          {subjects.map((subject) => <option key={subject.id} value={subject.id}>{subject.code} · {subject.name}</option>)}
        </select></label>
        <label className="field"><span>Bộ môn đích trong phiên bản</span><select name="department" required defaultValue="">
          <option value="">Chọn bộ môn</option>
          {program?.departments.map((department) => <option key={department.id} value={department.id}>{department.name}</option>)}
        </select></label>
      </AcademicForm>}
      {!catalog ? <AcademicUnavailable resource="Danh mục bộ môn và học phần" /> : !program ? <p className="muted">Không tìm thấy chương trình.</p>
        : program.departments.map((department) => {
          const members = subjects.filter((subject) => department.subjectIds.includes(subject.id) && matches(query, subject.code, subject.name));
          return <section key={department.id} className="admin-card"><h2>{department.name}</h2>
            {members.length ? <ul>{members.map((subject) => (
              <li key={subject.id}><Link to={`${base}/subjects/${subject.id}`}>{subject.code} · {subject.name}</Link></li>
            ))}</ul> : <p className="muted">Không có học phần phù hợp trong nhóm.</p>}
          </section>;
        })}
    </main>
  );
}

export function SubjectDetailsPage() {
  const { base, catalog } = useAcademicWorkspace();
  const { subjectId } = useParams();
  const subject = catalog?.subjects.find((item) => item.id === subjectId);
  const courseId = subject?.publishedCourseId;
  const { data, error, loading } = useAsync(() => courseId ? api.getKnowledgeGraph(courseId) : Promise.resolve(null), [courseId]);
  if (!catalog) return <main className="dashboard-section"><h1>Chi tiết học phần</h1><AcademicUnavailable resource="Bản phát hành đồ thị học phần" /></main>;
  if (!subject) return <AcademicNotFound />;
  const graph = subject.publishedGraph ?? data;
  return (
    <main className="dashboard-section">
      <Link to={`${base}/subjects`}>Bộ môn và học phần</Link>
      <h1>{subject.code} · {subject.name}</h1>
      <p>{subject.credits} tín chỉ</p>
      <h2>Đồ thị tri thức học phần đã phát hành</h2>
      {graph ? <div className="academic-graph">
        <KnowledgeGraphCanvas key={subject.id} courseId={courseId ?? subject.id} data={graph} role="viewer" editMode={false} rightOpen defaultShowAll />
      </div> : error ? <p className="form-error" role="alert">{error.message}</p>
        : courseId && loading ? <p role="status">Đang tải đồ thị học phần…</p>
          : <p className="muted">Chưa có đồ thị học phần đã phát hành.</p>}
    </main>
  );
}

function GradeEditor({ original, programId, subjectId }: { original: GradeComponent[]; programId: string; subjectId: string }) {
  const [rows, setRows] = useState(original.length ? original : [{ name: '', weight: 0 }]);
  const total = rows.reduce((sum, row) => sum + row.weight, 0);
  function update(index: number, fields: Partial<GradeComponent>) {
    setRows((items) => items.map((item, current) => current === index ? { ...item, ...fields } : item));
  }
  return (
    <AcademicForm action="Yêu cầu lưu cơ cấu điểm" verify={() => validateGradeScheme(rows)}
      command={() => ({ type: 'grade', programId, subjectId, components: rows })}>
      {rows.map((row, index) => <div className="academic-filters" key={index}>
        <label className="field"><span>Tên thành phần {index + 1}</span><input required value={row.name} onChange={(event) => update(index, { name: event.target.value })} /></label>
        <label className="field"><span>Tỷ trọng (%) {index + 1}</span><input required type="number" min={0.01} max={100} step="0.01"
          value={row.weight || ''} onChange={(event) => update(index, { weight: Number(event.target.value) })} /></label>
        <button className="btn btn-outline sm" type="button" onClick={() => setRows(rows.filter((_, current) => index !== current))}>Bỏ thành phần {index + 1}</button>
      </div>)}
      <p role="status">Tổng tỷ trọng: {Number(total.toFixed(2))}%</p>
      <button className="btn btn-outline" type="button" onClick={() => setRows([...rows, { name: '', weight: 0 }])}>Thêm thành phần</button>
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
      <h1>Cơ cấu điểm học phần</h1>
      <div className="academic-filters">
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
      {scheme ? <p>Phiên bản cơ cấu: {scheme.version}</p> : <p className="muted">Chưa có cơ cấu được trả về cho phạm vi đang chọn.</p>}
      {program && subject && <GradeEditor key={`${program.id}:${subject.id}`} original={scheme?.components ?? []} programId={program.id} subjectId={subject.id} />}
    </main>
  );
}
