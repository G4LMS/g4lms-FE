import {
  AlertTriangle,
  ArrowLeftRight,
  Check,
  CheckCircle2,
  ChevronRight,
  Eye,
  FileText,
  GitBranch,
  Link2,
  Lock,
  Maximize2,
  Minimize2,
  PanelLeft,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import type { KnowledgeGraphData } from '../../types';
import { useDialog } from '../common/DialogProvider';
import { KnowledgeGraphCanvas } from '../graph/KnowledgeGraphCanvas';
import {
  diffProgramVersions,
  findSemesterConflicts,
  relationCodes,
  relationLabels,
  statusLabels,
  toProgramGraph,
  validateRelationsDetailed,
  type Relation,
  type RelationKind,
  type Subject,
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
  excerpt: string;
  status: 'pending' | 'accepted' | 'rejected';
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

type WizardPersistedState = {
  maxUnlockedStep: WizardStep;
  staleFromStep: WizardStep | null;
};

const RELATION_KIND_LIST: RelationKind[] = ['prerequisite', 'corequisite', 'supporting'];

export function ProgramGraphWizardPage() {
  const { base, catalog, mutate } = useAcademicWorkspace();
  const dialog = useDialog();
  const { versionId = '' } = useParams();
  const [params] = useSearchParams();

  const version = catalog?.versions.find((item) => item.id === versionId);
  const stateKey = `g4lms.faculty.wizard.v2.${versionId}`;

  const [wizardState, setWizardState] = useState<WizardPersistedState>(() => {
    try {
      const raw = localStorage.getItem(stateKey);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<WizardPersistedState>;
        const maxS = Math.min(4, Math.max(1, Number(parsed.maxUnlockedStep) || 1)) as WizardStep;
        return {
          maxUnlockedStep: maxS,
          staleFromStep: parsed.staleFromStep ?? null,
        };
      }
    } catch {
      // ignore storage errors
    }
    return { maxUnlockedStep: 1, staleFromStep: null };
  });

  // Reset local wizard state when switching between cohorts (e.g. 2023 vs 2026 vs 2027)
  useEffect(() => {
    try {
      const raw = localStorage.getItem(stateKey);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<WizardPersistedState>;
        setWizardState({
          maxUnlockedStep: Math.min(4, Math.max(1, Number(parsed.maxUnlockedStep) || 1)) as WizardStep,
          staleFromStep: parsed.staleFromStep ?? null,
        });
      } else {
        setWizardState({ maxUnlockedStep: 1, staleFromStep: null });
      }
    } catch {
      setWizardState({ maxUnlockedStep: 1, staleFromStep: null });
    }
    setSelectedSubjectId(null);
    setSelectedRelationId(null);
    setExtractedCourses([]);
    setProposals([]);
    setError('');
    setNotice('');
  }, [stateKey]);

  const maxUnlockedStep: WizardStep = version?.status === 'published' ? 4 : wizardState.maxUnlockedStep;

  const [step, setStep] = useState<WizardStep>(() => {
    const req = Number(params.get('step'));
    if (req >= 1 && req <= 4) return Math.min(req, maxUnlockedStep) as WizardStep;
    return 1;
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

  // Layout controls matching Teacher D1-D4
  const [isExpanded, setIsExpanded] = useState(false);
  const [railCollapsed, setRailCollapsed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  // Filters & search on canvas
  const [searchQuery, setSearchQuery] = useState('');
  const [semesterFilter, setSemesterFilter] = useState<string>('all');
  const [relationFilter, setRelationFilter] = useState<'all' | RelationKind>('all');
  const [focusRequest, setFocusRequest] = useState<{ id: string; nonce: number } | null>(null);
  const [highlightCycle, setHighlightCycle] = useState(true);

  // Selection for right Inspector Drawer
  const [selectedSubjectId, setSelectedSubjectId] = useState<string | null>(null);
  const [selectedRelationId, setSelectedRelationId] = useState<string | null>(null);

  // K1: PDF extraction with progress & retry (TODO(BE-CONTRACT): UC-DT-01 extraction endpoint)
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [pdfJobState, setPdfJobState] = useState<'idle' | 'running' | 'done' | 'error'>('idle');
  const [pdfProgress, setPdfProgress] = useState(0);
  const [extractedCourses, setExtractedCourses] = useState<ExtractedCourseDraft[]>([]);

  // K2: AI relation proposals
  const [proposals, setProposals] = useState<RelationProposal[]>([]);

  // Modals: Add/Edit Subject, Pick Existing Subject, Connect Relation, Publish Note
  const [subjectModal, setSubjectModal] = useState<{ open: boolean; editing?: Subject; mode: 'create' | 'pick' }>({
    open: false,
    mode: 'create',
  });
  const [subCode, setSubCode] = useState('');
  const [subName, setSubName] = useState('');
  const [subCredits, setSubCredits] = useState(3);
  const [subSemester, setSubSemester] = useState(1);
  const [subDeptId, setSubDeptId] = useState('');
  const [subBlock, setSubBlock] = useState('Chuyên ngành');
  const [pickedSubjectIds, setPickedSubjectIds] = useState<Set<string>>(new Set());

  const [connectModalOpen, setConnectModalOpen] = useState(false);
  const [connFrom, setConnFrom] = useState('');
  const [connTo, setConnTo] = useState('');
  const [connKind, setConnKind] = useState<RelationKind>('prerequisite');
  const [publishNote, setPublishNote] = useState(version?.submissionNote ?? '');

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isExpanded) setIsExpanded(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isExpanded]);

  if (!catalog) {
    return (
      <main className="dashboard-section">
        <h1>Biên tập đồ thị chương trình (K1–K4)</h1>
        <AcademicUnavailable resource="Đồ thị chương trình" />
      </main>
    );
  }
  if (!version) return <AcademicNotFound />;

  const major = catalog.majors.find((m) => m.id === version.program.majorId);
  const subjectIdSet = useMemo(
    () => new Set(version.program.departments.flatMap((d) => d.subjectIds)),
    [version.program.departments],
  );
  const subjects = useMemo(
    () => catalog.subjects.filter((s) => subjectIdSet.has(s.id)),
    [catalog.subjects, subjectIdSet],
  );
  const catalogAvailableSubjects = useMemo(
    () => catalog.subjects.filter((s) => !s.archived && !subjectIdSet.has(s.id)),
    [catalog.subjects, subjectIdSet],
  );
  const codeMap = useMemo(() => new Map(subjects.map((s) => [s.id, s.code])), [subjects]);
  const subjectById = useMemo(() => new Map(subjects.map((s) => [s.id, s])), [subjects]);

  const editable = version.status !== 'published';
  const validation = useMemo(
    () => validateRelationsDetailed(subjects.map((s) => s.id), version.relations),
    [subjects, version.relations],
  );
  const semesterConflicts = useMemo(
    () => findSemesterConflicts(version.relations, version.program.plannedSemesters, codeMap),
    [version.relations, version.program.plannedSemesters, codeMap],
  );

  // Isolated subjects & unscheduled subjects (K3 warnings)
  const isolatedSubjects = useMemo(() => {
    const connected = new Set<string>();
    version.relations.forEach((r) => {
      connected.add(r.from);
      connected.add(r.to);
    });
    return subjects.filter((s) => !connected.has(s.id));
  }, [subjects, version.relations]);

  const unscheduledSubjects = useMemo(
    () => subjects.filter((s) => !version.program.plannedSemesters?.[s.id]),
    [subjects, version.program.plannedSemesters],
  );

  const cycleGraphNodeIds = highlightCycle ? validation.cyclePath.map((id) => `subject:${id}`) : [];

  const previousPublished = useMemo(
    () => catalog.versions.find((v) => v.program.id === version.program.id && v.status === 'published' && v.id !== version.id),
    [catalog.versions, version.program.id, version.id],
  );
  const diffItems = useMemo(
    () => diffProgramVersions(version, previousPublished, subjects),
    [version, previousPublished, subjects],
  );

  // Filtered graph for D3 canvas
  const filteredSubjects = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return subjects.filter((s) => {
      if (semesterFilter !== 'all') {
        const sem = version.program.plannedSemesters?.[s.id];
        if (String(sem ?? '') !== semesterFilter) return false;
      }
      if (q && !`${s.code} ${s.name}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [subjects, semesterFilter, searchQuery, version.program.plannedSemesters]);

  const filteredRelations = useMemo(() => {
    const visibleIds = new Set(filteredSubjects.map((s) => s.id));
    return version.relations.filter((r) => {
      if (!visibleIds.has(r.from) || !visibleIds.has(r.to)) return false;
      if (relationFilter !== 'all' && r.kind !== relationFilter) return false;
      return true;
    });
  }, [version.relations, filteredSubjects, relationFilter]);

  const graphData: KnowledgeGraphData = useMemo(() => {
    if (!major) return { nodes: [], edges: [] };
    const filteredProgram = {
      ...version.program,
      departments: version.program.departments.map((d) => ({
        ...d,
        subjectIds: d.subjectIds.filter((id) => filteredSubjects.some((s) => s.id === id)),
      })),
    };
    const rels = step === 1 ? [] : filteredRelations;
    return toProgramGraph(major, filteredProgram, filteredSubjects, rels);
  }, [major, version.program, filteredSubjects, filteredRelations, step]);

  const selectedSubject = selectedSubjectId ? subjectById.get(selectedSubjectId) ?? null : null;
  const selectedRelation = selectedRelationId ? version.relations.find((r) => r.id === selectedRelationId) ?? null : null;

  const totalCredits = useMemo(() => subjects.reduce((sum, s) => sum + (s.credits || 0), 0), [subjects]);
  const relationCounts = useMemo(
    () => ({
      prerequisite: version.relations.filter((r) => r.kind === 'prerequisite').length,
      corequisite: version.relations.filter((r) => r.kind === 'corequisite').length,
      supporting: version.relations.filter((r) => r.kind === 'supporting').length,
    }),
    [version.relations],
  );

  const runAction = async (fn: () => Promise<void>, modifiedStep?: WizardStep) => {
    if (!editable) {
      setError('Phiên bản đã phát hành chính thức (chỉ đọc bất biến theo NFR09).');
      return;
    }
    if (modifiedStep && modifiedStep < maxUnlockedStep) {
      const ok = await dialog.confirm(
        `Chỉnh sửa ở bước K${modifiedStep} sẽ ảnh hưởng đến các bước K${modifiedStep + 1}–K4. Bạn cần xác nhận tuần tự lại trước khi phát hành. Tiếp tục?`,
      );
      if (!ok) return;
      setWizardState({ maxUnlockedStep: modifiedStep, staleFromStep: (modifiedStep + 1) as WizardStep });
    }
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await fn();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Thao tác chưa thành công.');
    } finally {
      setBusy(false);
    }
  };

  // K1: Simulated PDF extraction with progress & retry (TODO(BE-CONTRACT))
  const handleExtractPdf = () => {
    if (!pdfFile) return;
    setPdfJobState('running');
    setPdfProgress(30);
    setError('');
    window.setTimeout(() => setPdfProgress(75), 220);
    window.setTimeout(() => {
      setPdfProgress(100);
      setPdfJobState('done');
      const yearNum = version.program.cohort.slice(-2) || '27';
      setExtractedCourses([
        {
          id: `ext-${yearNum}-1`,
          code: `CO4${yearNum}1`,
          name: 'Học máy ứng dụng',
          credits: 3,
          plannedSemester: 5,
          sourcePage: 4,
          excerpt: `Bảng khung chương trình Khóa ${version.program.cohort} — Môn chuyên ngành bắt buộc.`,
          status: 'pending',
        },
        {
          id: `ext-${yearNum}-2`,
          code: `CO4${yearNum}2`,
          name: 'Hệ thống phân tán & Đám mây',
          credits: 3,
          plannedSemester: 6,
          sourcePage: 7,
          excerpt: `Khối kiến thức chuyên ngành sâu — Học kỳ 6 (3 tín chỉ).`,
          status: 'pending',
        },
      ]);
      setNotice(`Đã trích xuất 2 đề xuất học phần từ tệp ${pdfFile.name}.`);
    }, 520);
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
      setExtractedCourses((prev) => prev.map((x) => (x.id === item.id ? { ...x, status: 'accepted' } : x)));
      setNotice(`Đã chấp nhận thêm ${item.code} · ${item.name} vào khung Khóa ${version.program.cohort}.`);
    }, 1);
  };

  const handleAcceptAllExtracted = async () => {
    const pending = extractedCourses.filter((x) => x.status === 'pending');
    if (!pending.length) return;
    await runAction(async () => {
      for (const item of pending) {
        await mutate({
          type: 'subject',
          code: item.code,
          name: item.name,
          credits: item.credits,
          addToProgramId: version.program.id,
          departmentId: version.program.departments[0]?.id,
          plannedSemester: item.plannedSemester,
        });
      }
      setExtractedCourses((prev) => prev.map((x) => (x.status === 'pending' ? { ...x, status: 'accepted' } : x)));
      setNotice(`Đã chấp nhận hàng loạt ${pending.length} học phần vào khung.`);
    }, 1);
  };

  // Subject Modal handlers (Create / Edit / Pick from Catalog)
  const openAddSubjectModal = (mode: 'create' | 'pick' = 'create') => {
    setSubjectModal({ open: true, mode });
    setSubCode('');
    setSubName('');
    setSubCredits(3);
    setSubSemester(1);
    setSubDeptId(version.program.departments[0]?.id ?? '');
    setSubBlock('Chuyên ngành');
    setPickedSubjectIds(new Set());
  };

  const openEditSubjectModal = (sub: Subject) => {
    const dept = version.program.departments.find((d) => d.subjectIds.includes(sub.id));
    setSubjectModal({ open: true, editing: sub, mode: 'create' });
    setSubCode(sub.code);
    setSubName(sub.name);
    setSubCredits(sub.credits);
    setSubSemester(version.program.plannedSemesters?.[sub.id] ?? 1);
    setSubDeptId(dept?.id ?? version.program.departments[0]?.id ?? '');
    setSubBlock(sub.knowledgeBlock ?? 'Chuyên ngành');
  };

  const handleSubmitSubjectModal = async (e: FormEvent) => {
    e.preventDefault();
    if (subjectModal.mode === 'pick') {
      if (pickedSubjectIds.size === 0) {
        setError('Vui lòng chọn ít nhất 1 học phần từ Danh mục học phần.');
        return;
      }
      const targetDept = subDeptId || version.program.departments[0]?.id;
      if (!targetDept) return;
      await runAction(async () => {
        for (const sid of pickedSubjectIds) {
          await mutate({
            type: 'programAddSubject',
            programId: version.program.id,
            subjectId: sid,
            departmentId: targetDept,
            plannedSemester: subSemester,
          });
        }
        setSubjectModal({ open: false, mode: 'create' });
        setNotice(`Đã thêm ${pickedSubjectIds.size} học phần từ Danh mục vào khung.`);
      }, 1);
      return;
    }

    const cleanCode = subCode.trim().toUpperCase();
    const cleanName = subName.trim();
    if (!cleanCode || !cleanName) return;
    if (!subjectModal.editing && subjects.some((s) => s.code.toUpperCase() === cleanCode)) {
      setError(`Mã học phần ${cleanCode} đã tồn tại trong khung Khóa ${version.program.cohort}.`);
      return;
    }
    await runAction(async () => {
      await mutate({
        type: 'subject',
        id: subjectModal.editing?.id,
        code: cleanCode,
        name: cleanName,
        credits: Math.max(1, Number(subCredits) || 3),
        knowledgeBlock: subBlock.trim() || undefined,
        addToProgramId: subjectModal.editing ? undefined : version.program.id,
        departmentId: subDeptId || version.program.departments[0]?.id,
        plannedSemester: Math.max(1, Number(subSemester) || 1),
      });
      if (subjectModal.editing) {
        await mutate({
          type: 'programSetSemester',
          programId: version.program.id,
          subjectId: subjectModal.editing.id,
          semester: Math.max(1, Number(subSemester) || 1),
        });
        if (subDeptId) {
          await mutate({
            type: 'group',
            programId: version.program.id,
            subjectId: subjectModal.editing.id,
            departmentId: subDeptId,
          });
        }
      }
      setSubjectModal({ open: false, mode: 'create' });
      setNotice(subjectModal.editing ? `Đã cập nhật học phần ${cleanCode}.` : `Đã thêm học phần ${cleanCode} vào khung.`);
    }, 1);
  };

  const handleRemoveSubject = async (sub: Subject) => {
    const affectedRels = version.relations.filter((r) => r.from === sub.id || r.to === sub.id).length;
    const msg = affectedRels > 0
      ? `Gỡ học phần "${sub.code} · ${sub.name}" khỏi khung Khóa ${version.program.cohort}? ${affectedRels} quan hệ liên môn gắn với môn này cũng sẽ bị gỡ.`
      : `Gỡ học phần "${sub.code} · ${sub.name}" khỏi khung Khóa ${version.program.cohort}?`;
    if (!(await dialog.confirm(msg))) return;
    await runAction(async () => {
      await mutate({ type: 'programRemoveSubject', programId: version.program.id, subjectId: sub.id });
      if (selectedSubjectId === sub.id) setSelectedSubjectId(null);
      setNotice(`Đã gỡ học phần ${sub.code} khỏi khung.`);
    }, 1);
  };

  // K2 / K3: Relation CRUD (Add, Change Kind, Reverse, Delete) + AI Proposals
  const openConnectModal = (prefillFrom?: string) => {
    setConnFrom(prefillFrom ?? selectedSubjectId ?? subjects[0]?.id ?? '');
    setConnTo('');
    setConnKind('prerequisite');
    setConnectModalOpen(true);
  };

  const applyRelationsUpdate = async (nextRelations: Relation[], successMsg: string, stepSource: WizardStep = 2) => {
    const check = validateRelationsDetailed(subjects.map((s) => s.id), nextRelations);
    if (check.errors.length) {
      setError(
        check.cyclePath.length
          ? `Phát hiện chu trình tiên quyết bắt buộc (TQ): ${check.cyclePath.map((id) => codeMap.get(id) ?? id).join(' → ')}`
          : check.errors[0],
      );
      return false;
    }
    await runAction(async () => {
      await mutate({
        type: 'relations',
        versionId: version.id,
        revision: version.revision,
        relations: nextRelations,
        prerequisiteRules: version.prerequisiteRules,
      });
      setNotice(successMsg);
    }, stepSource);
    return true;
  };

  const handleConnectSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!connFrom || !connTo) return;
    if (connFrom === connTo) {
      setError('Không thể tự nối một học phần với chính nó.');
      return;
    }
    const newRel: Relation = { id: `rel-${crypto.randomUUID().slice(0, 8)}`, from: connFrom, to: connTo, kind: connKind };
    const ok = await applyRelationsUpdate(
      [...version.relations, newRel],
      `Đã nối quan hệ ${codeMap.get(connFrom)} → ${codeMap.get(connTo)} (${relationLabels[connKind]}).`,
      step === 3 ? 3 : 2,
    );
    if (ok) {
      setConnectModalOpen(false);
      setSelectedRelationId(newRel.id);
      setSelectedSubjectId(null);
    }
  };

  const handleChangeRelationKind = async (rel: Relation, nextKind: RelationKind) => {
    if (rel.kind === nextKind) return;
    const next = version.relations.map((r) => (r.id === rel.id ? { ...r, kind: nextKind } : r));
    await applyRelationsUpdate(next, `Đã đổi loại quan hệ sang ${relationLabels[nextKind]}.`, step === 3 ? 3 : 2);
  };

  const handleReverseRelation = async (rel: Relation) => {
    const next = version.relations.map((r) => (r.id === rel.id ? { ...r, from: r.to, to: r.from } : r));
    await applyRelationsUpdate(
      next,
      `Đã đảo chiều quan hệ thành ${codeMap.get(rel.to)} → ${codeMap.get(rel.from)}.`,
      step === 3 ? 3 : 2,
    );
  };

  const handleDeleteRelation = async (rel: Relation) => {
    if (!(await dialog.confirm(`Xóa quan hệ ${codeMap.get(rel.from)} → ${codeMap.get(rel.to)} (${relationLabels[rel.kind]})?`))) return;
    const next = version.relations.filter((r) => r.id !== rel.id);
    await applyRelationsUpdate(next, 'Đã xóa quan hệ liên môn.', step === 3 ? 3 : 2);
    if (selectedRelationId === rel.id) setSelectedRelationId(null);
  };

  const handleGenerateRelationProposals = () => {
    const sorted = [...subjects].sort(
      (a, b) => (version.program.plannedSemesters?.[a.id] ?? 1) - (version.program.plannedSemesters?.[b.id] ?? 1),
    );
    const existingKeys = new Set(version.relations.map((r) => `${r.from}->${r.to}`));
    const generated: RelationProposal[] = [];
    for (let i = 0; i < sorted.length - 1; i++) {
      const fromSub = sorted[i];
      const toSub = sorted[i + 1];
      const semA = version.program.plannedSemesters?.[fromSub.id] ?? 1;
      const semB = version.program.plannedSemesters?.[toSub.id] ?? 1;
      if (existingKeys.has(`${fromSub.id}->${toSub.id}`)) continue;
      const kind: RelationKind = semA < semB ? 'prerequisite' : semA === semB ? 'corequisite' : 'supporting';
      generated.push({
        id: `prop-${fromSub.id}-${toSub.id}`,
        from: fromSub.id,
        to: toSub.id,
        kind,
        evidence: `${fromSub.code} (HK${semA}) → ${toSub.code} (HK${semB}) theo trình tự khung chương trình Khóa ${version.program.cohort}.`,
        sourcePage: 5 + i,
        status: 'pending',
      });
      if (generated.length >= 4) break;
    }
    setProposals(generated);
    setNotice(generated.length ? `Đã đề xuất ${generated.length} quan hệ liên môn.` : 'Không có đề xuất quan hệ mới.');
  };

  const handleAcceptProposal = async (prop: RelationProposal) => {
    const newRel: Relation = { id: `rel-${crypto.randomUUID().slice(0, 8)}`, from: prop.from, to: prop.to, kind: prop.kind };
    const ok = await applyRelationsUpdate(
      [...version.relations, newRel],
      `Đã chấp nhận quan hệ ${codeMap.get(prop.from)} → ${codeMap.get(prop.to)}.`,
      2,
    );
    if (ok) {
      setProposals((prev) => prev.map((p) => (p.id === prop.id ? { ...p, status: 'accepted' } : p)));
    }
  };

  const handleAcceptAllProposals = async () => {
    const pending = proposals.filter((p) => p.status === 'pending');
    if (!pending.length) return;
    const added: Relation[] = pending.map((p) => ({
      id: `rel-${crypto.randomUUID().slice(0, 8)}`,
      from: p.from,
      to: p.to,
      kind: p.kind,
    }));
    const ok = await applyRelationsUpdate(
      [...version.relations, ...added],
      `Đã chấp nhận hàng loạt ${added.length} quan hệ liên môn.`,
      2,
    );
    if (ok) {
      setProposals((prev) => prev.map((p) => (p.status === 'pending' ? { ...p, status: 'accepted' } : p)));
    }
  };

  // Sequential step confirmation K1 -> K2 -> K3 -> K4
  const handleConfirmStep = () => {
    setError('');
    setNotice('');
    if (step === 1) {
      if (subjects.length === 0) {
        setError('Khung chương trình cần có ít nhất 1 học phần trước khi sang K2.');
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
      if (validation.errors.length > 0) {
        setError('Cần xử lý hết lỗi chặn (chu trình Tiên quyết / cạnh trùng) trước khi sang K4.');
        return;
      }
      setWizardState({ maxUnlockedStep: 4, staleFromStep: null });
      setStep(4);
    }
  };

  // K4: Direct Faculty Publish (UC-DT-03, NFR08, NFR09)
  const handlePublish = async () => {
    if (validation.errors.length > 0) {
      setError(validation.errors[0]);
      return;
    }
    if (wizardState.staleFromStep != null) {
      setError('Bản nháp đã bị sửa sau lần kiểm duyệt cuối — vui lòng xác nhận lại tại K3 trước khi phát hành (UC-DT-03 2a).');
      return;
    }
    const ok = await dialog.confirm(
      `Sau khi phát hành, khung chương trình ${version.program.name} (Khóa ${version.program.cohort}) sẽ chuyển sang trạng thái bất biến (chỉ đọc). Xác nhận phát hành chính thức?`,
    );
    if (!ok) return;
    await runAction(async () => {
      await mutate({
        type: 'publish',
        versionId: version.id,
        revision: version.revision,
        fingerprint: version.fingerprint,
      });
      setNotice(`Đã phát hành chính thức đồ thị chương trình Khóa ${version.program.cohort} (bất biến · UC-DT-03).`);
    });
  };

  const isGraphStep = step === 1 || step === 2 || step === 3;
  const semestersList = useMemo(
    () =>
      [...new Set(subjects.map((s) => version.program.plannedSemesters?.[s.id]).filter((n): n is number => Boolean(n)))].sort(
        (a, b) => a - b,
      ),
    [subjects, version.program.plannedSemesters],
  );

  const stepsMeta = [
    {
      num: 1 as WizardStep,
      title: 'K1. Khởi tạo môn học',
      sub: `${subjects.length} môn · ${totalCredits} TC`,
      done: maxUnlockedStep > 1 && subjects.length > 0,
      locked: false,
      lockTip: '',
      stale: false,
    },
    {
      num: 2 as WizardStep,
      title: 'K2. Nối quan hệ các môn học',
      sub: `${version.relations.length} quan hệ`,
      done: maxUnlockedStep > 2 && validation.errors.length === 0,
      locked: maxUnlockedStep < 2,
      lockTip: 'Xác nhận môn học ở bước K1 trước.',
      stale: wizardState.staleFromStep != null && wizardState.staleFromStep <= 2,
    },
    {
      num: 3 as WizardStep,
      title: 'K3. Kiểm duyệt lại đồ thị tổng thể',
      sub: validation.errors.length > 0 ? `${validation.errors.length} lỗi chặn` : `${isolatedSubjects.length} cảnh báo`,
      done: maxUnlockedStep > 3 && validation.errors.length === 0,
      locked: maxUnlockedStep < 3,
      lockTip: 'Xác nhận quan hệ ở bước K2 trước.',
      stale: wizardState.staleFromStep != null && wizardState.staleFromStep <= 3,
    },
    {
      num: 4 as WizardStep,
      title: 'K4. Phát hành',
      sub: version.status === 'published' ? 'Đã phát hành' : 'Chốt bất biến',
      done: version.status === 'published',
      locked: maxUnlockedStep < 4,
      lockTip: 'Hoàn tất kiểm duyệt tại K3 trước khi phát hành.',
      stale: false,
    },
  ];

  return (
    <div className={`wizard-shell${isGraphStep ? ' is-graph-step' : ''}${isExpanded ? ' is-expanded' : ''}`}>
      {/* Context Bar */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 8 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <Link className="btn btn-outline sm" to={`${base}/master-graph/versions/${version.id}`}>← Xem đồ thị</Link>
          <strong style={{ fontSize: 15 }}>
            {major?.name ?? 'Ngành'} · {version.program.name} · Khóa {version.program.cohort}
          </strong>
          <span className={`pill-badge ${version.status === 'published' ? 'green' : ''}`}>
            {version.status === 'published' ? <><Lock size={11} /> Đã phát hành · Đã khóa</> : statusLabels[version.status]}
          </span>
        </div>
      </div>

      {/* Compact Horizontal Stepper (exact Teacher D1-D4 structure) */}
      <div className="wizard-stepper-compact">
        <div className="wizard-stepper-track">
          {stepsMeta.map((item, idx) => (
            <div key={item.num} className="wizard-step-slot compact">
              <button
                type="button"
                disabled={item.locked && step !== item.num}
                title={item.locked ? item.lockTip : item.title}
                onClick={() => {
                  if (item.locked && step !== item.num) return;
                  setStep(item.num);
                }}
                className={`wizard-step-btn compact${step === item.num ? ' active' : ''}${item.done ? ' done' : ''}${item.locked && step !== item.num ? ' locked' : ''}`}
              >
                <span className="wizard-step-num">
                  {item.done ? <Check size={12} /> : item.locked && step !== item.num ? <Lock size={11} /> : item.stale ? <AlertTriangle size={11} color="var(--orange)" /> : `K${item.num}`}
                </span>
                <span className="wizard-step-meta">
                  <b>{item.title}</b>
                  <small>{item.sub}</small>
                </span>
              </button>
              {idx < 3 && <ChevronRight size={13} className="muted-icon wizard-step-chevron" />}
            </div>
          ))}
        </div>
        <div className="wizard-stepper-tools">
          {isGraphStep && (
            <button
              type="button"
              className={`btn btn-outline sm${isExpanded ? ' on' : ''}`}
              onClick={() => setIsExpanded((v) => !v)}
              title={isExpanded ? 'Thu gọn toàn màn hình (Esc)' : 'Mở rộng đồ thị toàn màn hình'}
            >
              {isExpanded ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
              <span>{isExpanded ? 'Thu gọn' : 'Toàn màn hình'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Immutable Published Banner (NFR08 / NFR09) */}
      {version.status === 'published' && (
        <div className="wizard-banner compact" style={{ background: 'var(--green-soft)', borderColor: 'var(--green-border)', color: 'var(--green)', justifyContent: 'space-between', alignItems: 'center' }}>
          <span>
            <ShieldCheck size={14} style={{ verticalAlign: -2, marginRight: 6 }} />
            Phiên bản đã phát hành chính thức (chỉ đọc bất biến trên toàn bộ K1–K4
            {version.publishedBy ? ` · Người phát hành: ${version.publishedBy}` : ''}
            {version.publishedAt ? ` · Lúc ${version.publishedAt}` : ''}).
          </span>
        </div>
      )}

      {error && <p className="form-error" role="alert" style={{ margin: '6px 0' }}>{error}</p>}
      {notice && <p className="admin-success" role="status" style={{ margin: '6px 0' }}>{notice}</p>}

      {/* Interactive D3 Split Workspace for K1, K2, K3 (matching Teacher D1-D4) */}
      {isGraphStep && (
        <div className={`wizard-panel d3-workspace-full${railCollapsed ? ' rail-collapsed' : ''}`} style={{ minHeight: 540 }}>
          {/* Left Collapsible Rail */}
          {!railCollapsed && (
            <aside className="d3-chain-rail" style={{ overflowY: 'auto' }}>
              <div className="d3-chain-rail-head">
                <div>
                  <b>{step === 1 ? 'Khởi tạo môn học (K1)' : step === 2 ? 'Quan hệ liên môn (K2)' : 'Kiểm duyệt tổng thể (K3)'}</b>
                  <small>{subjects.length} môn · {version.relations.length} cạnh</small>
                </div>
                <button type="button" className="n4j-icon-close" onClick={() => setRailCollapsed(true)} title="Thu gọn thanh bên">
                  <PanelLeft size={14} />
                </button>
              </div>

              {/* K1 Left Rail: PDF Upload + Catalog Picker + Subject List */}
              {step === 1 && (
                <div style={{ display: 'grid', gap: 10, padding: '8px 10px' }}>
                  <div className="d3-snapshot-box">
                    <label style={{ display: 'flex', alignItems: 'center', gap: 5, fontWeight: 600 }}>
                      <FileText size={13} /> Trích xuất từ PDF CTĐT
                    </label>
                    <input
                      type="file"
                      accept=".pdf,application/pdf"
                      disabled={!editable || busy}
                      onChange={(e) => {
                        setPdfFile(e.target.files?.[0] ?? null);
                        setPdfJobState('idle');
                      }}
                    />
                    <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>
                      <button type="button" className="btn btn-primary sm" disabled={!pdfFile || !editable || busy} onClick={handleExtractPdf}>
                        <Sparkles size={12} /> {pdfJobState === 'error' ? 'Thử lại' : 'Trích xuất PDF'}
                      </button>
                      {pdfJobState === 'done' && (
                        <button type="button" className="btn btn-outline sm" onClick={handleExtractPdf}>
                          <RotateCcw size={12} /> Chạy lại
                        </button>
                      )}
                    </div>
                    {pdfJobState === 'running' && (
                      <div className="weight-progress-bar" style={{ marginTop: 6 }}>
                        <div className="weight-progress-fill" style={{ width: `${pdfProgress}%`, background: 'var(--primary)' }} />
                      </div>
                    )}
                    {extractedCourses.length > 0 && (
                      <div style={{ display: 'grid', gap: 6, marginTop: 8 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <small className="muted">Đề xuất PDF ({extractedCourses.filter((x) => x.status === 'pending').length} chờ)</small>
                          <button type="button" className="btn btn-accept sm" disabled={!editable || busy} onClick={() => void handleAcceptAllExtracted()}>
                            Duyệt tất cả
                          </button>
                        </div>
                        {extractedCourses.map((item) => (
                          <div key={item.id} className="proposal-card" style={{ padding: 8 }}>
                            <div className="proposal-head">
                              <strong style={{ fontSize: 12 }}><code>{item.code}</code> · {item.name}</strong>
                              <span className="pill-badge">Tr.{item.sourcePage}</span>
                            </div>
                            <p className="muted-s" style={{ fontSize: 11, margin: '4px 0' }}>{item.excerpt}</p>
                            <div className="proposal-actions">
                              <button
                                type="button"
                                className="btn btn-accept sm"
                                disabled={item.status !== 'pending' || !editable || busy}
                                onClick={() => void handleAcceptExtracted(item)}
                              >
                                {item.status === 'accepted' ? 'Đã thêm' : 'Chấp nhận'}
                              </button>
                              {item.status === 'pending' && (
                                <button
                                  type="button"
                                  className="btn btn-reject sm"
                                  disabled={!editable || busy}
                                  onClick={() => setExtractedCourses((prev) => prev.map((x) => (x.id === item.id ? { ...x, status: 'rejected' } : x)))}
                                >
                                  Từ chối
                                </button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div style={{ display: 'flex', gap: 6 }}>
                    <button type="button" className="btn btn-primary sm" style={{ flex: 1 }} disabled={!editable || busy} onClick={() => openAddSubjectModal('create')}>
                      <Plus size={12} /> Thêm môn học
                    </button>
                    <button type="button" className="btn btn-outline sm" style={{ flex: 1 }} disabled={!editable || busy || catalogAvailableSubjects.length === 0} onClick={() => openAddSubjectModal('pick')}>
                      Từ Danh mục ({catalogAvailableSubjects.length})
                    </button>
                  </div>

                  <div style={{ display: 'grid', gap: 6 }}>
                    <small className="muted" style={{ fontWeight: 600 }}>Môn trong khung ({subjects.length})</small>
                    {subjects.map((sub) => {
                      const active = selectedSubjectId === sub.id;
                      const sem = version.program.plannedSemesters?.[sub.id];
                      return (
                        <button
                          key={sub.id}
                          type="button"
                          className={`proposal-card${active ? ' active' : ''}`}
                          style={{
                            textAlign: 'left',
                            padding: '8px 10px',
                            cursor: 'pointer',
                            borderColor: active ? 'var(--primary)' : undefined,
                            background: active ? 'var(--primary-soft)' : '#fff',
                          }}
                          onClick={() => {
                            setSelectedSubjectId(sub.id);
                            setSelectedRelationId(null);
                            setFocusRequest({ id: `subject:${sub.id}`, nonce: Date.now() });
                          }}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6 }}>
                            <strong style={{ fontSize: 12.5 }}><code>{sub.code}</code> · {sub.name}</strong>
                            <span className="pill-badge">{sem ? `HK${sem}` : 'Chưa HK'}</span>
                          </div>
                          <small className="muted">{sub.credits} TC</small>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* K2 Left Rail: AI Relation Proposals + Active Relations List */}
              {step === 2 && (
                <div style={{ display: 'grid', gap: 10, padding: '8px 10px' }}>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button type="button" className="btn btn-primary sm" style={{ flex: 1 }} disabled={!editable || busy} onClick={() => openConnectModal()}>
                      <Link2 size={12} /> Nối quan hệ
                    </button>
                    <button type="button" className="btn btn-outline sm" disabled={!editable || busy} onClick={handleGenerateRelationProposals}>
                      <Sparkles size={12} /> Gợi ý AI
                    </button>
                  </div>

                  {proposals.length > 0 && (
                    <div style={{ display: 'grid', gap: 6 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <small className="muted" style={{ fontWeight: 600 }}>Đề xuất AI ({proposals.filter((p) => p.status === 'pending').length})</small>
                        <button type="button" className="btn btn-accept sm" disabled={!editable || busy} onClick={() => void handleAcceptAllProposals()}>
                          Duyệt tất cả
                        </button>
                      </div>
                      {proposals.map((prop) => (
                        <div key={prop.id} className="proposal-card" style={{ padding: 8 }}>
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 4, fontSize: 12 }}>
                            <code>{codeMap.get(prop.from) ?? prop.from}</code>
                            <span className="pill-badge">{relationCodes[prop.kind]}</span>
                            <code>{codeMap.get(prop.to) ?? prop.to}</code>
                          </div>
                          <p className="muted-s" style={{ fontSize: 11, margin: '4px 0' }}>{prop.evidence}</p>
                          <div className="proposal-actions">
                            <button type="button" className="btn btn-accept sm" disabled={prop.status !== 'pending' || !editable || busy} onClick={() => void handleAcceptProposal(prop)}>
                              {prop.status === 'accepted' ? 'Đã nối' : 'Chấp nhận'}
                            </button>
                            {prop.status === 'pending' && (
                              <button type="button" className="btn btn-reject sm" disabled={!editable || busy} onClick={() => setProposals((prev) => prev.map((x) => (x.id === prop.id ? { ...x, status: 'rejected' } : x)))}>
                                Từ chối
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  <div style={{ display: 'grid', gap: 6 }}>
                    <small className="muted" style={{ fontWeight: 600 }}>Quan hệ đang có ({version.relations.length})</small>
                    {version.relations.length === 0 ? (
                      <p className="muted-s">Chưa có quan hệ liên môn. Bấm "+ Nối quan hệ" để bắt đầu.</p>
                    ) : (
                      version.relations.map((rel) => {
                        const active = selectedRelationId === rel.id;
                        return (
                          <button
                            key={rel.id}
                            type="button"
                            className="proposal-card"
                            style={{
                              textAlign: 'left',
                              padding: '8px 10px',
                              cursor: 'pointer',
                              borderColor: active ? 'var(--primary)' : undefined,
                              background: active ? 'var(--primary-soft)' : '#fff',
                            }}
                            onClick={() => {
                              setSelectedRelationId(rel.id);
                              setSelectedSubjectId(null);
                              setFocusRequest({ id: `subject:${rel.from}`, nonce: Date.now() });
                            }}
                          >
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, fontSize: 12 }}>
                              <span><code>{codeMap.get(rel.from)}</code> → <code>{codeMap.get(rel.to)}</code></span>
                              <span className="pill-badge">{relationCodes[rel.kind]}</span>
                            </div>
                          </button>
                        );
                      })
                    )}
                  </div>
                </div>
              )}

              {/* K3 Left Rail: Integrity Check Panel (Errors & Warnings) */}
              {step === 3 && (
                <div style={{ display: 'grid', gap: 10, padding: '8px 10px' }}>
                  <div className="proposal-card" style={{ borderColor: validation.errors.length ? 'var(--red-border)' : 'var(--green-border)', background: validation.errors.length ? 'var(--red-soft)' : 'var(--green-soft)' }}>
                    <strong style={{ display: 'flex', alignItems: 'center', gap: 6, color: validation.errors.length ? 'var(--red)' : 'var(--green)', fontSize: 12.5 }}>
                      {validation.errors.length ? <AlertTriangle size={14} /> : <CheckCircle2 size={14} />}
                      Lỗi chặn (DAG &amp; Toàn vẹn): {validation.errors.length}
                    </strong>
                    {validation.cyclePath.length > 0 && (
                      <div className="cycle-chain" style={{ marginTop: 6 }}>
                        {validation.cyclePath.map((id, idx) => (
                          <button
                            key={`${id}-${idx}`}
                            type="button"
                            className="cycle-chip"
                            onClick={() => {
                              setHighlightCycle(true);
                              setSelectedSubjectId(id);
                              setFocusRequest({ id: `subject:${id}`, nonce: Date.now() });
                            }}
                          >
                            <code>{codeMap.get(id) ?? id}</code>
                            {idx < validation.cyclePath.length - 1 ? ' → ' : ''}
                          </button>
                        ))}
                      </div>
                    )}
                    {validation.errors.length === 0 && (
                      <p className="muted-s" style={{ marginTop: 4 }}>Không có chu trình Tiên quyết (TQ), không cạnh trùng.</p>
                    )}
                  </div>

                  <div className="proposal-card" style={{ borderColor: isolatedSubjects.length || semesterConflicts.length ? 'var(--orange-border)' : 'var(--border)' }}>
                    <strong style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12.5 }}>
                      <AlertTriangle size={13} color="var(--orange)" /> Cảnh báo nên rà ({isolatedSubjects.length + unscheduledSubjects.length + semesterConflicts.length})
                    </strong>
                    {isolatedSubjects.length > 0 && (
                      <div style={{ marginTop: 6 }}>
                        <small className="muted">Môn chưa có quan hệ ({isolatedSubjects.length}):</small>
                        <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginTop: 4 }}>
                          {isolatedSubjects.map((s) => (
                            <button
                              key={s.id}
                              type="button"
                              className="btn btn-outline sm"
                              onClick={() => {
                                setSelectedSubjectId(s.id);
                                setSelectedRelationId(null);
                                setFocusRequest({ id: `subject:${s.id}`, nonce: Date.now() });
                              }}
                            >
                              {s.code}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                    {semesterConflicts.length > 0 && (
                      <div style={{ marginTop: 6 }}>
                        <small className="muted">Lệch thứ tự học kỳ ({semesterConflicts.length}):</small>
                        {semesterConflicts.map((c, idx) => (
                          <p key={idx} className="muted-s" style={{ fontSize: 11, marginTop: 2 }}>{c.message}</p>
                        ))}
                      </div>
                    )}
                    {isolatedSubjects.length === 0 && unscheduledSubjects.length === 0 && semesterConflicts.length === 0 && (
                      <p className="muted-s" style={{ marginTop: 4 }}>Tất cả học phần đã gắn kết hợp lệ.</p>
                    )}
                  </div>
                </div>
              )}
            </aside>
          )}

          {/* Center Interactive D3 Stage + 1-Row Toolbar */}
          <div className="d3-stage-wrap" style={{ display: 'flex', flexDirection: 'column', minWidth: 0, flex: 1 }}>
            <div className="admin-filter-row" style={{ padding: '8px 12px', borderBottom: '1px solid var(--border)', background: '#fff' }}>
              {railCollapsed && (
                <button type="button" className="btn btn-outline sm" onClick={() => setRailCollapsed(false)} title="Mở thanh bên">
                  <PanelLeft size={13} />
                </button>
              )}
              <button type="button" className="btn btn-primary sm" disabled={!editable || busy} onClick={() => openAddSubjectModal('create')}>
                <Plus size={13} /> Thêm môn học
              </button>
              {step !== 1 && (
                <button type="button" className="btn btn-outline sm" disabled={!editable || busy || subjects.length < 2} onClick={() => openConnectModal()}>
                  <Link2 size={13} /> Nối quan hệ
                </button>
              )}
              <div style={{ position: 'relative', display: 'inline-flex', alignItems: 'center' }}>
                <Search size={13} style={{ position: 'absolute', left: 9, color: 'var(--muted)' }} />
                <input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Tìm môn học..."
                  style={{ paddingLeft: 28, width: 160 }}
                />
              </div>
              <select aria-label="Lọc học kỳ" value={semesterFilter} onChange={(e) => setSemesterFilter(e.target.value)}>
                <option value="all">Tất cả học kỳ</option>
                {semestersList.map((sem) => <option key={sem} value={String(sem)}>HK{sem}</option>)}
              </select>
              {step !== 1 && (
                <select aria-label="Lọc loại quan hệ" value={relationFilter} onChange={(e) => setRelationFilter(e.target.value as 'all' | RelationKind)}>
                  <option value="all">Tất cả quan hệ</option>
                  {RELATION_KIND_LIST.map((k) => <option key={k} value={k}>{relationLabels[k]}</option>)}
                </select>
              )}
            </div>

            <div style={{ display: 'flex', flex: 1, minHeight: 460, position: 'relative' }}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <KnowledgeGraphCanvas
                  key={`${version.id}-${step}-${semesterFilter}-${relationFilter}`}
                  courseId={version.id}
                  data={graphData}
                  role="viewer"
                  editMode={false}
                  rightOpen={false}
                  defaultShowAll
                  focusRequest={focusRequest}
                  highlightCycleNodeIds={cycleGraphNodeIds}
                />
              </div>

              {/* Right Inspector Drawer (Subject or Relation details + direct actions) */}
              {(selectedSubject || selectedRelation) && (
                <aside style={{ width: 290, borderLeft: '1px solid var(--border)', background: '#fff', padding: 14, overflowY: 'auto', display: 'grid', gap: 10, alignContent: 'start' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <strong style={{ fontSize: 13 }}>{selectedSubject ? 'Chi tiết môn học' : 'Chi tiết quan hệ liên môn'}</strong>
                    <button type="button" className="n4j-icon-close" onClick={() => { setSelectedSubjectId(null); setSelectedRelationId(null); }} aria-label="Đóng">
                      <X size={14} />
                    </button>
                  </div>

                  {selectedSubject && (
                    <>
                      <div>
                        <code>{selectedSubject.code}</code>
                        <h3 style={{ margin: '4px 0', fontSize: 15 }}>{selectedSubject.name}</h3>
                        <p className="muted-s">
                          {selectedSubject.credits} tín chỉ · HK{version.program.plannedSemesters?.[selectedSubject.id] ?? '?'}
                          {selectedSubject.knowledgeBlock ? ` · ${selectedSubject.knowledgeBlock}` : ''}
                        </p>
                      </div>
                      <div style={{ display: 'grid', gap: 6 }}>
                        <button type="button" className="btn btn-outline sm" disabled={!editable || busy} onClick={() => openEditSubjectModal(selectedSubject)}>
                          <Pencil size={12} /> Sửa môn học
                        </button>
                        {step !== 1 && (
                          <button type="button" className="btn btn-outline sm" disabled={!editable || busy} onClick={() => openConnectModal(selectedSubject.id)}>
                            <Link2 size={12} /> Nối quan hệ từ môn này
                          </button>
                        )}
                        {selectedSubject.graphStatus === 'published' && (
                          <Link className="btn btn-outline sm" to={`${base}/subjects/${selectedSubject.id}`}>
                            <Eye size={12} /> Xem đồ thị môn (đối chiếu)
                          </Link>
                        )}
                        <button type="button" className="btn btn-reject sm" disabled={!editable || busy} onClick={() => void handleRemoveSubject(selectedSubject)}>
                          <Trash2 size={12} /> Gỡ khỏi khung
                        </button>
                      </div>
                    </>
                  )}

                  {selectedRelation && (
                    <>
                      <div className="proposal-card">
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                          <strong><code>{codeMap.get(selectedRelation.from)}</code></strong>
                          <ChevronRight size={14} />
                          <strong><code>{codeMap.get(selectedRelation.to)}</code></strong>
                        </div>
                        <p className="muted-s" style={{ marginTop: 4 }}>
                          {subjectById.get(selectedRelation.from)?.name} → {subjectById.get(selectedRelation.to)?.name}
                        </p>
                      </div>
                      <label className="field">
                        <span>Loại quan hệ (3 loại chuẩn)</span>
                        <select
                          disabled={!editable || busy}
                          value={selectedRelation.kind}
                          onChange={(e) => void handleChangeRelationKind(selectedRelation, e.target.value as RelationKind)}
                        >
                          {RELATION_KIND_LIST.map((k) => <option key={k} value={k}>{relationLabels[k]}</option>)}
                        </select>
                      </label>
                      <div style={{ display: 'grid', gap: 6 }}>
                        <button type="button" className="btn btn-outline sm" disabled={!editable || busy} onClick={() => void handleReverseRelation(selectedRelation)}>
                          <ArrowLeftRight size={12} /> Đảo chiều cạnh
                        </button>
                        <button type="button" className="btn btn-reject sm" disabled={!editable || busy} onClick={() => void handleDeleteRelation(selectedRelation)}>
                          <Trash2 size={12} /> Xóa quan hệ
                        </button>
                      </div>
                    </>
                  )}
                </aside>
              )}
            </div>
          </div>
        </div>
      )}

      {/* K4: Publish Summary (matching Teacher D4) */}
      {step === 4 && (
        <section style={{ display: 'grid', gap: 14, marginTop: 12 }}>
          <section className="attendance-summary">
            <div><span>Tổng số học phần</span><strong>{subjects.length}</strong></div>
            <div><span>Tổng số tín chỉ</span><strong>{totalCredits}</strong></div>
            <div><span>Tiên quyết / Song hành / Khuyến nghị</span><strong>{relationCounts.prerequisite} / {relationCounts.corequisite} / {relationCounts.supporting}</strong></div>
            <div><span>Môn chưa có quan hệ</span><strong>{isolatedSubjects.length}</strong></div>
          </section>

          <section className="admin-card">
            <h2 style={{ display: 'flex', alignItems: 'center', gap: 6 }}><GitBranch size={15} /> Checklist toàn vẹn trước khi phát hành</h2>
            <div style={{ display: 'grid', gap: 8, marginTop: 8 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span className={`pill-badge ${subjects.length > 0 ? 'green' : 'red'}`}>
                  {subjects.length > 0 ? <CheckCircle2 size={12} /> : <AlertTriangle size={12} />} Danh mục môn học ({subjects.length} môn)
                </span>
                <button type="button" className="btn btn-outline sm" onClick={() => setStep(1)}>Mở K1</button>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span className={`pill-badge ${validation.errors.length === 0 ? 'green' : 'red'}`}>
                  {validation.errors.length === 0 ? <CheckCircle2 size={12} /> : <AlertTriangle size={12} />} Kiểm tra DAG Tiên quyết &amp; cạnh trùng ({validation.errors.length} lỗi)
                </span>
                <button type="button" className="btn btn-outline sm" onClick={() => setStep(3)}>Mở K3</button>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span className={`pill-badge ${wizardState.staleFromStep == null ? 'green' : 'amber'}`}>
                  {wizardState.staleFromStep == null ? <CheckCircle2 size={12} /> : <AlertTriangle size={12} />} Trạng thái kiểm duyệt mới nhất
                </span>
                {wizardState.staleFromStep != null && (
                  <button type="button" className="btn btn-outline sm" onClick={() => setStep(wizardState.staleFromStep!)}>
                    Mở K{wizardState.staleFromStep}
                  </button>
                )}
              </div>
            </div>
          </section>

          {diffItems.length > 0 && (
            <section className="admin-card">
              <h2>Thay đổi chính của phiên bản</h2>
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
            </section>
          )}

          <section className="admin-card">
            <h2>Phát hành chính thức đồ thị chương trình (<code>UC-DT-03</code>)</h2>
            <p className="muted-s" style={{ marginBottom: 10 }}>
              Cán bộ Khoa kiểm tra lần cuối và trực tiếp phát hành bản chính thức bất biến cho ngành <strong>{major?.name}</strong> · <strong>Khóa {version.program.cohort}</strong>.
            </p>
            <label className="field">
              <span>Ghi chú phát hành (tùy chọn)</span>
              <textarea rows={2} value={publishNote} onChange={(e) => setPublishNote(e.target.value)} disabled={!editable || busy} placeholder="Tóm tắt các điểm chính..." />
            </label>
            <div style={{ marginTop: 10, display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn btn-primary"
                disabled={!editable || busy || validation.errors.length > 0 || wizardState.staleFromStep != null}
                onClick={() => void handlePublish()}
              >
                <ShieldCheck size={15} /> {version.status === 'published' ? 'Đã phát hành chính thức' : 'Phát hành chính thức'}
              </button>
            </div>
          </section>
        </section>
      )}

      {/* Sticky Action Footer (<= 60px, matching Teacher D1-D4) */}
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
          {step === 1 && (
            <button type="button" className="btn btn-primary" disabled={busy} onClick={handleConfirmStep}>
              {editable ? 'Xác nhận môn học & sang K2 →' : 'Mở K2 →'}
            </button>
          )}
          {step === 2 && (
            <button type="button" className="btn btn-primary" disabled={busy} onClick={handleConfirmStep}>
              {editable ? 'Xác nhận quan hệ & sang K3 →' : 'Mở K3 →'}
            </button>
          )}
          {step === 3 && (
            <button type="button" className="btn btn-primary" disabled={busy} onClick={handleConfirmStep}>
              {editable ? 'Hoàn tất kiểm duyệt & sang K4 →' : 'Mở K4 →'}
            </button>
          )}
        </div>
      </footer>

      {/* Modal: Add / Edit / Pick Subject */}
      {subjectModal.open && (
        <div className="dialog-backdrop" role="presentation" onClick={() => setSubjectModal({ open: false, mode: 'create' })}>
          <form className="dialog-card admin-modal-card" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()} onSubmit={handleSubmitSubjectModal}>
            <h2 className="dialog-title">
              {subjectModal.editing
                ? `Sửa học phần · ${subjectModal.editing.code}`
                : subjectModal.mode === 'pick'
                  ? 'Chọn học phần từ Danh mục Khoa'
                  : 'Thêm môn học vào khung'}
            </h2>
            {subjectModal.mode === 'pick' ? (
              <>
                <div className="form-grid-2">
                  <label className="field">
                    <span>Bộ môn đích</span>
                    <select value={subDeptId} onChange={(e) => setSubDeptId(e.target.value)}>
                      {version.program.departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                    </select>
                  </label>
                  <label className="field">
                    <span>Học kỳ gợi ý</span>
                    <input type="number" min={1} max={12} value={subSemester} onChange={(e) => setSubSemester(Number(e.target.value) || 1)} />
                  </label>
                </div>
                <div style={{ maxHeight: 220, overflowY: 'auto', display: 'grid', gap: 6, margin: '8px 0' }}>
                  {catalogAvailableSubjects.map((s) => (
                    <label key={s.id} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '6px 8px', border: '1px solid var(--border)', borderRadius: 6 }}>
                      <input
                        type="checkbox"
                        checked={pickedSubjectIds.has(s.id)}
                        onChange={(e) => {
                          setPickedSubjectIds((prev) => {
                            const next = new Set(prev);
                            if (e.target.checked) next.add(s.id);
                            else next.delete(s.id);
                            return next;
                          });
                        }}
                      />
                      <span><code>{s.code}</code> · {s.name} ({s.credits} TC)</span>
                    </label>
                  ))}
                </div>
              </>
            ) : (
              <>
                <div className="form-grid-2">
                  <label className="field">
                    <span>Mã môn *</span>
                    <input required value={subCode} onChange={(e) => setSubCode(e.target.value)} placeholder="VD: CO4011" />
                  </label>
                  <label className="field">
                    <span>Số tín chỉ *</span>
                    <input type="number" required min={1} max={15} value={subCredits} onChange={(e) => setSubCredits(Number(e.target.value) || 3)} />
                  </label>
                </div>
                <label className="field">
                  <span>Tên môn học *</span>
                  <input required value={subName} onChange={(e) => setSubName(e.target.value)} placeholder="VD: Hệ thống phân tán" />
                </label>
                <div className="form-grid-2">
                  <label className="field">
                    <span>Học kỳ gợi ý *</span>
                    <input type="number" required min={1} max={12} value={subSemester} onChange={(e) => setSubSemester(Number(e.target.value) || 1)} />
                  </label>
                  <label className="field">
                    <span>Bộ môn</span>
                    <select value={subDeptId} onChange={(e) => setSubDeptId(e.target.value)}>
                      {version.program.departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                    </select>
                  </label>
                </div>
                <label className="field">
                  <span>Khối kiến thức</span>
                  <input value={subBlock} onChange={(e) => setSubBlock(e.target.value)} placeholder="VD: Chuyên ngành" />
                </label>
              </>
            )}
            <div className="dialog-actions">
              <button type="button" className="btn btn-outline" onClick={() => setSubjectModal({ open: false, mode: 'create' })}>Hủy</button>
              <button type="submit" className="btn btn-primary" disabled={busy}>
                {subjectModal.editing ? 'Lưu thay đổi' : 'Thêm vào khung'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Connect Relation (3 valid types only) */}
      {connectModalOpen && (
        <div className="dialog-backdrop" role="presentation" onClick={() => setConnectModalOpen(false)}>
          <form className="dialog-card admin-modal-card" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()} onSubmit={handleConnectSubmit}>
            <h2 className="dialog-title">Nối quan hệ liên môn</h2>
            <div className="form-grid-2">
              <label className="field">
                <span>Môn nguồn *</span>
                <select required value={connFrom} onChange={(e) => setConnFrom(e.target.value)}>
                  <option value="">Chọn môn nguồn</option>
                  {subjects.map((s) => <option key={s.id} value={s.id}>{s.code} · {s.name}</option>)}
                </select>
              </label>
              <label className="field">
                <span>Môn đích *</span>
                <select required value={connTo} onChange={(e) => setConnTo(e.target.value)}>
                  <option value="">Chọn môn đích</option>
                  {subjects.map((s) => <option key={s.id} value={s.id}>{s.code} · {s.name}</option>)}
                </select>
              </label>
            </div>
            <label className="field">
              <span>Loại quan hệ (3 loại chuẩn theo 3.pdf) *</span>
              <select value={connKind} onChange={(e) => setConnKind(e.target.value as RelationKind)}>
                {RELATION_KIND_LIST.map((k) => <option key={k} value={k}>{relationLabels[k]}</option>)}
              </select>
            </label>
            <div className="dialog-actions">
              <button type="button" className="btn btn-outline" onClick={() => setConnectModalOpen(false)}>Hủy</button>
              <button type="submit" className="btn btn-primary" disabled={busy}>Nối quan hệ</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
