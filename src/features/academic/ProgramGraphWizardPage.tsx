import { AlertTriangle, Check, CheckCircle2, FileText, GitBranch, Layers, Lock, RotateCcw, ShieldCheck, Sparkles, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { useDialog } from '../common/DialogProvider';
import { KnowledgeGraphCanvas } from '../graph/KnowledgeGraphCanvas';
import {
  diffProgramVersions,
  findSemesterConflicts,
  formatConditionRule,
  relationCodes,
  relationLabels,
  statusLabels,
  toProgramGraph,
  validateRelationsDetailed,
  type ConditionGroup,
  type CrossCourseBridge,
  type Relation,
  type RelationKind,
} from './model';
import { AcademicNotFound, AcademicUnavailable, useAcademicWorkspace } from './Workspace';

type WizardStep = 1 | 2 | 3 | 4;

type ExtractedCourseDraft = {
  id: string;
  code: string;
  name: string;
  credits: number;
  plannedSemester: number;
  sourcePage: number;
  accepted: boolean;
};

type RelationProposal = {
  id: string;
  from: string;
  to: string;
  kind: RelationKind;
  evidence: string;
  sourcePage?: number;
  status: 'pending' | 'accepted' | 'rejected';
};

export function ProgramGraphWizardPage() {
  const { base, catalog, mutate } = useAcademicWorkspace();
  const dialog = useDialog();
  const { versionId = '' } = useParams();
  const [searchParams] = useSearchParams();

  const version = catalog?.versions.find((v) => v.id === versionId);
  const stateKey = `g4lms.faculty.wizard.state.${versionId}`;

  const [wizardState, setWizardState] = useState<{ maxUnlockedStep: WizardStep; staleFromStep: number | null }>(() => {
    try {
      const raw = localStorage.getItem(stateKey);
      if (raw) {
        const parsed = JSON.parse(raw) as { maxUnlockedStep?: number; staleFromStep?: number | null };
        const max = parsed.maxUnlockedStep && parsed.maxUnlockedStep >= 1 && parsed.maxUnlockedStep <= 4
          ? (parsed.maxUnlockedStep as WizardStep)
          : 1;
        return { maxUnlockedStep: max, staleFromStep: parsed.staleFromStep ?? null };
      }
    } catch {
      // ignore invalid storage
    }
    return { maxUnlockedStep: 1, staleFromStep: null };
  });

  const maxUnlockedStep = version?.status === 'submitted' || version?.status === 'published'
    ? (4 as WizardStep)
    : wizardState.maxUnlockedStep;

  const [step, setStep] = useState<WizardStep>(() => {
    const qStep = Number(searchParams.get('step'));
    if (qStep >= 1 && qStep <= 4) {
      return Math.min(qStep, maxUnlockedStep) as WizardStep;
    }
    return maxUnlockedStep;
  });

  useEffect(() => {
    localStorage.setItem(stateKey, JSON.stringify(wizardState));
  }, [wizardState, stateKey]);

  useEffect(() => {
    if (step > maxUnlockedStep) {
      setStep(maxUnlockedStep);
      setNotice(`Bước K${step} chưa được mở khóa. Vui lòng xác nhận hoàn thành tuần tự từ K${maxUnlockedStep}.`);
    }
  }, [step, maxUnlockedStep]);

  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  // K1: Optional PDF extraction state (mock AI adapter)
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [pdfUrl, setPdfUrl] = useState('');
  const [extractedCourses, setExtractedCourses] = useState<ExtractedCourseDraft[]>([]);
  const [newCode, setNewCode] = useState('');
  const [newName, setNewName] = useState('');
  const [newCredits, setNewCredits] = useState(3);
  const [newSemester, setNewSemester] = useState(1);

  // K2: AI relation proposals & manual form
  const [proposals, setProposals] = useState<RelationProposal[]>([]);
  const [selectedProposalIds, setSelectedProposalIds] = useState<Set<string>>(new Set());
  const [manualFrom, setManualFrom] = useState('');
  const [manualTo, setManualTo] = useState('');
  const [manualKind, setManualKind] = useState<RelationKind>('prerequisite');
  const [ruleTargetId, setRuleTargetId] = useState('');
  const [ruleOp, setRuleOp] = useState<'AND' | 'OR'>('AND');

  // K3: Cycle highlight & bridge review
  const [highlightCycle, setHighlightCycle] = useState(true);

  // K4: Submission note
  const [submissionNote, setSubmissionNote] = useState('');

  useEffect(() => {
    return () => {
      if (pdfUrl) URL.revokeObjectURL(pdfUrl);
    };
  }, [pdfUrl]);

  const major = catalog?.majors.find((m) => m.id === version?.program.majorId);
  const subjects = useMemo(() => {
    if (!catalog || !version) return [];
    const ids = new Set(version.program.departments.flatMap((d) => d.subjectIds));
    return catalog.subjects.filter((s) => ids.has(s.id));
  }, [catalog, version]);

  const codeMap = useMemo(() => new Map(subjects.map((s) => [s.id, s.code])), [subjects]);
  const subjectById = useMemo(() => new Map(subjects.map((s) => [s.id, s])), [subjects]);

  const validation = useMemo(
    () => validateRelationsDetailed(subjects.map((s) => s.id), version?.relations ?? []),
    [subjects, version?.relations],
  );
  const semesterConflicts = useMemo(
    () => findSemesterConflicts(version?.relations ?? [], version?.program.plannedSemesters, codeMap),
    [version?.relations, version?.program.plannedSemesters, codeMap],
  );
  const previousPublished = useMemo(
    () => catalog?.versions.find((item) => item.program.id === version?.program.id && item.status === 'published' && item.id !== version.id),
    [catalog?.versions, version],
  );
  const diffItems = useMemo(
    () => (version ? diffProgramVersions(version, previousPublished, subjects) : []),
    [version, previousPublished, subjects],
  );
  const graph = useMemo(
    () => (major && version ? toProgramGraph(major, version.program, subjects, version.relations) : null),
    [major, version, subjects],
  );

  if (!catalog) {
    return <main className="dashboard-section"><h1>Wizard Đồ thị Chương trình (K1–K4)</h1><AcademicUnavailable resource="Dữ liệu chương trình" /></main>;
  }
  if (!version) return <AcademicNotFound />;

  const editable = version.status === 'draft' || version.status === 'returned';
  const cycleGraphNodeIds = highlightCycle ? validation.cyclePath.map((id) => `subject:${id}`) : [];
  const isolatedSubjects = subjects.filter(
    (s) => !version.relations.some((r) => r.from === s.id || r.to === s.id),
  );
  const linkedPublishedCount = subjects.filter((s) => s.graphStatus === 'published').length;
  const programBridges = catalog.bridges.filter(
    (b) => subjectById.has(b.fromCourseId) && subjectById.has(b.toCourseId),
  );

  const runAction = async (work: () => Promise<void>, editedStep?: WizardStep) => {
    if (busy) return;
    if (editedStep && maxUnlockedStep > editedStep && maxUnlockedStep >= 3) {
      const ok = await dialog.confirm(
        `Chỉnh sửa dữ liệu ở bước K${editedStep} sẽ đánh dấu cần rà soát lại từ bước K${editedStep + 1} đến K4. Tiếp tục?`,
      );
      if (!ok) return;
    }
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await work();
      if (editedStep && maxUnlockedStep > editedStep) {
        setWizardState({ maxUnlockedStep: editedStep, staleFromStep: editedStep + 1 });
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Thao tác chưa thành công.');
    } finally {
      setBusy(false);
    }
  };

  // K1: Simulate AI PDF extraction (mock adapter)
  const handleExtractPdf = () => {
    if (!pdfFile) return;
    if (pdfUrl) URL.revokeObjectURL(pdfUrl);
    setPdfUrl(URL.createObjectURL(pdfFile));
    setExtractedCourses([
      { id: 'ext-1', code: 'CO3005', name: 'Nguyên lý hệ điều hành', credits: 4, plannedSemester: 4, sourcePage: 4, accepted: false },
      { id: 'ext-2', code: 'CO3011', name: 'Quản lý dự án phần mềm', credits: 3, plannedSemester: 5, sourcePage: 6, accepted: false },
    ]);
    setNotice(`Đã trích xuất thử từ "${pdfFile.name}" (chế độ mock adapter chờ BE AI extractor).`);
  };

  const handleAcceptExtracted = async (item: ExtractedCourseDraft) => {
    await runAction(async () => {
      await mutate({
        type: 'subject',
        code: item.code,
        name: item.name,
        credits: item.credits,
        addToProgramId: version.program.id,
        departmentId: version.program.departments[0]?.id,
        plannedSemester: item.plannedSemester,
      });
      setExtractedCourses((prev) => prev.map((x) => (x.id === item.id ? { ...x, accepted: true } : x)));
      setNotice(`Đã thêm ${item.code} · ${item.name} vào khung chương trình.`);
    }, 1);
  };

  const handleAddManualSubject = async (event: FormEvent) => {
    event.preventDefault();
    if (!newCode.trim() || !newName.trim()) return;
    await runAction(async () => {
      await mutate({
        type: 'subject',
        code: newCode.trim(),
        name: newName.trim(),
        credits: newCredits,
        addToProgramId: version.program.id,
        departmentId: version.program.departments[0]?.id,
        plannedSemester: newSemester,
      });
      setNewCode('');
      setNewName('');
      setNotice('Đã tạo môn học mới và đưa vào khung CTĐT (tự động cập nhật Master Graph).');
    }, 1);
  };

  // K2: AI relation suggestions (works with OR without PDF!)
  const handleGenerateRelationProposals = () => {
    const sorted = [...subjects].sort(
      (a, b) => (version.program.plannedSemesters?.[a.id] ?? 1) - (version.program.plannedSemesters?.[b.id] ?? 1),
    );
    const existingKeys = new Set(version.relations.map((r) => `${r.from}->${r.to}`));
    const generated: RelationProposal[] = [];
    for (let i = 0; i < sorted.length - 1; i++) {
      const fromSub = sorted[i];
      const toSub = sorted[i + 1];
      if (existingKeys.has(`${fromSub.id}->${toSub.id}`)) continue;
      const semFrom = version.program.plannedSemesters?.[fromSub.id] ?? 1;
      const semTo = version.program.plannedSemesters?.[toSub.id] ?? 1;
      const kind: RelationKind = semFrom < semTo ? 'prerequisite' : 'supporting';
      generated.push({
        id: `prop-${fromSub.id}-${toSub.id}`,
        from: fromSub.id,
        to: toSub.id,
        kind,
        evidence: pdfFile
          ? `Trích từ PDF CTĐT (${pdfFile.name}): ${fromSub.code} (HK${semFrom}) trang 5 làm nền tảng cho ${toSub.code} (HK${semTo}).`
          : `Phân tích tên/mô tả & học kỳ dự kiến: ${fromSub.code} (${fromSub.name}, HK${semFrom}) bổ trợ cho ${toSub.code} (${toSub.name}, HK${semTo}).`,
        sourcePage: pdfFile ? 5 : undefined,
        status: 'pending',
      });
      if (generated.length >= 4) break;
    }
    setProposals(generated);
    setSelectedProposalIds(new Set());
    setNotice(generated.length ? `AI đã đề xuất ${generated.length} quan hệ liên môn.` : 'Không có đề xuất mới ngoài các quan hệ hiện có.');
  };

  const acceptProposal = async (prop: RelationProposal) => {
    await runAction(async () => {
      const nextRel: Relation = { id: `rel-${crypto.randomUUID().slice(0, 8)}`, from: prop.from, to: prop.to, kind: prop.kind };
      const updated = [...version.relations, nextRel];
      await mutate({
        type: 'relations',
        versionId: version.id,
        revision: version.revision,
        relations: updated,
        prerequisiteRules: version.prerequisiteRules,
      });
      setProposals((prev) => prev.map((p) => (p.id === prop.id ? { ...p, status: 'accepted' } : p)));
      setNotice(`Đã chấp nhận quan hệ ${relationCodes[prop.kind]}: ${codeMap.get(prop.from)} → ${codeMap.get(prop.to)}.`);
    }, 2);
  };

  const handleBulkProposals = async (decision: 'accepted' | 'rejected') => {
    if (!selectedProposalIds.size) return;
    if (decision === 'rejected') {
      setProposals((prev) => prev.map((p) => (selectedProposalIds.has(p.id) ? { ...p, status: 'rejected' } : p)));
      setSelectedProposalIds(new Set());
      return;
    }
    await runAction(async () => {
      const toAdd = proposals.filter((p) => selectedProposalIds.has(p.id) && p.status === 'pending');
      const updated = [
        ...version.relations,
        ...toAdd.map((p) => ({ id: `rel-${crypto.randomUUID().slice(0, 8)}`, from: p.from, to: p.to, kind: p.kind })),
      ];
      await mutate({
        type: 'relations',
        versionId: version.id,
        revision: version.revision,
        relations: updated,
        prerequisiteRules: version.prerequisiteRules,
      });
      setProposals((prev) => prev.map((p) => (selectedProposalIds.has(p.id) ? { ...p, status: 'accepted' } : p)));
      setSelectedProposalIds(new Set());
      setNotice(`Đã chấp nhận hàng loạt ${toAdd.length} quan hệ.`);
    }, 2);
  };

  const handleAddManualRelation = async (event: FormEvent) => {
    event.preventDefault();
    if (!manualFrom || !manualTo) return;
    const nextRel: Relation = { id: `rel-${crypto.randomUUID().slice(0, 8)}`, from: manualFrom, to: manualTo, kind: manualKind };
    const updated = [...version.relations, nextRel];
    const check = validateRelationsDetailed(subjects.map((s) => s.id), updated);
    if (check.errors.length) {
      setError(
        check.cyclePath.length
          ? `Phát hiện chu trình bắt buộc (TQ/HT): ${check.cyclePath.map((id) => codeMap.get(id) ?? id).join(' → ')}`
          : check.errors.join(' '),
      );
      return;
    }
    await runAction(async () => {
      await mutate({
        type: 'relations',
        versionId: version.id,
        revision: version.revision,
        relations: updated,
        prerequisiteRules: version.prerequisiteRules,
      });
      setNotice(`Đã thêm quan hệ ${relationCodes[manualKind]}: ${codeMap.get(manualFrom)} → ${codeMap.get(manualTo)}.`);
    }, 2);
  };

  const handleApplyRule = async (event: FormEvent) => {
    event.preventDefault();
    if (!ruleTargetId) return;
    const incoming = version.relations.filter((r) => r.to === ruleTargetId);
    if (!incoming.length) {
      setError('Học phần đích chưa có quan hệ đầu vào nào để gán AND/OR.');
      return;
    }
    const nextRules: Record<string, ConditionGroup> = {
      ...(version.prerequisiteRules ?? {}),
      [ruleTargetId]: {
        operator: ruleOp,
        conditions: incoming.map((r) => ({ subjectId: r.from, kind: r.kind })),
      },
    };
    await runAction(async () => {
      await mutate({
        type: 'relations',
        versionId: version.id,
        revision: version.revision,
        relations: version.relations,
        prerequisiteRules: nextRules,
      });
      setNotice(`Đã cập nhật biểu thức ${ruleOp} cho ${codeMap.get(ruleTargetId)}.`);
    }, 2);
  };

  // K3: Suggest cross-course bridges from published course graphs
  const handleSuggestBridges = async () => {
    const published = subjects.filter((s) => s.graphStatus === 'published');
    if (published.length < 2) {
      setError('Cần tối thiểu 2 học phần đã có đồ thị phát hành để đề xuất cầu nối Tầng 2.');
      return;
    }
    const src = published[0];
    const dst = published[1];
    const bridge: CrossCourseBridge = {
      id: `bridge-${crypto.randomUUID().slice(0, 8)}`,
      fromCourseId: src.id,
      fromConcept: `Khái niệm nền tảng (${src.code})`,
      toCourseId: dst.id,
      toConcept: `Ứng dụng nâng cao (${dst.code})`,
      evidence: `Đối chiếu LO và đồ thị phát hành v${src.publishedCourseGraph?.releaseNo ?? 1} (${src.code}) → v${dst.publishedCourseGraph?.releaseNo ?? 1} (${dst.code}).`,
      status: 'pending',
      source: 'ai',
    };
    await runAction(async () => {
      await mutate({ type: 'bridgeUpsert', bridge });
      setNotice(`Đã tạo đề xuất cầu nối liên môn ${src.code} ↔ ${dst.code}.`);
    });
  };

  const handleSubmitDraft = async () => {
    if (validation.errors.length) {
      setError(validation.errors[0]);
      return;
    }
    if (!(await dialog.confirm(`Chuyển bản nháp ${version.revision} sang Phòng Đào tạo xem xét?`))) return;
    await runAction(async () => {
      await mutate({ type: 'submit', versionId: version.id, revision: version.revision, note: submissionNote.trim() });
      setNotice(`Đã chuyển bản nháp ${version.revision} sang Phòng Đào tạo xem xét.`);
    });
  };

  const handleConfirmStep = () => {
    setError('');
    setNotice('');
    if (step === 1) {
      if (subjects.length === 0) {
        setError('Khung CTĐT cần có ít nhất 1 học phần trước khi sang bước K2.');
        return;
      }
      setWizardState((prev) => ({
        maxUnlockedStep: Math.max(prev.maxUnlockedStep, 2) as WizardStep,
        staleFromStep: prev.staleFromStep === 2 ? null : prev.staleFromStep,
      }));
      setStep(2);
      return;
    }
    if (step === 2) {
      const nonCycleErrors = validation.errors.filter((e) => !e.includes('chu trình'));
      if (nonCycleErrors.length > 0) {
        setError(nonCycleErrors.join(' '));
        return;
      }
      setWizardState((prev) => ({
        maxUnlockedStep: Math.max(prev.maxUnlockedStep, 3) as WizardStep,
        staleFromStep: prev.staleFromStep === 3 ? null : prev.staleFromStep,
      }));
      setStep(3);
      return;
    }
    if (step === 3) {
      if (validation.cyclePath.length > 0) {
        setError('Cần xử lý hết chu trình bắt buộc (TQ/HT) trước khi sang K4.');
        return;
      }
      setWizardState({ maxUnlockedStep: 4, staleFromStep: null });
      setStep(4);
    }
  };

  const handleWithdraw = async () => {
    if (!(await dialog.confirm(`Rút lại bản gửi ${version.revision} về trạng thái Bản nháp để chỉnh sửa tiếp?`))) return;
    await runAction(async () => {
      await mutate({ type: 'withdraw', versionId: version.id, revision: version.revision });
      setWizardState({ maxUnlockedStep: 1, staleFromStep: null });
      setStep(1);
      setNotice(`Đã rút lại ${version.revision} về Bản nháp.`);
    });
  };

  const stepsMeta = [
    {
      id: 1 as WizardStep,
      code: 'K1',
      label: 'Khung CTĐT & Môn học',
      warn: subjects.length === 0,
      lockReason: '',
    },
    {
      id: 2 as WizardStep,
      code: 'K2',
      label: 'Quan hệ Tầng 1 & AND/OR',
      warn: semesterConflicts.length > 0 || (wizardState.staleFromStep != null && wizardState.staleFromStep <= 2),
      lockReason: 'Hoàn thành xác nhận khung môn học ở bước K1 để mở khóa.',
    },
    {
      id: 3 as WizardStep,
      code: 'K3',
      label: 'Ghép nối & Cầu liên môn',
      warn: validation.cyclePath.length > 0 || (wizardState.staleFromStep != null && wizardState.staleFromStep <= 3),
      lockReason: 'Xác nhận quan hệ ở bước K2 để mở khóa.',
    },
    {
      id: 4 as WizardStep,
      code: 'K4',
      label: 'Đối soát & Chuyển duyệt',
      warn: wizardState.staleFromStep != null && wizardState.staleFromStep <= 4,
      lockReason: 'Xác nhận ghép nối và kiểm tra DAG ở bước K3 để mở khóa.',
    },
  ];

  return (
    <main className="dashboard-section" style={{ paddingBottom: 72 }}>
      <div className="admin-heading" style={{ marginBottom: 10 }}>
        <div>
          <Link to={`${base}/master-graph/versions/${version.id}`}>← Chi tiết phiên bản {version.revision}</Link>
          <h1>Wizard Đồ thị Chương trình · {version.program.name} (<code>{version.revision}</code>)</h1>
          <p className="muted">
            Khóa {version.program.cohort} · {version.program.version} ·{' '}
            <span className="pill-badge">{statusLabels[version.status]}</span>
            {!editable && ' · Bản đã gửi/phát hành (chỉ đọc)'}
          </p>
        </div>
      </div>

      {version.feedback && (
        <div className="form-error" role="alert" style={{ padding: 10, borderRadius: 8, background: 'var(--red-soft)', border: '1px solid var(--red-border)', marginBottom: 12 }}>
          <strong>Phản hồi trả lại từ Phòng Đào tạo:</strong> {version.feedback}
        </div>
      )}

      {version.status === 'submitted' && (
        <div className="proposal-card" role="status" style={{ borderColor: 'var(--primary-border)', background: 'var(--info-soft)', marginBottom: 12 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, color: 'var(--info)', fontWeight: 600 }}>
              <Lock size={15} /> Bản nháp đã chuyển Phòng Đào tạo xem xét — đang khóa chỉnh sửa toàn bộ K1–K4.
            </span>
            <button type="button" className="btn btn-outline sm" disabled={busy} onClick={() => void handleWithdraw()}>
              <RotateCcw size={13} /> Rút lại bản gửi
            </button>
          </div>
        </div>
      )}

      {version.status === 'published' && (
        <div className="proposal-card" role="status" style={{ borderColor: 'var(--green-border)', background: 'var(--green-soft)', marginBottom: 12 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, color: 'var(--green)', fontWeight: 600 }}>
              <ShieldCheck size={15} /> Phiên bản đã phát hành chính thức (chỉ đọc bất biến trên toàn bộ K1–K4).
            </span>
            <Link className="btn btn-outline sm" to={`${base}/programs`}>Tạo / Nhân bản phiên bản nháp mới</Link>
          </div>
        </div>
      )}

      {/* Stepper K1 -> K4 */}
      <nav className="wizard-stepper" aria-label="Các bước biên tập đồ thị chương trình">
        {stepsMeta.map((item) => {
          const active = step === item.id;
          const locked = item.id > maxUnlockedStep;
          const done = !locked && item.id < maxUnlockedStep && !item.warn;
          return (
            <button
              key={item.id}
              type="button"
              disabled={locked}
              title={locked ? item.lockReason : item.label}
              className={`wizard-step${active ? ' active' : ''}${done ? ' done' : ''}${locked ? ' locked' : ''}${item.warn ? ' stale' : ''}`}
              onClick={() => {
                if (locked) return;
                setStep(item.id);
              }}
            >
              <span className="wizard-step-code">
                {done ? <Check size={13} /> : locked ? <Lock size={12} /> : item.code}
              </span>
              <span>{item.label}</span>
              {item.warn && <AlertTriangle size={13} color="var(--orange)" />}
            </button>
          );
        })}
      </nav>

      {error && <p className="form-error" role="alert" style={{ marginTop: 10 }}>{error}</p>}
      {notice && <p className="admin-success" role="status" style={{ marginTop: 10 }}>{notice}</p>}

      {/* K1: Khung CTDT & Danh muc mon */}
      {step === 1 && (
        <section style={{ display: 'grid', gap: 14, marginTop: 14 }}>
          <div className="split-pane">
            <article className="admin-card">
              <h2><Layers size={15} /> Con đường A: Quản lý thủ công (Không cần PDF)</h2>
              <p className="muted-s" style={{ marginBottom: 10 }}>
                Tạo môn học mới trực tiếp hoặc chỉnh học kỳ dự kiến — cập nhật tức thì vào Master Graph.
              </p>
              <form className="admin-form" onSubmit={handleAddManualSubject}>
                <div className="academic-filters">
                  <label className="field"><span>Mã môn *</span><input value={newCode} onChange={(e) => setNewCode(e.target.value)} required placeholder="VD: CO4999" disabled={!editable || busy} /></label>
                  <label className="field"><span>Tên môn *</span><input value={newName} onChange={(e) => setNewName(e.target.value)} required placeholder="VD: Hệ phân tán" disabled={!editable || busy} /></label>
                  <label className="field"><span>TC</span><input type="number" min={1} max={15} value={newCredits} onChange={(e) => setNewCredits(Number(e.target.value) || 3)} style={{ width: 68 }} disabled={!editable || busy} /></label>
                  <label className="field"><span>HK dự kiến</span><input type="number" min={1} max={12} value={newSemester} onChange={(e) => setNewSemester(Number(e.target.value) || 1)} style={{ width: 78 }} disabled={!editable || busy} /></label>
                </div>
                <button type="submit" className="btn btn-primary sm" disabled={!editable || busy}>+ Tạo môn &amp; gắn vào khung</button>
              </form>
            </article>

            <article className="admin-card">
              <h2><FileText size={15} /> Con đường B: Khởi tạo từ PDF CTĐT (Tùy chọn)</h2>
              <p className="muted-s" style={{ marginBottom: 10 }}>
                Upload PDF để AI trích xuất danh sách môn &amp; PLO (đang chạy mock adapter chờ BE).
              </p>
              <div className="academic-filters">
                <input type="file" accept=".pdf,application/pdf" disabled={!editable || busy} onChange={(e) => setPdfFile(e.target.files?.[0] ?? null)} />
                <button type="button" className="btn btn-outline sm" disabled={!pdfFile || busy} onClick={handleExtractPdf}>
                  <Sparkles size={13} /> Trích xuất từ PDF
                </button>
              </div>
              {extractedCourses.length > 0 && (
                <div style={{ display: 'grid', gap: 8, marginTop: 10 }}>
                  {extractedCourses.map((item) => (
                    <div key={item.id} className="proposal-card">
                      <div className="proposal-head">
                        <strong><code>{item.code}</code> · {item.name} ({item.credits} TC · HK{item.plannedSemester})</strong>
                        <span className="pill-badge">Trang {item.sourcePage}</span>
                      </div>
                      <div className="proposal-actions">
                        <button
                          type="button"
                          className="btn btn-accept sm"
                          disabled={item.accepted || !editable || busy}
                          onClick={() => void handleAcceptExtracted(item)}
                        >
                          {item.accepted ? 'Đã thêm vào khung' : 'Chấp nhận thêm vào khung'}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </article>
          </div>

          <section className="admin-card">
            <h2>Danh sách học phần trong khung ({subjects.length} môn)</h2>
            <div className="academic-table"><table className="admin-table">
              <thead><tr><th>Mã môn</th><th>Tên học phần</th><th>Bộ môn</th><th>HK dự kiến</th><th>Đồ thị môn (Live)</th></tr></thead>
              <tbody>{subjects.map((sub) => {
                const dept = version.program.departments.find((d) => d.subjectIds.includes(sub.id));
                return (
                  <tr key={sub.id}>
                    <td><code>{sub.code}</code></td>
                    <td>{sub.name}</td>
                    <td>{dept?.name ?? '—'}</td>
                    <td>
                      <input
                        type="number"
                        min={1}
                        max={12}
                        style={{ width: 68 }}
                        disabled={!editable || busy}
                        value={version.program.plannedSemesters?.[sub.id] ?? 1}
                        onChange={(e) => void runAction(() => mutate({
                          type: 'programSetSemester',
                          programId: version.program.id,
                          subjectId: sub.id,
                          semester: Math.max(1, Number(e.target.value) || 1),
                        }))}
                      />
                    </td>
                    <td>
                      <span className={`pill-badge ${sub.graphStatus === 'published' ? 'green' : sub.graphStatus === 'draft' ? 'amber' : ''}`}>
                        {sub.graphStatus === 'published' ? `Đã phát hành v${sub.publishedCourseGraph?.releaseNo ?? 1}` : sub.graphStatus === 'draft' ? 'Nháp' : 'Chưa có'}
                      </span>
                    </td>
                  </tr>
                );
              })}</tbody>
            </table></div>
          </section>
        </section>
      )}

      {/* K2: Sinh & Duyet quan he Tang 1 */}
      {step === 2 && (
        <section style={{ display: 'grid', gap: 14, marginTop: 14 }}>
          <div className="review-toolbar">
            <button type="button" className="btn btn-primary sm" disabled={!editable || busy} onClick={handleGenerateRelationProposals}>
              <Sparkles size={13} /> AI đề xuất quan hệ liên môn
            </button>
            <span className="muted-s">Hỗ trợ sinh đề xuất ngay cả khi không có file PDF CTĐT.</span>
          </div>

          {semesterConflicts.length > 0 && (
            <div className="proposal-card" style={{ borderColor: 'var(--orange-border)', background: 'var(--orange-soft)' }}>
              <strong style={{ color: 'var(--orange)' }}><AlertTriangle size={14} /> Cảnh báo xung đột học kỳ dự kiến ({semesterConflicts.length})</strong>
              <ul style={{ margin: '6px 0 0 18px' }}>
                {semesterConflicts.map((c) => <li key={c.relationId}>{c.message}</li>)}
              </ul>
            </div>
          )}

          {proposals.length > 0 && (
            <section className="admin-card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
                <h2>Đề xuất từ AI ({proposals.filter((p) => p.status === 'pending').length} chờ duyệt)</h2>
                {selectedProposalIds.size > 0 && (
                  <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                    <span className="muted-s">Đã chọn {selectedProposalIds.size}</span>
                    <button type="button" className="btn btn-accept sm" onClick={() => void handleBulkProposals('accepted')}>Duyệt đã chọn</button>
                    <button type="button" className="btn btn-reject sm" onClick={() => void handleBulkProposals('rejected')}>Từ chối đã chọn</button>
                    <button type="button" className="btn btn-outline sm" onClick={() => setSelectedProposalIds(new Set())}>Bỏ chọn</button>
                  </div>
                )}
              </div>
              <div style={{ display: 'grid', gap: 10 }}>
                {proposals.map((prop) => (
                  <article key={prop.id} className={`proposal-card${selectedProposalIds.has(prop.id) ? ' active' : ''}`}>
                    <div className="proposal-head">
                      <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <input
                          type="checkbox"
                          disabled={prop.status !== 'pending'}
                          checked={selectedProposalIds.has(prop.id)}
                          onChange={(e) => {
                            const next = new Set(selectedProposalIds);
                            if (e.target.checked) next.add(prop.id);
                            else next.delete(prop.id);
                            setSelectedProposalIds(next);
                          }}
                        />
                        <strong>
                          <code>{codeMap.get(prop.from)}</code> → <code>{codeMap.get(prop.to)}</code>
                        </strong>
                      </label>
                      <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                        <span className="pill-badge">{relationCodes[prop.kind]}</span>
                        <span className={`pill-badge ${prop.status === 'accepted' ? 'green' : prop.status === 'rejected' ? 'red' : 'amber'}`}>
                          {prop.status === 'accepted' ? 'Đã duyệt' : prop.status === 'rejected' ? 'Từ chối' : 'Chờ duyệt'}
                        </span>
                      </div>
                    </div>
                    <div className="proposal-evidence">{prop.evidence}</div>
                    {prop.status === 'pending' && editable && (
                      <div className="proposal-actions">
                        <button type="button" className="btn btn-accept sm" disabled={busy} onClick={() => void acceptProposal(prop)}>Chấp nhận</button>
                        <button
                          type="button"
                          className="btn btn-reject sm"
                          disabled={busy}
                          onClick={() => setProposals((prev) => prev.map((x) => (x.id === prop.id ? { ...x, status: 'rejected' } : x)))}
                        >
                          Từ chối
                        </button>
                      </div>
                    )}
                  </article>
                ))}
              </div>
            </section>
          )}

          <div className="split-pane">
            <section className="admin-card">
              <h2>+ Thêm quan hệ thủ công</h2>
              <form className="admin-form" onSubmit={handleAddManualRelation}>
                <label className="field"><span>Học phần nguồn</span><select value={manualFrom} onChange={(e) => setManualFrom(e.target.value)} required disabled={!editable || busy}>
                  <option value="">Chọn học phần</option>
                  {subjects.map((s) => <option key={s.id} value={s.id}>{s.code} · {s.name}</option>)}
                </select></label>
                <label className="field"><span>Học phần đích</span><select value={manualTo} onChange={(e) => setManualTo(e.target.value)} required disabled={!editable || busy}>
                  <option value="">Chọn học phần</option>
                  {subjects.map((s) => <option key={s.id} value={s.id}>{s.code} · {s.name}</option>)}
                </select></label>
                <label className="field"><span>Loại quan hệ (Tầng 1)</span><select value={manualKind} onChange={(e) => setManualKind(e.target.value as RelationKind)} disabled={!editable || busy}>
                  {Object.entries(relationLabels).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select></label>
                <button type="submit" className="btn btn-primary sm" disabled={!editable || busy}>Thêm quan hệ</button>
              </form>
            </section>

            <section className="admin-card">
              <h2>Biểu thức điều kiện vào (AND / OR)</h2>
              <form className="admin-form" onSubmit={handleApplyRule}>
                <label className="field"><span>Học phần đích</span><select value={ruleTargetId} onChange={(e) => setRuleTargetId(e.target.value)} disabled={!editable || busy}>
                  <option value="">Chọn học phần</option>
                  {subjects.map((s) => <option key={s.id} value={s.id}>{s.code} · {s.name}</option>)}
                </select></label>
                <label className="field"><span>Toán tử</span><select value={ruleOp} onChange={(e) => setRuleOp(e.target.value as 'AND' | 'OR')} disabled={!editable || busy}>
                  <option value="AND">AND (Thỏa tất cả)</option>
                  <option value="OR">OR (Thỏa ít nhất một)</option>
                </select></label>
                <button type="submit" className="btn btn-outline sm" disabled={!editable || busy || !ruleTargetId}>Áp dụng AND/OR</button>
              </form>
              {version.prerequisiteRules && Object.keys(version.prerequisiteRules).length > 0 && (
                <ul style={{ marginTop: 10 }}>
                  {Object.entries(version.prerequisiteRules).map(([tid, rule]) => (
                    <li key={tid}><code>{codeMap.get(tid) ?? tid}</code>: <code>{formatConditionRule(rule, codeMap)}</code></li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </section>
      )}

      {/* K3: Ghep noi & Lien ket Do thi Hoc phan */}
      {step === 3 && (
        <section style={{ display: 'grid', gap: 14, marginTop: 14 }}>
          {validation.cyclePath.length > 0 && (
            <div className="proposal-card" style={{ borderColor: 'var(--red-border)', background: 'var(--red-soft)' }}>
              <strong style={{ color: 'var(--red)' }}><AlertTriangle size={14} /> Phát hiện chu trình bắt buộc (TQ/HT)</strong>
              <div className="cycle-chain" style={{ marginTop: 8 }}>
                {validation.cyclePath.map((id, idx) => (
                  <button
                    key={`${id}-${idx}`}
                    type="button"
                    className="cycle-chip"
                    onClick={() => setHighlightCycle(true)}
                  >
                    <code>{codeMap.get(id) ?? id}</code>
                    {idx < validation.cyclePath.length - 1 ? ' → ' : ''}
                  </button>
                ))}
              </div>
            </div>
          )}

          {graph && (
            <div className="academic-graph">
              <KnowledgeGraphCanvas
                courseId={version.id}
                data={graph}
                role="viewer"
                editMode={false}
                rightOpen
                defaultShowAll
                highlightCycleNodeIds={cycleGraphNodeIds}
              />
            </div>
          )}

          <div className="split-pane">
            <section className="admin-card">
              <h2><GitBranch size={15} /> Liên kết Đồ thị Học phần (Live Tầng 2)</h2>
              <p className="muted-s" style={{ marginBottom: 8 }}>
                Đã liên kết {linkedPublishedCount}/{subjects.length} học phần có đồ thị phát hành.
              </p>
              {isolatedSubjects.length > 0 && (
                <p className="muted-s" style={{ color: 'var(--orange)', marginBottom: 8 }}>
                  Lưu ý nhẹ: {isolatedSubjects.map((s) => s.code).join(', ')} hiện chưa có quan hệ liên môn (hợp lệ nếu là môn độc lập/tự chọn).
                </p>
              )}
              <div style={{ display: 'grid', gap: 8 }}>
                {subjects.map((sub) => (
                  <div key={sub.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                    <span><code>{sub.code}</code> · {sub.name}</span>
                    {sub.graphStatus === 'published' ? (
                      <Link className="btn btn-outline sm" to={`${base}/subjects/${sub.id}`}>
                        Xem đồ thị v{sub.publishedCourseGraph?.releaseNo ?? 1}
                      </Link>
                    ) : (
                      <span className="pill-badge">{sub.graphStatus === 'draft' ? 'Nháp' : 'Chưa có'}</span>
                    )}
                  </div>
                ))}
              </div>
            </section>

            <section className="admin-card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                <h2>Cầu nối liên môn (<code>RELATED_TO</code>)</h2>
                <button type="button" className="btn btn-outline sm" disabled={!editable || busy} onClick={() => void handleSuggestBridges()}>
                  <Sparkles size={13} /> Đề xuất từ LO/Nội dung
                </button>
              </div>
              {programBridges.length === 0 ? <p className="muted">Chưa có cầu nối liên môn nào cho khung này.</p> : (
                <div style={{ display: 'grid', gap: 10 }}>
                  {programBridges.map((bridge) => (
                    <article key={bridge.id} className="proposal-card">
                      <div className="cross-course-grid">
                        <div className="proposal-evidence">
                          <strong><code>{codeMap.get(bridge.fromCourseId)}</code></strong>
                          <p className="muted-s">{bridge.fromConcept}</p>
                        </div>
                        <div className="proposal-evidence">
                          <strong><code>{codeMap.get(bridge.toCourseId)}</code></strong>
                          <p className="muted-s">{bridge.toConcept}</p>
                        </div>
                      </div>
                      <p className="muted-s" style={{ marginTop: 6 }}>{bridge.evidence}</p>
                      <div className="proposal-actions" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
                        <span className={`pill-badge ${bridge.status === 'approved' ? 'green' : bridge.status === 'rejected' ? 'red' : 'amber'}`}>
                          {bridge.status === 'approved' ? 'Đã duyệt' : bridge.status === 'rejected' ? 'Từ chối' : 'Chờ rà soát'}
                        </span>
                        <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                          {editable && bridge.status === 'pending' && (
                            <>
                              <button type="button" className="btn btn-accept sm" onClick={() => void runAction(() => mutate({ type: 'bridgeReview', bridgeId: bridge.id, status: 'approved' }), 3)}>Chấp nhận</button>
                              <button type="button" className="btn btn-reject sm" onClick={() => void runAction(() => mutate({ type: 'bridgeReview', bridgeId: bridge.id, status: 'rejected' }), 3)}>Từ chối</button>
                            </>
                          )}
                          {editable && bridge.status !== 'approved' && (
                            <button
                              type="button"
                              className="btn btn-reject sm"
                              aria-label="Xóa cầu nối"
                              onClick={async () => {
                                if (!(await dialog.confirm('Xóa cầu nối liên môn này?'))) return;
                                await runAction(() => mutate({ type: 'bridgeDelete', bridgeId: bridge.id }), 3);
                              }}
                            >
                              <Trash2 size={12} /> Xóa
                            </button>
                          )}
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>
          </div>
        </section>
      )}

      {/* K4: Doi soat & Chuyen Phong Dao tao xem xet */}
      {step === 4 && (
        <section style={{ display: 'grid', gap: 14, marginTop: 14 }}>
          <section className="attendance-summary">
            <div><span>Học phần</span><strong>{subjects.length}</strong></div>
            <div><span>Quan hệ Tầng 1</span><strong>{version.relations.length}</strong></div>
            <div><span>Đã nối đồ thị Tầng 2</span><strong>{linkedPublishedCount}/{subjects.length}</strong></div>
            <div><span>Kiểm tra DAG</span><strong>{validation.errors.length === 0 ? 'Hợp lệ' : 'Có lỗi'}</strong></div>
          </section>

          <section className="admin-card">
            <h2>So sánh khác biệt (Diff) {previousPublished ? `với ${previousPublished.revision}` : '(Bản nháp đầu tiên)'}</h2>
            {diffItems.length === 0 ? <p className="muted">Không có thay đổi so với bản phát hành trước.</p> : (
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

          <section className="admin-card">
            <h2>Chuyển Phòng Đào tạo xem xét (<code>UC-DT-02</code> → <code>UC-DT-03</code>)</h2>
            <label className="field">
              <span>Ghi chú gửi Phòng Đào tạo</span>
              <textarea rows={3} value={submissionNote} onChange={(e) => setSubmissionNote(e.target.value)} disabled={!editable || busy} placeholder="Tóm tắt các thay đổi chính..." />
            </label>
            <div style={{ marginTop: 10, display: 'flex', alignItems: 'center', gap: 10 }}>
              <button
                type="button"
                className="btn btn-primary"
                disabled={!editable || busy || validation.errors.length > 0}
                onClick={() => void handleSubmitDraft()}
              >
                <CheckCircle2 size={15} /> Chuyển Phòng Đào tạo xem xét
              </button>
              {validation.errors.length > 0 && <span className="form-error">{validation.errors[0]}</span>}
            </div>
          </section>
        </section>
      )}

      {/* Sticky Footer */}
      <footer className="review-sticky-bar">
        <button
          type="button"
          className="btn btn-outline"
          disabled={step === 1}
          onClick={() => setStep((s) => Math.max(1, s - 1) as WizardStep)}
        >
          ← Quay lại
        </button>
        <div style={{ display: 'flex', gap: 8 }}>
          <Link className="btn btn-outline" to={`${base}/master-graph/versions/${version.id}`}>Xem chi tiết bản nháp</Link>
          {step === 1 && (
            <button type="button" className="btn btn-primary" disabled={busy} onClick={handleConfirmStep}>
              {editable ? 'Xác nhận khung & sang K2 →' : 'Sang K2 →'}
            </button>
          )}
          {step === 2 && (
            <button type="button" className="btn btn-primary" disabled={busy} onClick={handleConfirmStep}>
              {editable ? 'Xác nhận quan hệ & sang K3 →' : 'Sang K3 →'}
            </button>
          )}
          {step === 3 && (
            <button type="button" className="btn btn-primary" disabled={busy} onClick={handleConfirmStep}>
              {editable ? 'Xác nhận ghép nối & sang K4 →' : 'Sang K4 →'}
            </button>
          )}
        </div>
      </footer>
    </main>
  );
}
