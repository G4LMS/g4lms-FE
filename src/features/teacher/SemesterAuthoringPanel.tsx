import { useEffect, useRef, useState } from 'react';
import { api, ApiError } from '../../api/client';
import { useDialog } from '../common/DialogProvider';
import type { CourseOutlineData, GraphCitation, WorkflowJobResponse } from '../../types';
import type {
  ChapterDisposition, CrossCourseDecisions, CrossCourseEdge, CycleRepairProposal, SyllabusRevision,
} from '../../types/semesterAuthoring';
import { ChapterDispositionEditor } from './ChapterDispositionEditor';
import { validateChapterDispositions } from './chapterDisposition';
import { OutlineScheduleEditor } from './OutlineScheduleEditor';

type Mode = 'cross' | 'cycle' | 'syllabus';

interface Props {
  mode: Mode;
  courseId: string;
  chapterId?: string;
  revision: number;
  onUpdated: () => Promise<unknown>;
}

function Citations({ evidence }: { evidence: GraphCitation[] }) {
  if (!evidence.length) return <p className="muted-s">Chưa có trích dẫn.</p>;
  return <ul>{evidence.map((entry, index) =>
    <li key={index}>{entry.slideId} · {entry.quote}</li>
  )}</ul>;
}

function readEdges(payload: CrossCourseEdge[] | { items: CrossCourseEdge[] }): CrossCourseEdge[] {
  const items = Array.isArray(payload) ? payload : payload?.items;
  if (!Array.isArray(items) || items.some((item) =>
    typeof item?.id !== 'string' || typeof item.sourceName !== 'string' || typeof item.targetName !== 'string' ||
    !Array.isArray(item.sourceEvidence) || !Array.isArray(item.targetEvidence)
  )) throw new Error('Máy chủ chưa trả đủ hai đầu cạnh và trích dẫn để duyệt.');
  return items;
}

