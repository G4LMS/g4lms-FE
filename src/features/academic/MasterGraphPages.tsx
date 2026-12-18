import { useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { KnowledgeGraphCanvas } from '../graph/KnowledgeGraphCanvas';
import { AcademicForm, field } from './CatalogPages';
import { relationLabels, statusLabels, toProgramGraph, validateRelations, type AcademicCatalog, type ProgramVersion, type Relation, type RelationKind } from './model';
import { AcademicNotFound, AcademicUnavailable, useAcademicWorkspace } from './Workspace';

function VersionTable({ versions }: { versions: ProgramVersion[] }) {
  const { base } = useAcademicWorkspace();
  if (!versions.length) return <p className="muted">Không có phiên bản phù hợp.</p>;
  return (
    <div className="academic-table"><table className="admin-table">
      <thead><tr><th>Chương trình</th><th>Bản đồ</th><th>Trạng thái</th><th>Cập nhật</th><th>Chi tiết</th></tr></thead>
      <tbody>{versions.map((version) => <tr key={version.id}>
        <td>{version.program.name} · {version.program.cohort}</td>
        <td>{version.revision}</td>
        <td><span className="pill-badge">{statusLabels[version.status]}</span></td>
        <td>{version.date}</td>
        <td><Link to={`${base}/master-graph/versions/${version.id}`}>Xem {version.revision}</Link></td>
      </tr>)}</tbody>
    </table></div>
  );
}

function MasterGraphFilters() {
  const { catalog, role } = useAcademicWorkspace();
  const [params, setParams] = useSearchParams();
  const faculty = params.get('faculty') ?? '';
  const major = params.get('major') ?? '';
  const programId = params.get('program') ?? '';
  const revision = params.get('revision') ?? '';
  const majors = (catalog?.majors ?? []).filter((item) => !faculty || item.faculty === faculty);
  const programs = (catalog?.programs ?? []).filter((item) => majors.some((candidate) => candidate.id === item.majorId) &&
    (!major || item.majorId === major));
  const versions = (catalog?.versions ?? []).filter((item) => programs.some((candidate) => candidate.id === item.program.id) &&
    (!programId || item.program.id === programId) && (role === 'faculty' || item.status !== 'draft'));
  function change(field: string, value: string, remove: string[]) {
    const next = new URLSearchParams(params);
    remove.forEach((key) => next.delete(key));
    if (value) next.set(field, value);
    else next.delete(field);
    setParams(next);
  }
  return <>
    <div className="academic-filters">
      <label className="field"><span>Khoa</span><select aria-label="Khoa" value={faculty} onChange={(event) => change('faculty', event.target.value, ['major', 'program', 'revision'])}>
        <option value="">Tất cả</option>
        {[...new Set(catalog?.majors.map((item) => item.faculty))].map((item) => <option key={item}>{item}</option>)}
      </select></label>
      <label className="field"><span>Ngành</span><select aria-label="Ngành" value={major} onChange={(event) => change('major', event.target.value, ['program', 'revision'])}>
        <option value="">Tất cả</option>
        {majors.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
      </select></label>
      <label className="field"><span>Chương trình</span><select aria-label="Chương trình" value={programId} onChange={(event) => change('program', event.target.value, ['revision'])}>
        <option value="">Tất cả</option>
        {programs.map((item) => <option key={item.id} value={item.id}>{item.name} · {item.version}</option>)}
      </select></label>
      <label className="field"><span>Phiên bản đồ thị</span><select aria-label="Phiên bản đồ thị" value={revision} onChange={(event) => change('revision', event.target.value, [])}>
        <option value="">Tất cả</option>
        {versions.map((item) => <option key={item.id} value={item.id}>{item.revision}</option>)}
      </select></label>
    </div>
    {!catalog ? <AcademicUnavailable resource="Danh sách chương trình thuộc phạm vi" /> : (
      <>
        <h2>Chương trình thuộc phạm vi</h2>
        {programs.filter((program) => !programId || program.id === programId).length ? (
          <ul>{programs.filter((program) => !programId || program.id === programId).map((program) => <li key={program.id}>
            {program.name} · Khóa {program.cohort} · {program.version}
          </li>)}</ul>
        ) : <p className="muted">Không có chương trình phù hợp.</p>}
        <h2>Phiên bản đồ thị</h2>
        <VersionTable versions={versions.filter((item) => !revision || item.id === revision)} />
      </>
    )}
  </>;
}

export function MasterGraphPage() {
  const { base, role, catalog } = useAcademicWorkspace();
  return (
    <main className="dashboard-section">
      <h1>Master Graph cấp chương trình</h1>
      <p>{role === 'admin' ? 'Xem cấu trúc, phiên bản và lịch sử phát hành của đồ thị chương trình.' : 'Duyệt từ ngành đến chương trình, bộ môn và học phần.'}</p>
      <Link className="btn btn-outline" to={role === 'admin' ? `${base}/master-graph/drafts` : `${base}/drafts`}>
        {role === 'admin' ? 'Bản nháp chờ xét duyệt' : 'Bản nháp và phản hồi'}
      </Link>
      <MasterGraphFilters />
      {role === 'admin' && <>
        <h2>Lịch sử đã phát hành</h2>
        {catalog ? <VersionTable versions={catalog.versions.filter((item) => item.status === 'published')} />
          : <AcademicUnavailable resource="Lịch sử phát hành chương trình" />}
      </>}
    </main>
  );
}

export function ProgramDraftsPage() {
  const { role, catalog } = useAcademicWorkspace();
  const [creating, setCreating] = useState(false);
  const admin = role === 'admin';
  return (
    <main className="dashboard-section">
      <h1>{admin ? 'Bản nháp chờ xét duyệt' : 'Bản nháp và phiên bản'}</h1>
      {!admin && <button className="btn btn-outline" type="button" aria-expanded={creating} onClick={() => setCreating(!creating)}>Lập bản nháp</button>}
      {creating && !admin && <AcademicForm action="Yêu cầu tạo bản nháp" command={(fields) => ({
        type: 'draft', programId: field(fields, 'program'), note: field(fields, 'note'),
      })}>
        <label className="field"><span>Khung chương trình</span><select name="program" defaultValue="" required>
          <option value="">Chọn chương trình</option>
          {catalog?.programs.map((item) => <option key={item.id} value={item.id}>{item.name} · {item.version}</option>)}
        </select></label>
        <label className="field"><span>Ghi chú bản nháp</span><textarea name="note" rows={2} maxLength={1000} /></label>
      </AcademicForm>}
      {catalog ? <VersionTable versions={catalog.versions.filter((item) => !admin || item.status === 'submitted')} />
        : <AcademicUnavailable resource={admin ? 'Hàng đợi bản nháp do Khoa gửi' : 'Danh sách bản nháp và phản hồi'} />}
    </main>
  );
}

function RelationsEditor({ version, subjects }: {
  version: ProgramVersion;
  subjects: AcademicCatalog['subjects'];
}) {
  const { mutate } = useAcademicWorkspace();
  const { relations } = version;
  const [selected, setSelected] = useState<Relation>();
  const [editing, setEditing] = useState(false);
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const errors = validateRelations(subjects.map((subject) => subject.id), relations);

  function apply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const kind = String(fields.get('kind'));
    if (!Object.prototype.hasOwnProperty.call(relationLabels, kind)) return;
    const next: Relation = {
      id: selected?.id ?? crypto.randomUUID(), from: String(fields.get('from')), to: String(fields.get('to')), kind: kind as RelationKind,
    };
    const updated = selected ? relations.map((item) => item.id === selected.id ? next : item) : [...relations, next];
    const issues = validateRelations(subjects.map((subject) => subject.id), updated);
    if (issues.length) {
      setNotice(issues.join(' '));
      return;
    }
    void save(updated);
  }

  async function save(next: Relation[]) {
    if (busy) return;
    setBusy(true);
    try {
      await mutate({ type: 'relations', versionId: version.id, revision: version.revision, relations: next });
      setEditing(false);
      setNotice('Đã cập nhật quan hệ trong dữ liệu kiểm thử cục bộ.');
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Không thể cập nhật quan hệ.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="admin-card">
      <h2>Quan hệ học phần</h2>
      <div className="academic-filters">
        <button type="button" className="btn btn-primary" onClick={() => { setSelected(undefined); setEditing(true); setNotice(''); }}>Thêm quan hệ</button>
      </div>
      {relations.length ? <RelationList subjects={subjects} relations={relations} actions={(relation) => <>
        <button type="button" className="btn btn-outline sm" onClick={() => { setSelected(relation); setEditing(true); setNotice(''); }}>Sửa</button>{' '}
        <button type="button" className="btn btn-outline sm" disabled={busy}
          onClick={() => void save(relations.filter((item) => item.id !== relation.id))}>Bỏ</button>
      </>} /> : <p className="muted">Bản nháp chưa có quan hệ.</p>}
      {editing && (
        <form className="admin-form academic-form" key={selected?.id ?? 'new'} onSubmit={apply}>
          {(['from', 'to'] as const).map((field) => <label className="field" key={field}>
            <span>{field === 'from' ? 'Học phần nguồn' : 'Học phần đích'}</span>
            <select name={field} required defaultValue={selected?.[field] ?? ''}>
              <option value="">Chọn học phần</option>
              {subjects.map((subject) => <option key={subject.id} value={subject.id}>{subject.code} · {subject.name}</option>)}
            </select>
          </label>)}
          <label className="field"><span>Loại quan hệ</span><select name="kind" defaultValue={selected?.kind ?? 'prerequisite'}>
            {Object.entries(relationLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select></label>
          <button type="submit" className="btn btn-primary" disabled={busy}>Lưu quan hệ</button>
          <button type="button" className="btn btn-outline" onClick={() => setEditing(false)}>Đóng biểu mẫu</button>
        </form>
      )}
      <p role="status">{errors.length ? errors.join(' ') : 'Kiểm tra cục bộ: không phát hiện quan hệ trùng hoặc chu trình bắt buộc.'}</p>
      {notice && <p role="status">{notice}</p>}
      <AcademicForm action="Gửi bản nháp xét duyệt" verify={() => busy ? 'Chờ lưu quan hệ trước khi gửi.' : errors[0]}
        command={(fields) => ({ type: 'submit', versionId: version.id, revision: version.revision, note: field(fields, 'note') })}>
        <label className="field"><span>Ghi chú gửi Phòng Đào tạo</span><textarea name="note" maxLength={1000} rows={2} /></label>
      </AcademicForm>
    </section>
  );
}

function RelationList({ subjects, relations, actions }: {
  subjects: AcademicCatalog['subjects'];
  relations: Relation[];
  actions?: (relation: Relation) => ReactNode;
}) {
  const names = new Map(subjects.map((subject) => [subject.id, `${subject.code} · ${subject.name}`]));
  return (
    <div className="academic-table"><table className="admin-table">
      <thead><tr><th>Nguồn</th><th>Đích</th><th>Loại quan hệ</th>{actions && <th>Thao tác</th>}</tr></thead>
      <tbody>{relations.map((relation) => <tr key={relation.id}>
        <td>{names.get(relation.from) ?? relation.from}</td><td>{names.get(relation.to) ?? relation.to}</td>
        <td>{relationLabels[relation.kind]}</td>{actions && <td>{actions(relation)}</td>}
      </tr>)}</tbody>
    </table></div>
  );
}

function ReviewActions({ version }: { version: ProgramVersion }) {
  const [action, setAction] = useState<'return' | 'publish' | null>(null);
  return (
    <section className="admin-card">
      <h2>Xét duyệt phiên bản {version.revision}</h2>
      <div className="academic-filters">
        <button type="button" className="btn btn-outline" onClick={() => setAction('return')}>Yêu cầu Khoa chỉnh sửa</button>
        <button type="button" className="btn btn-primary" onClick={() => setAction('publish')}>Phát hành phiên bản {version.revision}</button>
      </div>
      {action === 'return' && <AcademicForm key={action} action="Gửi yêu cầu chỉnh sửa"
        command={(fields) => ({ type: 'return', versionId: version.id, revision: version.revision, feedback: field(fields, 'feedback') })}
        verify={(fields) => !String(fields.get('feedback') ?? '').trim() ? 'Nhập nội dung cần chỉnh sửa.' : undefined}>
        <label className="field"><span>Nội dung phản hồi</span><textarea name="feedback" required maxLength={2000} rows={4} /></label>
        <button type="button" className="btn btn-outline" onClick={() => setAction(null)}>Hủy yêu cầu</button>
      </AcademicForm>}
      {action === 'publish' && <AcademicForm key={action} action="Xác nhận phát hành"
        command={() => ({ type: 'publish', versionId: version.id, revision: version.revision })}>
        <p>Xác nhận phát hành bản {version.revision} của {version.program.name}, khóa {version.program.cohort}.</p>
        <button type="button" className="btn btn-outline" onClick={() => setAction(null)}>Hủy phát hành</button>
      </AcademicForm>}
    </section>
  );
}

function VersionView({ version, catalog }: { version: ProgramVersion; catalog: AcademicCatalog }) {
  const { base, role } = useAcademicWorkspace();
  const { relations } = version;
  const major = catalog.majors.find((item) => item.id === version.program.majorId);
  const subjects = useMemo(() => {
    const ids = new Set(version.program.departments.flatMap((department) => department.subjectIds));
    return catalog.subjects.filter((subject) => ids.has(subject.id));
  }, [catalog, version]);
  const graph = useMemo(() => major ? toProgramGraph(major, version.program, subjects, relations) : null,
    [major, version, subjects, relations]);
  if (!graph) return <AcademicNotFound />;
  const editable = role === 'faculty' && (version.status === 'draft' || version.status === 'returned');
  return (
    <main className="dashboard-section">
      <Link to={`${base}/master-graph`}>Master Graph cấp chương trình</Link>
      <h1>{version.program.name} · {version.revision}</h1>
      <p>Khóa {version.program.cohort} · {version.program.version} · {version.date}</p>
      <p><span className="pill-badge">{statusLabels[version.status]}</span>{role === 'admin' && ' · Nội dung đồ thị chỉ đọc'}</p>
      {version.feedback && <p className="form-error">Phản hồi từ Phòng Đào tạo: {version.feedback}</p>}
      {version.submissionNote && <p>Ghi chú bản nháp: {version.submissionNote}</p>}
      <div className="academic-graph">
        <KnowledgeGraphCanvas courseId={version.id} data={graph} role="viewer" editMode={false} rightOpen defaultShowAll />
      </div>
      {editable ? <RelationsEditor version={version} subjects={subjects} /> : (
        <>
          <h2>Quan hệ của phiên bản</h2>
          {relations.length ? <RelationList subjects={subjects} relations={relations} /> : <p>Phiên bản chưa có quan hệ.</p>}
        </>
      )}
      {role === 'admin' && version.status === 'submitted' && <ReviewActions version={version} />}
    </main>
  );
}

export function ProgramVersionPage() {
  const { role, catalog } = useAcademicWorkspace();
  const { versionId } = useParams();
  if (!catalog) return <main className="dashboard-section"><h1>Phiên bản đồ thị chương trình</h1><AcademicUnavailable resource="Phiên bản được chọn" /></main>;
  const version = catalog.versions.find((item) => item.id === versionId && (role === 'faculty' || item.status !== 'draft'));
  return version ? <VersionView key={version.id} version={version} catalog={catalog} /> : <AcademicNotFound />;
}
