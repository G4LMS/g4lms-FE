import { useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { useDialog } from '../common/DialogProvider';
import { KnowledgeGraphCanvas } from '../graph/KnowledgeGraphCanvas';
import { AcademicForm, field } from './CatalogPages';
import {
  diffProgramVersions,
  formatConditionRule,
  relationCodes,
  relationLabels,
  statusLabels,
  toProgramGraph,
  validateRelationsDetailed,
  type AcademicCatalog,
  type ConditionGroup,
  type ProgramVersion,
  type Relation,
  type RelationKind,
} from './model';
import { AcademicNotFound, AcademicUnavailable, useAcademicWorkspace } from './Workspace';

const statusBadgeClass: Record<ProgramVersion['status'], string> = {
  draft: 'pill-badge',
  submitted: 'pill-badge amber',
  returned: 'pill-badge red',
  published: 'pill-badge green',
};

function VersionTable({ versions }: { versions: ProgramVersion[] }) {
  const { base, role, mutate } = useAcademicWorkspace();
  const dialog = useDialog();
  if (!versions.length) return <p className="muted">Không có phiên bản phù hợp.</p>;
  return (
    <div className="academic-table"><table className="admin-table">
      <thead><tr><th>Chương trình</th><th>Bản đồ</th><th>Trạng thái</th><th>Cập nhật</th><th>Thao tác</th></tr></thead>
      <tbody>{versions.map((version) => <tr key={version.id}>
        <td>{version.program.name} · {version.program.cohort}</td>
        <td><code>{version.revision}</code></td>
        <td><span className={statusBadgeClass[version.status]}>{statusLabels[version.status]}</span></td>
        <td>{version.date}</td>
        <td style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          <Link className="btn btn-outline sm" to={`${base}/master-graph/versions/${version.id}`}>Xem {version.revision}</Link>
          {role === 'faculty' && version.status === 'draft' && (
            <button
              type="button"
              className="btn btn-reject sm"
              onClick={async () => {
                if (!(await dialog.confirm(`Xóa bản nháp ${version.program.name} (${version.revision})?`))) return;
                await mutate({ type: 'versionDelete', versionId: version.id });
              }}
            >
              Xóa nháp
            </button>
          )}
        </td>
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
  function change(fieldName: string, value: string, remove: string[]) {
    const next = new URLSearchParams(params);
    remove.forEach((key) => next.delete(key));
    if (value) next.set(fieldName, value);
    else next.delete(fieldName);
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
  const [onlyNeedsGraph, setOnlyNeedsGraph] = useState(false);
  const activeDraft = catalog?.versions.find((v) => v.status === 'draft' || v.status === 'returned');
  const attentionSubjects = (catalog?.subjects ?? []).filter(
    (s) => s.graphStatus !== 'published' || s.needsBridgeReview,
  );
  return (
    <main className="dashboard-section">
      <h1>Master Graph cấp chương trình</h1>
      <p>{role === 'admin' ? 'Xem cấu trúc, phiên bản và lịch sử phát hành của đồ thị chương trình.' : 'Duyệt từ ngành đến chương trình, bộ môn và học phần.'}</p>
      <div className="review-toolbar" style={{ margin: '10px 0' }}>
        {role === 'admin' && (
          <Link className="btn btn-outline sm" to={`${base}/program-reviews`}>
            Hàng đợi bản nháp chờ xét duyệt
          </Link>
        )}
        {role === 'faculty' && activeDraft && (
          <Link className="btn btn-primary sm" to={`${base}/wizard/${activeDraft.id}`}>
            Mở Wizard K1–K4 ({activeDraft.revision})
          </Link>
        )}
        <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12.5 }}>
          <input type="checkbox" checked={onlyNeedsGraph} onChange={(e) => setOnlyNeedsGraph(e.target.checked)} />
          Lọc môn chưa có đồ thị / có bản cập nhật mới ({attentionSubjects.length})
        </label>
      </div>
      {onlyNeedsGraph && catalog && (
        <section className="admin-card" style={{ marginBottom: 12 }}>
          <h2>Học phần cần chú ý ({attentionSubjects.length})</h2>
          <div style={{ display: 'grid', gap: 6 }}>
            {attentionSubjects.map((s) => (
              <div key={s.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <span><code>{s.code}</code> · {s.name}</span>
                <span className={`pill-badge ${s.needsBridgeReview ? 'amber' : ''}`}>
                  {s.needsBridgeReview ? 'Có bản đồ thị mới' : s.graphStatus === 'draft' ? 'Đang nháp' : 'Chưa có đồ thị'}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}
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
  const [tab, setTab] = useState<'submitted' | 'returned' | 'published' | 'all'>(admin ? 'submitted' : 'all');
  const allVersions = catalog?.versions ?? [];
  const filteredVersions = allVersions.filter((item) => tab === 'all' || item.status === tab);

  return (
    <main className="dashboard-section">
      <h1>{admin ? 'Hàng đợi xét duyệt & Phát hành CTĐT' : 'Bản nháp và phiên bản'}</h1>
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
      <div className="tabs-pill course-detail-tabs" style={{ margin: '12px 0' }}>
        {admin && (
          <button type="button" className={tab === 'submitted' ? 'on' : ''} onClick={() => setTab('submitted')}>
            Chờ duyệt ({allVersions.filter((v) => v.status === 'submitted').length})
          </button>
        )}
        <button type="button" className={tab === 'returned' ? 'on' : ''} onClick={() => setTab('returned')}>
          Đã trả lại ({allVersions.filter((v) => v.status === 'returned').length})
        </button>
        <button type="button" className={tab === 'published' ? 'on' : ''} onClick={() => setTab('published')}>
          Đã phát hành ({allVersions.filter((v) => v.status === 'published').length})
        </button>
        <button type="button" className={tab === 'all' ? 'on' : ''} onClick={() => setTab('all')}>
          Tất cả ({allVersions.length})
        </button>
      </div>
      {catalog ? <VersionTable versions={filteredVersions} />
        : <AcademicUnavailable resource={admin ? 'Hàng đợi bản nháp do Khoa gửi' : 'Danh sách bản nháp và phản hồi'} />}
    </main>
  );
}

function RelationsEditor({ version, subjects, onHighlightCycle }: {
  version: ProgramVersion;
  subjects: AcademicCatalog['subjects'];
  onHighlightCycle: (active: boolean) => void;
}) {
  const { mutate } = useAcademicWorkspace();
  const { relations } = version;
  const rules = version.prerequisiteRules ?? {};
  const [selected, setSelected] = useState<Relation>();
  const [editing, setEditing] = useState(false);
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [ruleTargetId, setRuleTargetId] = useState('');
  const [ruleOperator, setRuleOperator] = useState<'AND' | 'OR'>('AND');

  const codeMap = useMemo(() => new Map(subjects.map((subject) => [subject.id, subject.code])), [subjects]);
  const validation = validateRelationsDetailed(subjects.map((subject) => subject.id), relations);
  const { errors, cyclePath } = validation;

  function apply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const kind = String(fields.get('kind'));
    if (!Object.prototype.hasOwnProperty.call(relationLabels, kind)) return;
    const next: Relation = {
      id: selected?.id ?? crypto.randomUUID(), from: String(fields.get('from')), to: String(fields.get('to')), kind: kind as RelationKind,
    };
    const updated = selected ? relations.map((item) => item.id === selected.id ? next : item) : [...relations, next];
    const check = validateRelationsDetailed(subjects.map((subject) => subject.id), updated);
    if (check.errors.length) {
      if (check.cyclePath.length) {
        const pathText = check.cyclePath.map((id) => codeMap.get(id) ?? id).join(' → ');
        setNotice(`Phát hiện chu trình bắt buộc (TQ/HT): ${pathText}.`);
      } else {
        setNotice(check.errors.join(' '));
      }
      return;
    }
    void save(updated, rules);
  }

  async function save(nextRelations: Relation[], nextRules: Record<string, ConditionGroup>) {
    if (busy) return;
    setBusy(true);
    try {
      await mutate({
        type: 'relations',
        versionId: version.id,
        revision: version.revision,
        relations: nextRelations,
        prerequisiteRules: nextRules,
      });
      setEditing(false);
      setNotice('Đã cập nhật quan hệ trong dữ liệu kiểm thử cục bộ.');
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Không thể cập nhật quan hệ.');
    } finally {
      setBusy(false);
    }
  }

  function saveConditionRule(event: FormEvent) {
    event.preventDefault();
    if (!ruleTargetId) return;
    const incoming = relations.filter((rel) => rel.to === ruleTargetId);
    if (!incoming.length) {
      setNotice('Học phần đích chưa có quan hệ đầu vào nào để gán biểu thức AND/OR.');
      return;
    }
    const nextRules: Record<string, ConditionGroup> = {
      ...rules,
      [ruleTargetId]: {
        operator: ruleOperator,
        conditions: incoming.map((rel) => ({ subjectId: rel.from, kind: rel.kind })),
      },
    };
    void save(relations, nextRules);
  }

  return (
    <section className="admin-card">
      <h2>Quan hệ học phần &amp; Điều kiện logic (Tầng 1)</h2>
      <div className="academic-filters">
        <button type="button" className="btn btn-primary" onClick={() => { setSelected(undefined); setEditing(true); setNotice(''); }}>Thêm quan hệ</button>
      </div>
      {relations.length ? <RelationList subjects={subjects} relations={relations} cycleNodeIds={cyclePath} actions={(relation) => <>
        <button type="button" className="btn btn-outline sm" onClick={() => { setSelected(relation); setEditing(true); setNotice(''); }}>Sửa</button>{' '}
        <button type="button" className="btn btn-outline sm" disabled={busy}
          onClick={() => void save(relations.filter((item) => item.id !== relation.id), rules)}>Bỏ</button>
      </>} /> : <p className="muted">Bản nháp chưa có quan hệ.</p>}
      {editing && (
        <form className="admin-form academic-form" key={selected?.id ?? 'new'} onSubmit={apply}>
          {(['from', 'to'] as const).map((fieldName) => <label className="field" key={fieldName}>
            <span>{fieldName === 'from' ? 'Học phần nguồn' : 'Học phần đích'}</span>
            <select name={fieldName} required defaultValue={selected?.[fieldName] ?? ''}>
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

      <div style={{ marginTop: 14, paddingTop: 12, borderTop: '1px solid #e2e8f0' }}>
        <h3 style={{ fontSize: '0.95rem', marginBottom: 8 }}>Biểu thức điều kiện vào (AND / OR)</h3>
        {Object.keys(rules).length > 0 ? (
          <ul style={{ marginBottom: 10 }}>
            {Object.entries(rules).map(([targetId, rule]) => (
              <li key={targetId}>
                <code>{codeMap.get(targetId) ?? targetId}</code>: <code>{formatConditionRule(rule, codeMap)}</code>
              </li>
            ))}
          </ul>
        ) : <p className="muted">Chưa cấu hình biểu thức AND/OR.</p>}
        <form className="academic-filters" onSubmit={saveConditionRule}>
          <label className="field"><span>Học phần đích</span>
            <select value={ruleTargetId} onChange={(e) => setRuleTargetId(e.target.value)}>
              <option value="">Chọn học phần</option>
              {subjects.map((s) => <option key={s.id} value={s.id}>{s.code} · {s.name}</option>)}
            </select>
          </label>
          <label className="field"><span>Toán tử</span>
            <select value={ruleOperator} onChange={(e) => setRuleOperator(e.target.value as 'AND' | 'OR')}>
              <option value="AND">AND (Thỏa tất cả)</option>
              <option value="OR">OR (Thỏa ít nhất một)</option>
            </select>
          </label>
          <button type="submit" className="btn btn-outline sm" disabled={busy || !ruleTargetId}>Áp dụng biểu thức</button>
        </form>
      </div>

      {cyclePath.length > 0 && (
        <div className="proposal-card" role="alert" style={{ borderColor: 'var(--red-border)', background: 'var(--red-soft)', marginTop: 10 }}>
          <strong style={{ color: 'var(--red)' }}>Phát hiện chu trình bắt buộc (TQ/HT):</strong>
          <div className="cycle-chain" style={{ marginTop: 6 }}>
            {cyclePath.map((id, idx) => (
              <button key={`${id}-${idx}`} type="button" className="cycle-chip" onClick={() => onHighlightCycle(true)}>
                <code>{codeMap.get(id) ?? id}</code>
                {idx < cyclePath.length - 1 ? ' → ' : ''}
              </button>
            ))}
          </div>
        </div>
      )}
      <p role="status" style={{ marginTop: 8 }}>
        {errors.length ? errors.join(' ') : 'Kiểm tra DAG: không phát hiện quan hệ trùng hoặc chu trình bắt buộc (TQ/HT).'}
      </p>
      {notice && <p role="status">{notice}</p>}
      <AcademicForm action="Chuyển Phòng Đào tạo xem xét" verify={() => busy ? 'Chờ lưu quan hệ trước khi gửi.' : errors[0]}
        command={(fields) => ({ type: 'submit', versionId: version.id, revision: version.revision, note: field(fields, 'note') })}>
        <label className="field"><span>Ghi chú gửi Phòng Đào tạo</span><textarea name="note" maxLength={1000} rows={2} /></label>
      </AcademicForm>
    </section>
  );
}

function RelationList({ subjects, relations, cycleNodeIds = [], actions }: {
  subjects: AcademicCatalog['subjects'];
  relations: Relation[];
  cycleNodeIds?: string[];
  actions?: (relation: Relation) => ReactNode;
}) {
  const names = new Map(subjects.map((subject) => [subject.id, `${subject.code} · ${subject.name}`]));
  const cycleSet = new Set(cycleNodeIds);
  return (
    <div className="academic-table"><table className="admin-table">
      <thead><tr><th>Nguồn</th><th>Đích</th><th>Loại quan hệ</th>{actions && <th>Thao tác</th>}</tr></thead>
      <tbody>{relations.map((relation) => {
        const inCycle = cycleSet.has(relation.from) && cycleSet.has(relation.to) && (relation.kind === 'prerequisite' || relation.kind === 'prior');
        return (
          <tr key={relation.id} style={inCycle ? { background: '#fef2f2' } : undefined}>
            <td>{names.get(relation.from) ?? relation.from}</td>
            <td>{names.get(relation.to) ?? relation.to}</td>
            <td>
              <span className="pill-badge">{relationCodes[relation.kind]}</span>{' '}
              {relationLabels[relation.kind]}
            </td>
            {actions && <td>{actions(relation)}</td>}
          </tr>
        );
      })}</tbody>
    </table></div>
  );
}

function ReviewActions({ version }: { version: ProgramVersion }) {
  const [action, setAction] = useState<'return' | 'publish' | null>(null);
  return (
    <section className="admin-card">
      <h2>Xét duyệt phiên bản <code>{version.revision}</code></h2>
      <div className="academic-filters">
        <button type="button" className="btn btn-outline" onClick={() => setAction('return')}>Trả lại / Yêu cầu Khoa chỉnh sửa</button>
        <button type="button" className="btn btn-primary" onClick={() => setAction('publish')}>Phát hành chính thức ({version.revision})</button>
      </div>
      {action === 'return' && <AcademicForm key={action} action="Gửi yêu cầu chỉnh sửa"
        command={(fields) => ({ type: 'return', versionId: version.id, revision: version.revision, feedback: field(fields, 'feedback') })}
        verify={(fields) => !String(fields.get('feedback') ?? '').trim() ? 'Nhập nội dung cần chỉnh sửa.' : undefined}>
        <label className="field"><span>Lý do trả lại (Khoa sẽ thấy nguyên văn)</span><textarea name="feedback" required maxLength={2000} rows={4} /></label>
        <button type="button" className="btn btn-outline" onClick={() => setAction(null)}>Hủy yêu cầu</button>
      </AcademicForm>}
      {action === 'publish' && <AcademicForm key={action} action="Xác nhận phát hành chính thức"
        command={() => ({ type: 'publish', versionId: version.id, revision: version.revision, fingerprint: version.fingerprint })}>
        <p>
          Xác nhận phát hành bất biến phiên bản <strong><code>{version.revision}</code></strong> của ngành/CTĐT{' '}
          <strong>{version.program.name}</strong> (Khóa {version.program.cohort} · {version.program.version}
          {version.fingerprint ? ` · Fingerprint: ${version.fingerprint}` : ''}).
        </p>
        <button type="button" className="btn btn-outline" onClick={() => setAction(null)}>Hủy phát hành</button>
      </AcademicForm>}
    </section>
  );
}

function VersionView({ version, catalog }: { version: ProgramVersion; catalog: AcademicCatalog }) {
  const { base, role } = useAcademicWorkspace();
  const { relations } = version;
  const [highlightCycle, setHighlightCycle] = useState(true);
  const [showBridges, setShowBridges] = useState(false);
  const major = catalog.majors.find((item) => item.id === version.program.majorId);
  const subjects = useMemo(() => {
    const ids = new Set(version.program.departments.flatMap((department) => department.subjectIds));
    return catalog.subjects.filter((subject) => ids.has(subject.id));
  }, [catalog, version]);
  const codeMap = useMemo(() => new Map(subjects.map((subject) => [subject.id, subject.code])), [subjects]);
  const validation = useMemo(
    () => validateRelationsDetailed(subjects.map((s) => s.id), relations),
    [subjects, relations],
  );
  const previousPublished = useMemo(
    () => catalog.versions.find((item) => item.program.id === version.program.id && item.status === 'published' && item.id !== version.id),
    [catalog.versions, version],
  );
  const diffItems = useMemo(
    () => (role === 'admin' && version.status === 'submitted' ? diffProgramVersions(version, previousPublished, subjects) : []),
    [role, version, previousPublished, subjects],
  );
  const graph = useMemo(() => major ? toProgramGraph(major, version.program, subjects, relations) : null,
    [major, version, subjects, relations]);
  if (!graph) return <AcademicNotFound />;
  const editable = role === 'faculty' && (version.status === 'draft' || version.status === 'returned');
  const cycleNodeGraphIds = highlightCycle ? validation.cyclePath.map((id) => `subject:${id}`) : [];
  const subjectIdsSet = useMemo(() => new Set(subjects.map((s) => s.id)), [subjects]);
  const approvedBridges = useMemo(
    () => (catalog.bridges ?? []).filter((b) => b.status === 'approved' && subjectIdsSet.has(b.fromCourseId) && subjectIdsSet.has(b.toCourseId)),
    [catalog.bridges, subjectIdsSet],
  );

  return (
    <main className="dashboard-section">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
        <Link to={`${base}/master-graph`}>← Master Graph cấp chương trình</Link>
        {editable && (
          <Link className="btn btn-primary sm" to={`${base}/wizard/${version.id}`}>Mở trong Wizard K1–K4</Link>
        )}
      </div>
      <h1>{version.program.name} · <code>{version.revision}</code></h1>
      <p className="muted">
        Khóa {version.program.cohort} · {version.program.version} · Cập nhật: {version.date}
        {version.submittedBy ? ` · Người gửi: ${version.submittedBy} (${version.submittedAt ?? version.date})` : ''}
        {version.publishedBy ? ` · Người phát hành: ${version.publishedBy} (${version.publishedAt ?? version.date})` : ''}
        {version.fingerprint ? <> · <code>{version.fingerprint}</code></> : null}
      </p>
      <p>
        <span className={statusBadgeClass[version.status]}>{statusLabels[version.status]}</span>
        {role === 'admin' && ' · Nội dung đồ thị chỉ đọc'}
      </p>
      {version.feedback && <p className="form-error">Phản hồi từ Phòng Đào tạo: {version.feedback}</p>}
      {version.submissionNote && <p>Ghi chú bản nháp: {version.submissionNote}</p>}
      <div className="academic-graph">
        <KnowledgeGraphCanvas
          courseId={version.id}
          data={graph}
          role="viewer"
          editMode={false}
          rightOpen
          defaultShowAll
          highlightCycleNodeIds={cycleNodeGraphIds}
        />
      </div>
      <div className="review-toolbar" style={{ marginBottom: 10 }}>
        <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12.5 }}>
          <input type="checkbox" checked={showBridges} onChange={(e) => setShowBridges(e.target.checked)} />
          Hiện cầu nối liên môn đã duyệt (<code>RELATED_TO</code>: {approvedBridges.length})
        </label>
      </div>
      {showBridges && approvedBridges.length > 0 && (
        <section className="admin-card" style={{ marginBottom: 14 }}>
          <h2>Cầu nối liên môn đã duyệt</h2>
          <div style={{ display: 'grid', gap: 10 }}>
            {approvedBridges.map((bridge) => (
              <div key={bridge.id} className="proposal-card">
                <div className="cross-course-grid">
                  <div className="proposal-evidence">
                    <strong><code>{codeMap.get(bridge.fromCourseId) ?? bridge.fromCourseId}</code></strong>
                    <p className="muted-s">{bridge.fromConcept}</p>
                  </div>
                  <div className="proposal-evidence">
                    <strong><code>{codeMap.get(bridge.toCourseId) ?? bridge.toCourseId}</code></strong>
                    <p className="muted-s">{bridge.toConcept}</p>
                  </div>
                </div>
                <p className="muted-s" style={{ marginTop: 6 }}>{bridge.evidence}</p>
              </div>
            ))}
          </div>
        </section>
      )}
      {role === 'admin' && version.status === 'submitted' && (
        <section className="admin-card" style={{ marginBottom: 14 }}>
          <h2>So sánh khác biệt (Diff) {previousPublished ? `với ${previousPublished.revision}` : '(Chưa có bản phát hành trước)'}</h2>
          {diffItems.length === 0 ? (
            <p className="muted">Không có thay đổi về quan hệ, biểu thức logic hoặc bộ môn so với bản phát hành trước.</p>
          ) : (
            <ul style={{ display: 'grid', gap: 6, listStyle: 'none', padding: 0 }}>
              {diffItems.map((item, idx) => (
                <li key={idx} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span className={`diff-badge diff-${item.kind}`}>
                    {item.kind === 'added' ? '+ Thêm' : item.kind === 'changed' ? '~ Sửa' : '- Xóa'}
                  </span>
                  <span>{item.summary}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
      {editable ? (
        <RelationsEditor version={version} subjects={subjects} onHighlightCycle={setHighlightCycle} />
      ) : (
        <>
          <h2>Quan hệ của phiên bản</h2>
          {relations.length ? <RelationList subjects={subjects} relations={relations} cycleNodeIds={validation.cyclePath} /> : <p>Phiên bản chưa có quan hệ.</p>}
          {version.prerequisiteRules && Object.keys(version.prerequisiteRules).length > 0 && (
            <div style={{ marginTop: 12 }}>
              <h3>Biểu thức điều kiện (AND / OR)</h3>
              <ul>
                {Object.entries(version.prerequisiteRules).map(([targetId, rule]) => (
                  <li key={targetId}>
                    <code>{codeMap.get(targetId) ?? targetId}</code>: <code>{formatConditionRule(rule, codeMap)}</code>
                  </li>
                ))}
              </ul>
            </div>
          )}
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