export function SemesterAuthoringPanel({ mode, courseId, chapterId, revision, onUpdated }: Props) {
  const dialog = useDialog();
  const storageKey = `g4lms.authoring.job.${mode}.${courseId}.${chapterId ?? ''}`;
  const [jobId, setJobId] = useState(() => sessionStorage.getItem(storageKey) ?? '');
  const [job, setJob] = useState<WorkflowJobResponse>();
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [refresh, setRefresh] = useState(0);
  const [targetCourse, setTargetCourse] = useState('');
  const [targetRelease, setTargetRelease] = useState('');
  const [pairLimit, setPairLimit] = useState(32);
  const [publication, setPublication] = useState('');
  const [edges, setEdges] = useState<CrossCourseEdge[]>();
  const [publishedEdges, setPublishedEdges] = useState<CrossCourseEdge[]>();
  const [decisions, setDecisions] = useState<CrossCourseDecisions>({});
  const [proposal, setProposal] = useState<CycleRepairProposal | null>(null);
  const [cyclePath, setCyclePath] = useState<string[]>();
  const [file, setFile] = useState<File>();
  const [syllabus, setSyllabus] = useState<SyllabusRevision>();
  const [outline, setOutline] = useState<CourseOutlineData>();
  const [mapping, setMapping] = useState<SyllabusRevision['loMapping']>();
  const [chapterChanges, setChapterChanges] = useState<ChapterDisposition[]>([]);
  const jobRequest = useRef<{ signature: string; key: string }>();

  useEffect(() => {
    let live = true;
    setError('');
    async function load() {
      if (mode === 'cross') {
        const records = readEdges(await api.getCrossCourseComparisons(courseId));
        if (live) {
          setEdges(records);
          setDecisions({});
        }
      } else if (mode === 'cycle' && chapterId) {
        const result = await api.getMergeCycle(courseId, chapterId);
        if (!live) return;
        setCyclePath(result.cyclePath);
        if (result.proposal && (!result.proposal.fingerprint || !Array.isArray(result.proposal.cyclePath))) {
          throw new Error('Máy chủ chưa trả đường vòng và mã xác nhận của phương án.');
        }
        setProposal(result.proposal ?? null);
      } else if (mode === 'syllabus') {
        const result = await api.getSyllabusRevision(courseId);
        if (!live) return;
        setSyllabus(result);
        setOutline(result.outline);
        setMapping(result.loMapping && !Array.isArray(result.loMapping) ? result.loMapping : undefined);
        setChapterChanges([]);
      }
    }
    void load().catch((reason: unknown) => {
      if (!live) return;
      if (reason instanceof ApiError && reason.status === 404) {
        setMessage('Chưa có dữ liệu cho thao tác này.');
      } else {
        setError(reason instanceof Error ? reason.message : 'Không thể tải dữ liệu.');
      }
    });
    return () => { live = false; };
  }, [mode, courseId, chapterId, refresh]);

  useEffect(() => {
    if (!jobId) return;
    let live = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    async function poll() {
      try {
        const result = await api.getWorkflowJob(jobId);
        if (!live) return;
        setJob(result);
        if (result.status === 'QUEUED' || result.status === 'RUNNING') {
          timer = setTimeout(() => void poll(), 2000);
          return;
        }
        if (result.status === 'SUCCEEDED') {
          setJobId('');
          sessionStorage.removeItem(storageKey);
          setRefresh((value) => value + 1);
        }
      } catch (reason) {
        if (live) setError(reason instanceof Error ? reason.message : 'Không thể đọc trạng thái tác vụ.');
      }
    }
    void poll();
    return () => {
      live = false;
      if (timer) clearTimeout(timer);
    };
  }, [jobId, storageKey, refresh]);

  const jobRunning = Boolean(jobId && (!job || job.status === 'QUEUED' || job.status === 'RUNNING'));
  const disabled = busy || jobRunning;

  async function run(work: () => Promise<void>) {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await work();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Thao tác chưa thành công.');
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  async function startJob() {
    if (mode === 'cross' && (!Number.isInteger(pairLimit) || pairLimit < 1 || pairLimit > 80)) {
      throw new Error('Giới hạn cặp đối chiếu (pairLimit) phải là số nguyên từ 1 đến 80.');
    }
    const expectedRevision = mode === 'syllabus' ? (syllabus?.revision ?? revision) : revision;
    const signature = JSON.stringify([mode, courseId, chapterId, expectedRevision, targetCourse, targetRelease, pairLimit]);
    if (jobRequest.current?.signature !== signature) jobRequest.current = { signature, key: crypto.randomUUID() };
    const key = jobRequest.current.key;
    const result = mode === 'cross'
      ? await api.generateCrossCourseComparison(courseId, {
          expectedRevision,
          targetCourseId: targetCourse.trim(),
          targetReleaseId: targetRelease.trim(),
          pairLimit,
        }, key)
      : mode === 'cycle' && chapterId
        ? await api.generateMergeCycleRepair(courseId, chapterId, expectedRevision, key)
        : await api.generateSyllabusRevision(courseId, expectedRevision, key);
    if (!result.jobId) throw new Error('Máy chủ chưa trả mã tác vụ.');
    setJob(result);
    setJobId(result.jobId);
    sessionStorage.setItem(storageKey, result.jobId);
  }

  async function applySyllabus() {
    if (!outline || !mapping || !syllabus?.sourceSha256) return;
    const validation = validateChapterDispositions(syllabus.previous_chapters ?? [], outline.chapters, chapterChanges);
    if (validation) throw new Error(validation);
    if (!(await dialog.confirm('Xác nhận áp dụng đề cương, ánh xạ chuẩn đầu ra và phương án chương vào bản nháp?'))) return;
    const saved = await api.approveSyllabusRevision(courseId, {
      expectedRevision: syllabus.revision ?? revision,
      sourceSha256: syllabus.sourceSha256, loMapping: mapping, outline, chapterChanges,
    });
    setSyllabus(saved);
    setMessage('Đã áp dụng đề cương vào bản nháp.');
    await onUpdated();
  }

  return (
    <section className="wizard-block">
      {error && <p className="form-error" role="alert">{error}</p>}
      {message && <p role="status">{message}</p>}
      {jobId && (
        <p role="status">Tác vụ {jobId} · {job?.stageLabel ?? job?.status ?? 'Đang tải trạng thái'} {job?.error}</p>
      )}
      <button type="button" className="btn btn-outline sm" disabled={busy} onClick={() => setRefresh((value) => value + 1)}>
        Tải lại
      </button>
      {jobId && job?.canResume && <button type="button" className="btn btn-outline sm" disabled={busy} onClick={() =>
        void run(async () => {
          const result = await api.resumeWorkflowJob(jobId, crypto.randomUUID());
          setJob((previous) => previous ? { ...previous, ...result } : undefined);
          setRefresh((value) => value + 1);
        })}>Tiếp tục tác vụ</button>}

      {mode === 'cross' && <>
        <div className="wizard-meta-row">
          <label>Mã học phần đối chiếu <input value={targetCourse} onChange={(event) => setTargetCourse(event.target.value)} /></label>
          <label>Mã bản phát hành đối chiếu <input value={targetRelease} onChange={(event) => setTargetRelease(event.target.value)} /></label>
          <label>Số cặp tối đa (1–80) <input type="number" min={1} max={80} value={pairLimit}
            onChange={(event) => setPairLimit(Number(event.target.value) || 32)} style={{ width: 88 }} /></label>
          <button type="button" className="btn btn-outline sm" disabled={disabled || !targetCourse.trim() || !targetRelease.trim()}
            onClick={() => void run(startJob)}>Sinh đề xuất liên môn</button>
        </div>
        {edges?.length === 0 && <p className="muted-s">Chưa có đề xuất liên môn.</p>}
        {edges?.map((edge) => (
          <article className="wizard-edit-inline" key={edge.id}>
            <strong>{edge.sourceName} → {edge.targetName}</strong>
            <span>Nguồn của {edge.sourceName}</span><Citations evidence={edge.sourceEvidence} />
            <span>Nguồn của {edge.targetName}</span><Citations evidence={edge.targetEvidence} />
            <label>Quyết định{' '}
              <select disabled={disabled || !edge.sourceEvidence.length || !edge.targetEvidence.length}
                value={decisions[edge.id] ?? edge.decision ?? 'pending'} onChange={(event) => {
                  const decision = event.target.value;
                  if (decision === 'approved' || decision === 'rejected') setDecisions({ ...decisions, [edge.id]: decision });
                }}>
                <option value="pending" disabled>Chờ duyệt</option>
                <option value="approved">Duyệt</option>
                <option value="rejected">Từ chối</option>
              </select>
            </label>
          </article>
        ))}
        <div className="wizard-meta-row">
          <button type="button" className="btn btn-primary sm" disabled={disabled || !Object.keys(decisions).length} onClick={() =>
            void run(async () => {
              await api.reviewCrossCourseComparison(courseId, { expectedRevision: revision, decisions });
              setRefresh((value) => value + 1);
              await onUpdated();
            })}>Lưu quyết định</button>
          <label>Mã bản phát hành <input value={publication} onChange={(event) => {
            setPublication(event.target.value);
            setPublishedEdges(undefined);
          }} /></label>
          <button type="button" className="btn btn-outline sm" disabled={busy || !publication.trim()} onClick={() =>
            void run(async () => setPublishedEdges(readEdges(await api.getPublishedCrossCourseLinks(courseId, publication.trim()))))}>
            Xem cạnh đã phát hành
          </button>
        </div>
        {publishedEdges && (publishedEdges.length ? publishedEdges.map((edge) =>
          <div key={edge.id}><strong>{edge.sourceName} → {edge.targetName}</strong>
            <Citations evidence={[...edge.sourceEvidence, ...edge.targetEvidence]} /></div>
        ) : <p>Phiên bản chưa có cạnh liên môn.</p>)}
      </>}

      {mode === 'cycle' && <>
        {!chapterId && <p>Chọn chương để rà soát chu trình.</p>}
        {(proposal?.cyclePath ?? cyclePath)?.length ? <p>Đường vòng: {(proposal?.cyclePath ?? cyclePath)?.join(' → ')}</p> : null}
        <button type="button" className="btn btn-outline sm" disabled={disabled || !chapterId} onClick={() => void run(startJob)}>
          Sinh phương án xử lý chu trình
        </button>
        {proposal && <>
          {proposal.edges?.map((edge, index) => <article key={index}>
            <strong>{edge.sourceName} → {edge.targetName}</strong><Citations evidence={edge.evidence ?? []} />
          </article>)}
          <button type="button" className="btn btn-primary sm" disabled={disabled || !proposal.edges?.length} onClick={() => {
            if (!chapterId) return;
            void run(async () => {
              if (!(await dialog.confirm('Xác nhận phương án xử lý chu trình đang hiển thị?'))) return;
              await api.approveMergeCycleRepair(courseId, chapterId, revision, proposal.fingerprint);
              setRefresh((value) => value + 1);
              await onUpdated();
            });
          }}>Xác nhận phương án</button>
        </>}
      </>}

      {mode === 'syllabus' && <>
        <div className="wizard-meta-row">
          <label>Đề cương thay thế <input type="file" accept=".pdf,application/pdf" disabled={disabled}
            onChange={(event) => setFile(event.target.files?.[0])} /></label>
          <button type="button" className="btn btn-outline sm" disabled={disabled || !file} onClick={() =>
            void run(async () => {
              if (!file) return;
              await api.uploadSyllabusRevision(courseId, syllabus?.revision ?? revision, file);
              setRefresh((value) => value + 1);
            })}>Tải đề cương</button>
          <button type="button" className="btn btn-outline sm" disabled={disabled || !syllabus?.sourceSha256}
            onClick={() => void run(startJob)}>Đọc đề cương và đề xuất ánh xạ</button>
        </div>
        {outline && mapping && (
          <fieldset disabled={disabled} className="wizard-edit-inline split-pane">
            <legend>Ánh xạ chuẩn đầu ra (LO)</legend>
            {Object.entries(mapping).map(([oldCode, value]) => (
              <label key={oldCode}>{oldCode}{' '}
                <select multiple={Array.isArray(value)} value={value ?? ''} onChange={(event) => {
                  const selected = Array.from(event.target.selectedOptions, (option) => option.value).filter(Boolean);
                  setMapping({ ...mapping, [oldCode]: Array.isArray(value) ? selected : (selected[0] ?? null) });
                }}>
                  {!Array.isArray(value) && <option value="">Chưa có LO tương ứng</option>}
                  {outline.learningOutcomes.map((lo) => <option key={lo.code} value={lo.code}>{lo.code} · {lo.description}</option>)}
                </select>
              </label>
            ))}
            <OutlineScheduleEditor outline={outline} disabled={disabled}
              onChange={(sessions) => setOutline({ ...outline, sessions })} />
            {(syllabus?.previous_chapters ?? []).filter((chapter) => chapter.requires_disposition ||
              !outline.chapters.some((target) => target.id === chapter.id)
            ).map((chapter) => <ChapterDispositionEditor key={chapter.id} courseId={courseId} chapter={chapter}
              targets={outline.chapters} decision={chapterChanges.find((decision) => decision.chapterId === chapter.id)}
              onChange={(decision) => setChapterChanges((previous) => [
                ...previous.filter((item) => item.chapterId !== chapter.id), ...(decision ? [decision] : []),
              ])} />)}
            <button type="button" className="btn btn-primary sm" disabled={!syllabus?.sourceSha256} onClick={() =>
              void run(applySyllabus)}>Duyệt đổi đề cương</button>
          </fieldset>
        )}
        {syllabus?.last_syllabus_impact && <div>
          <p>Chương đã lưu trữ: {syllabus.last_syllabus_impact.retired_chapter_ids?.join(', ') || 'Không có'}</p>
          <p>Chương cần rà soát tại D2/D3: {syllabus.last_syllabus_impact.review_chapter_ids?.join(', ') || 'Không có'}</p>
        </div>}
      </>}
    </section>
  );
}
