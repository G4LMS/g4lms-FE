import {
  ArrowLeft,
  BookOpen,
  Check,
  CheckCircle2,
  ClipboardList,
  Clock,
  Copy,
  FileText,
  Lock,
  PlayCircle,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { api, ApiError, USE_MOCK_API } from '../api/client';
import { useAsync } from '../features/common/useAsync';
import { SafeVideoPlayer } from '../features/common/SafeVideoPlayer';
import { useLanguage } from '../features/i18n/LanguageContext';
import { AppHeader } from '../features/layout/AppHeader';
import { CourseIndexSidebar } from '../features/courses/CourseIndexSidebar';
import { canOpenStep, stepState } from '../features/graph/studentLearningPath';
import { isLessonCompletedMock, markLessonCompletedMock } from '../../mockdata/microLearningFixtures';
import type { Quiz } from '../types';

type LearnTab = 'video' | 'content' | 'exercises';

function RichLessonBody({ text }: { text: string }) {
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);
  const parts = text.split(/(```[\s\S]*?```)/g);
  return (
    <div style={{ display: 'grid', gap: 10 }}>
      {parts.map((part, idx) => {
        if (part.startsWith('```') && part.endsWith('```')) {
          const inner = part.slice(3, -3).replace(/^[a-zA-Z0-9_-]+\n/, '');
          return (
            <div key={idx} className="learn-code-block">
              <button
                type="button"
                className="btn btn-outline sm learn-code-copy"
                onClick={() => {
                  void navigator.clipboard?.writeText(inner);
                  setCopiedIdx(idx);
                  setTimeout(() => setCopiedIdx(null), 1500);
                }}
              >
                <Copy size={12} /> {copiedIdx === idx ? 'Đã chép' : 'Sao chép'}
              </button>
              <pre><code>{inner}</code></pre>
            </div>
          );
        }
        return part.trim() ? (
          <div key={idx} style={{ fontSize: 14.5, color: 'var(--text)', lineHeight: 1.72, whiteSpace: 'pre-wrap' }}>
            {part.trim()}
          </div>
        ) : null;
      })}
    </div>
  );
}

export default function StudentNodeLearnPage() {
  const { courseId, nodeId } = useParams();
  return <StudentLesson key={JSON.stringify([courseId, nodeId])} />;
}

function StudentLesson() {
  const { courseId = '', nodeId = '' } = useParams();
  const decodedNodeId = nodeId;
  const navigate = useNavigate();
  const { language } = useLanguage();
  const isVi = language === 'vi';
  const [tab, setTab] = useState<LearnTab>('content');
  const [readProgress, setReadProgress] = useState(0);
  const [markedDoneMock, setMarkedDoneMock] = useState(() =>
    USE_MOCK_API ? isLessonCompletedMock(courseId, decodedNodeId) : false,
  );
  const [completionNotice, setCompletionNotice] = useState('');

  useEffect(() => {
    const onScroll = () => {
      const doc = document.documentElement;
      const total = doc.scrollHeight - doc.clientHeight;
      if (total <= 0) setReadProgress(100);
      else setReadProgress(Math.min(100, Math.round((window.scrollY / total) * 100)));
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const [retry, setRetry] = useState(0);
  const { data: graphData, loading: kgLoading, error: graphError } = useAsync(
    () => (courseId ? api.getKnowledgeGraph(courseId) : Promise.resolve(null)),
    [courseId, retry],
  );
  const { data: nodeDetail, loading: detailLoading, error: detailError } = useAsync(
    () => decodedNodeId ? api.getNodeDetail(decodedNodeId) : Promise.resolve(null),
    [decodedNodeId, retry],
  );
  const { data: path, loading: pathLoading, error: pathError } = useAsync(
    () => api.getStudentLearningPath(courseId),
    [courseId, retry],
  );
  const { data: courseQuizzes, loading: quizzesLoading, error: quizzesError } = useAsync<Quiz[]>(
    () => (courseId ? api.getQuizzes(courseId, 'student') : Promise.resolve([])),
    [courseId, retry],
  );

  const nodeModel = useMemo(() => {
    if (!graphData) return null;
    const node = graphData.nodes.find((n) => n.id === decodedNodeId);
    if (!node) return null;

    const uniqueById = <T extends { id: string }>(list: Array<T | undefined>): T[] => {
      const seen = new Set<string>();
      const out: T[] = [];
      for (const item of list) {
        if (!item || item.id === node.id || seen.has(item.id)) continue;
        seen.add(item.id);
        out.push(item);
      }
      return out;
    };

    const props = (node.properties ?? {}) as Record<string, unknown>;
    const prereqNodes = uniqueById(
      graphData.edges
        .filter((e) => e.type === 'PREREQUISITE' && e.target === node.id)
        .map((e) => graphData.nodes.find((n) => n.id === e.source)),
    );
    const nextNodes = uniqueById(
      graphData.edges
        .filter((e) => e.type === 'PREREQUISITE' && e.source === node.id)
        .map((e) => graphData.nodes.find((n) => n.id === e.target)),
    );
    const childNodes = uniqueById(
      graphData.edges
        .filter((e) => e.type === 'PART_OF' && e.target === node.id)
        .map((e) => graphData.nodes.find((n) => n.id === e.source))
        .filter((n) => n && n.type !== 'Content'),
    );
    const explainNodes = uniqueById(
      graphData.edges
        .filter((e) => e.type === 'EXPLAIN' && e.target === node.id)
        .map((e) => graphData.nodes.find((n) => n.id === e.source)),
    );
    const itemNodes = uniqueById(
      graphData.edges
        .filter((e) => e.type === 'ASSESS' && e.target === node.id)
        .map((e) => graphData.nodes.find((n) => n.id === e.source)),
    );
    return { node, props, prereqNodes, nextNodes, childNodes, explainNodes, itemNodes };
  }, [graphData, decodedNodeId]);

  const props = nodeModel?.props ?? {};
  type EvidenceItem = { slide_id?: string; slideId?: string; quote?: string };
  type DetailItem = { name?: string; evidence?: EvidenceItem[] };
  const rawEvidence = Array.isArray(props.evidence) ? (props.evidence as EvidenceItem[]) : [];


  const evidenceList = rawEvidence;
  const authoredContents = nodeDetail?.contents ?? [];
  const videoItems = useMemo(
    () => authoredContents.filter((c) => c.role === 'video' && Boolean(c.url)),
    [authoredContents],
  );
  const readingItems = useMemo(
    () => authoredContents.filter((c) => c.role !== 'video'),
    [authoredContents],
  );

  const contentBlocks = useMemo(() => {
    const rawDetails = Array.isArray(props.details) ? (props.details as DetailItem[]) : [];
    const rawAspects = Array.isArray(props.aspects)
      ? (props.aspects as Array<{ name?: string; slide_ids?: string[] }>)
      : [];
    const blocks: Array<{ title: string; body?: string; source?: string }> = [];
    if (authoredContents.length === 0) {
      const detailsToUse = rawDetails;
      detailsToUse.forEach((d) => {
        if (d.name) {
          const ev = d.evidence?.[0];
          blocks.push({
            title: d.name,
            body: ev?.quote ? `"${ev.quote}"` : undefined,
            source: ev?.slide_id ?? ev?.slideId,
          });
        }
      });
      rawAspects.forEach((a) => {
        if (a.name) {
          blocks.push({
            title: a.name,
            source: a.slide_ids?.length ? `Slide: ${a.slide_ids.join(', ')}` : undefined,
          });
        }
      });
    }
    return blocks;
  }, [authoredContents.length, props.details, props.aspects]);

  const matchingQuizzes = useMemo(() => {
    const list = courseQuizzes ?? [];
    if (!list.length) return [];
    const byIdOrConcept = list.filter(
      (q) =>
        (nodeDetail?.quizIds?.includes(q.id) ?? false) ||
        q.conceptId === decodedNodeId,
    );
    if (byIdOrConcept.length > 0) return byIdOrConcept;
    return [];
  }, [courseQuizzes, nodeDetail?.quizIds, decodedNodeId]);

  const durationMin = props.duration_min ?? props.durationMin;
  const bloomLevel = props.bloom_level ?? props.bloomLevel;
  const step = path?.steps.find((item) => item.nodeId === decodedNodeId);
  const state = step ? stepState(step.status) : 'unavailable';
  const defaultWeek = step?.plannedWeek;
  const nodeName = nodeModel?.node.name ?? nodeDetail?.title ?? decodedNodeId;
  const nodeDesc = nodeModel?.node.description || '';
  const nodeOutcome = typeof props.outcome === 'string' ? props.outcome : undefined;
  const sourceCitation = evidenceList[0]?.slide_id ?? evidenceList[0]?.slideId ?? nodeModel?.explainNodes[0]?.name;
  const isMastered = state === 'mastered' || (USE_MOCK_API && markedDoneMock);
  const accessError = detailError ?? pathError ?? graphError;
  const pathIndex = path?.steps.findIndex((item) => item.nodeId === decodedNodeId) ?? -1;
  const nextStep = pathIndex >= 0 ? path?.steps.slice(pathIndex + 1).find((item) => {
    const nextState = stepState(item.status);
    return nextState === 'unlearned' || nextState === 'learning';
  }) : undefined;
  const nextNode = graphData?.nodes.find((node) => node.id === nextStep?.nodeId);
  const hasAnyLessonMaterial =
    videoItems.length > 0 ||
    readingItems.length > 0 ||
    Boolean(nodeDesc) ||
    contentBlocks.length > 0 ||
    (nodeModel?.explainNodes.length ?? 0) > 0;

  const handleMarkCompleted = () => {
    if (USE_MOCK_API) {
      markLessonCompletedMock(courseId, decodedNodeId);
      setMarkedDoneMock(true);
      const unlockedNames = (nodeModel?.nextNodes ?? []).map((n) => n.name).join(', ');
      setCompletionNotice(
        unlockedNames
          ? `Đã ghi nhận hoàn thành bài học (mock). Các khái niệm phụ thuộc tiếp theo: ${unlockedNames}.`
          : 'Đã ghi nhận hoàn thành bài học trong phiên mock.',
      );
      setRetry((v) => v + 1);
      return;
    }
    // TODO(BE-CONTRACT): Replace with Core LMS lesson-completion endpoint (FR05.3) when available.
    setCompletionNotice('Core LMS chưa cung cấp endpoint đánh dấu hoàn tất bài không có Quiz (S1).');
  };

  return (
    <div className="page course-detail-page">
      <AppHeader />
      <div className="reading-progress-bar" aria-hidden="true">
        <div className="reading-progress-fill" style={{ width: `${readProgress}%` }} />
      </div>
      <CourseIndexSidebar courseId={courseId} role="student" activeItemId={decodedNodeId} />
      <main className="container course-detail-content learn-reading-col">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14, flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn btn-outline sm"
            onClick={() => navigate(`/courses/${courseId}/graph`)}
          >
            <ArrowLeft size={13} /> {isVi ? 'Quay lại bản đồ' : 'Back to graph'}
          </button>
          <span className="pill-badge blue">{nodeModel?.node.type ?? 'Concept'}</span>
          {durationMin != null && (
            <span className="pill-badge muted">
              <Clock size={11} style={{ marginRight: 4 }} /> {String(durationMin)} phút
            </span>
          )}
          {(nodeDetail?.chapterTitle || typeof props.chapter_title === 'string') && (
            <span className="pill-badge muted">
              {nodeDetail?.chapterTitle ||
                (typeof props.chapter_title === 'string' && props.chapter_title.trim())}
            </span>
          )}
          {bloomLevel != null && (
            <span className="pill-badge">Bloom: {String(bloomLevel)}</span>
          )}
        </div>

        {defaultWeek != null && <p className="muted-s">Tuần dự kiến {defaultWeek}</p>}
        {kgLoading || detailLoading || pathLoading ? (
          <p role="status" className="muted">{isVi ? 'Đang tải bài học…' : 'Loading lesson…'}</p>
        ) : accessError || !nodeModel || !nodeDetail || !canOpenStep(state) ? (
          <div className="admin-card" style={{ padding: 20, display: 'grid', gap: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--red)' }}>
              <Lock size={16} />
              <strong>
                {accessError instanceof ApiError && accessError.status === 404
                  ? 'Bài học không có trong phiên bản của lớp. Hãy mở lại từ lộ trình.'
                  : accessError?.message ?? step?.reason ?? 'Bài học đang khóa hoặc chưa khả dụng trong lộ trình.'}
              </strong>
            </div>
            {(nodeModel?.prereqNodes.length ?? 0) > 0 && (
              <div>
                <p className="muted-s" style={{ marginBottom: 6 }}>Kiến thức nền / tiên quyết liên quan:</p>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  {nodeModel?.prereqNodes.map((pre) => (
                    <button
                      key={pre.id}
                      type="button"
                      className="btn btn-outline sm"
                      onClick={() => navigate(`/courses/${courseId}/learn/${encodeURIComponent(pre.id)}`)}
                    >
                      Học: {pre.name}
                    </button>
                  ))}
                </div>
              </div>
            )}
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button type="button" className="btn btn-outline sm" onClick={() => setRetry((value) => value + 1)}>Thử lại</button>
              <button type="button" className="btn btn-primary sm" onClick={() => navigate(`/courses/${courseId}/graph`)}>Về lộ trình hiện hành</button>
            </div>
          </div>
        ) : (
          <div>
            <div>
              {/* Header + Completion bar (hệ thống tự động cập nhật khi đạt >= 70%) */}
              <div style={{ marginBottom: 12 }}>
                <h1 style={{ fontSize: 24, marginBottom: 8 }}>{nodeName}</h1>

                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 12,
                    flexWrap: 'wrap',
                    padding: '10px 14px',
                    borderRadius: 8,
                    background: isMastered ? 'var(--green-soft)' : 'var(--surface-subtle)',
                    border: `1px solid ${isMastered ? 'var(--green-border)' : 'var(--line)'}`,
                    fontSize: 13,
                  }}
                >
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 700, color: isMastered ? 'var(--green)' : 'var(--ink)' }}>
                    {isMastered ? <CheckCircle2 size={15} /> : <BookOpen size={15} />}
                    {isMastered ? 'Đã hoàn thành' : 'Đang học'}
                  </span>
                  {matchingQuizzes[0]?.passScorePct != null && (
                    <span className="pill-badge">Ngưỡng đạt Quiz: {matchingQuizzes[0].passScorePct}%</span>
                  )}
                  {!isMastered && matchingQuizzes.length === 0 && (
                    <button type="button" className="btn btn-primary sm" onClick={handleMarkCompleted}>
                      <Check size={13} /> Đánh dấu hoàn thành bài học
                    </button>
                  )}
                </div>
                {completionNotice && (
                  <p className="admin-success" role="status" style={{ marginTop: 8 }}>{completionNotice}</p>
                )}
              </div>

              <div className="tabs-pill course-detail-tabs" style={{ marginBottom: 14 }}>
                {videoItems.length > 0 && (
                  <button className={tab === 'video' ? 'on' : ''} onClick={() => setTab('video')}>
                    <PlayCircle size={14} /> Video ({videoItems.length})
                  </button>
                )}
                <button className={tab === 'content' ? 'on' : ''} onClick={() => setTab('content')}>
                  <FileText size={14} /> {isVi ? 'Đọc bài' : 'Content'}
                </button>
                <button className={tab === 'exercises' ? 'on' : ''} onClick={() => setTab('exercises')}>
                  <ClipboardList size={14} /> {isVi ? `Quiz (${matchingQuizzes.length})` : `Exercises (${matchingQuizzes.length})`}
                </button>
              </div>

              {tab === 'video' && (
                <div className="admin-card" style={{ padding: 22, display: 'grid', gap: 18 }}>
                  {videoItems.map((vid) => (
                    <section key={vid.id} style={{ display: 'grid', gap: 10 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <h2 style={{ fontSize: 16, margin: 0 }}>{vid.title}</h2>
                      </div>
                      <SafeVideoPlayer
                        url={vid.url || ''}
                        title={vid.title}
                        transcript={vid.bodyText ?? undefined}
                      />
                    </section>
                  ))}
                </div>
              )}

              {tab === 'content' && (
                <div className="admin-card" style={{ padding: 22, display: 'flex', flexDirection: 'column', gap: 20 }}>
                  {!hasAnyLessonMaterial ? (
                    <div className="proposal-card" role="status">
                      <strong>Chưa có học liệu cho khái niệm này</strong>
                      <p className="muted-s">Giảng viên chưa bổ sung video hoặc nội dung đọc cho bài học này.</p>
                    </div>
                  ) : null}
                  {/* Nội dung chính của bài học */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
                      <h2 style={{ fontSize: 17, margin: 0 }}>{isVi ? 'Nội dung bài học' : 'Lesson content'}</h2>
                      {sourceCitation && (
                        <span className="pill-badge muted" style={{ fontSize: 12 }}>
                          <FileText size={11} style={{ marginRight: 4 }} /> {sourceCitation}
                        </span>
                      )}
                    </div>

                    {Array.isArray(props.aliases) && props.aliases.length > 0 && (
                      <div style={{ fontSize: 13, color: 'var(--muted)' }}>
                        <b>{isVi ? 'Tên gọi khác:' : 'Aliases:'}</b> {(props.aliases as string[]).join(', ')}
                      </div>
                    )}

                    {nodeDesc && (
                      <div
                        style={{
                          padding: '14px 16px',
                          borderRadius: 10,
                          background: '#f8fafc',
                          border: '1px solid var(--line)',
                          fontSize: 14.5,
                          lineHeight: 1.7,
                          color: 'var(--text)',
                        }}
                      >
                        {nodeDesc}
                      </div>
                    )}

                    {readingItems.length > 0 && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                        {readingItems.map((c) => {
                          const roleLabel =
                            c.role === 'example'
                              ? 'Ví dụ minh họa'
                              : c.role === 'reference'
                                ? 'Tài liệu tham khảo'
                                : 'Lý thuyết / Định nghĩa';
                          return (
                          <div
                            key={c.id}
                            style={{
                              padding: '14px 16px',
                              borderRadius: 10,
                              border: '1px solid var(--line)',
                              borderLeft: c.role === 'example' ? '3px solid var(--green)' : c.role === 'reference' ? '3px solid var(--orange)' : '3px solid var(--primary)',
                              background: '#ffffff',
                              display: 'flex',
                              flexDirection: 'column',
                              gap: 8,
                            }}
                          >
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                                <span className={`pill-badge ${c.role === 'example' ? 'green' : c.role === 'reference' ? 'amber' : ''}`}>
                                  {roleLabel}
                                </span>
                                <strong style={{ fontSize: 15, color: 'var(--ink)' }}>{c.title}</strong>
                              </div>
                              {c.pageFrom != null && (
                                <span className="pill-badge muted" style={{ fontSize: 11 }}>
                                  {isVi
                                    ? `Trang ${c.pageFrom}${c.pageTo && c.pageTo !== c.pageFrom ? `–${c.pageTo}` : ''}`
                                    : `Pages ${c.pageFrom}${c.pageTo && c.pageTo !== c.pageFrom ? `-${c.pageTo}` : ''}`}
                                </span>
                              )}
                            </div>
                            {c.bodyText && <RichLessonBody text={c.bodyText} />}
                            {c.url && (
                              <a
                                href={c.url}
                                target="_blank"
                                rel="noreferrer"
                                style={{ fontSize: 13, color: 'var(--primary)', wordBreak: 'break-all' }}
                              >
                                {c.url}
                              </a>
                            )}
                          </div>
                          );
                        })}
                      </div>
                    )}

                    {evidenceList.filter((ev) => ev.quote).length > 0 && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                        {evidenceList
                          .filter((ev) => ev.quote)
                          .map((ev, idx) => (
                            <div
                              key={idx}
                              style={{
                                padding: '12px 16px',
                                borderRadius: 8,
                                borderLeft: '3px solid var(--primary)',
                                background: '#ffffff',
                                borderTop: '1px solid var(--line)',
                                borderRight: '1px solid var(--line)',
                                borderBottom: '1px solid var(--line)',
                                fontSize: 14,
                                lineHeight: 1.65,
                                color: 'var(--text)',
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'flex-start',
                                gap: 12,
                              }}
                            >
                              <span>{ev.quote}</span>
                              {(ev.slide_id ?? ev.slideId) && (
                                <span className="pill-badge muted" style={{ whiteSpace: 'nowrap', flexShrink: 0 }}>
                                  {ev.slide_id ?? ev.slideId}
                                </span>
                              )}
                            </div>
                          ))}
                      </div>
                    )}

                    {contentBlocks.length > 0 && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                        {contentBlocks.map((b, idx) => (
                          <div
                            key={idx}
                            style={{
                              padding: '12px 16px',
                              borderRadius: 8,
                              border: '1px solid var(--line)',
                              background: '#ffffff',
                              display: 'flex',
                              flexDirection: 'column',
                              gap: 4,
                            }}
                          >
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
                              <div style={{ fontWeight: 600, fontSize: 14, color: 'var(--ink)', lineHeight: 1.5 }}>{b.title}</div>
                              {b.source && (
                                <span className="pill-badge muted" style={{ whiteSpace: 'nowrap', flexShrink: 0, fontSize: 11 }}>
                                  {b.source}
                                </span>
                              )}
                            </div>
                            {b.body && (
                              <div style={{ fontSize: 13.5, color: 'var(--muted)', fontStyle: 'italic', lineHeight: 1.55 }}>{b.body}</div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}

                    {(nodeModel?.explainNodes.length ?? 0) > 0 && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                        {nodeModel?.explainNodes.map((cnt) => {
                          if (!cnt) return null;
                          const isGeneric = cnt.description?.startsWith('Tài liệu bài giảng giải thích chi tiết');
                          const displayQuote = isGeneric ? (evidenceList[0]?.quote ?? '') : (cnt.description ?? '');
                          if (!displayQuote && isGeneric) return null;

  return (
                            <div
                              key={cnt.id}
                              style={{
                                padding: '12px 16px',
                                borderRadius: 8,
                                borderLeft: '3px solid var(--primary)',
                                borderTop: '1px solid var(--line)',
                                borderRight: '1px solid var(--line)',
                                borderBottom: '1px solid var(--line)',
                                background: '#ffffff',
                              }}
                            >
                              <div style={{ fontWeight: 600, fontSize: 13.5, color: 'var(--primary)' }}>{cnt.name}</div>
                              {displayQuote && (
                                <p style={{ fontSize: 14, color: 'var(--text)', marginTop: 4, lineHeight: 1.65 }}>
                                  "{displayQuote}"
                                </p>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {Boolean(nodeOutcome) && (
                      <div style={{ padding: '11px 14px', borderRadius: 8, background: '#f0fdf4', border: '1px solid #bbf7d0', fontSize: 13.5, color: '#166534' }}>
                        <b>{isVi ? 'Mục tiêu cần đạt:' : 'Learning outcome:'}</b> {String(nodeOutcome)}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {tab === 'exercises' && (
                <div className="admin-card" style={{ padding: 22, display: 'flex', flexDirection: 'column', gap: 16 }}>
                  <div>
                    <h2 style={{ fontSize: 17, marginBottom: 4 }}>{isVi ? 'Bài tập & Kiểm tra mức nắm vững' : 'Exercises & Mastery Quiz'}</h2>
                    <p className="muted-s">
                      {isVi
                        ? 'Hoàn thành bài kiểm tra (Quiz) gắn với khái niệm này để hệ thống cập nhật mức độ làm chủ.'
                        : 'Complete the quiz for this concept to update your mastery level.'}
                    </p>
                  </div>

                  {quizzesLoading ? <p role="status">Đang tải bài kiểm tra…</p> : quizzesError ? (
                    <p role="alert">{quizzesError.message}</p>
                  ) : matchingQuizzes.length > 0 ? (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                      {matchingQuizzes.map((qz) => (
                        <div
                          key={qz.id}
                          style={{
                            padding: '16px 18px',
                            borderRadius: 10,
                            border: '1px solid var(--line)',
                            background: '#f8fafc',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: 14,
                            flexWrap: 'wrap',
                          }}
                        >
                          <div>
                            <div style={{ fontWeight: 700, fontSize: 15, color: 'var(--ink)' }}>{qz.title}</div>
                            {qz.description && (
                              <div style={{ fontSize: 13, color: 'var(--text)', marginTop: 2 }}>{qz.description}</div>
                            )}
                            <div style={{ fontSize: 13, color: 'var(--muted)', marginTop: 4 }}>
                              {qz.questions.length} câu hỏi · {qz.timeLimitMinutes} phút{qz.passScorePct != null && ` · Ngưỡng đạt ≥ ${qz.passScorePct}%`}
                            </div>
                          </div>
                          <button
                            type="button"
                            className="btn btn-primary"
                            onClick={() => navigate(`/courses/${courseId}/quizzes/${qz.id}?nodeId=${encodeURIComponent(decodedNodeId)}`)}
                          >
                            {isVi ? 'Làm bài kiểm tra' : 'Start quiz'}
                          </button>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="muted-s">{isVi ? 'Chưa có bài Quiz riêng cho khái niệm này.' : 'No quiz linked to this concept yet.'}</p>
                  )}
                </div>
              )}

              {/* Bottom Completion CTA & Prev / Next bar */}
              <div className="admin-card" style={{ marginTop: 16, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                {matchingQuizzes.length > 0 ? (
                  <>
                    <div>
                      <strong>Quiz cuối bài: {matchingQuizzes[0].title}</strong>
                      <p className="muted-s">
                        {matchingQuizzes[0].questions.length} câu hỏi · {matchingQuizzes[0].timeLimitMinutes} phút
                        {matchingQuizzes[0].passScorePct != null ? ` · Ngưỡng đạt ≥ ${matchingQuizzes[0].passScorePct}%` : ''}
                      </p>
                    </div>
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={() => navigate(`/courses/${courseId}/quizzes/${matchingQuizzes[0].id}?nodeId=${encodeURIComponent(decodedNodeId)}`)}
                    >
                      Hoàn thành xem/đọc &amp; Làm Quiz cuối bài →
                    </button>
                  </>
                ) : (
                  <>
                    <div>
                      <strong>{isMastered ? 'Bạn đã hoàn thành bài học này' : 'Bài học không có Quiz'}</strong>
                      <p className="muted-s">Đánh dấu hoàn thành sau khi xem/đọc xong để ghi nhận tiến độ.</p>
                    </div>
                    {!isMastered && (
                      <button type="button" className="btn btn-primary" onClick={handleMarkCompleted}>
                        <Check size={14} /> Đánh dấu hoàn thành bài học
                      </button>
                    )}
                  </>
                )}
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginTop: 12, flexWrap: 'wrap' }}>
                {nodeModel?.prereqNodes[0] ? (
                  <button
                    type="button"
                    className="btn btn-outline"
                    onClick={() => navigate(`/courses/${courseId}/learn/${encodeURIComponent(nodeModel.prereqNodes[0]!.id)}`)}
                  >
                    ‹ {isVi ? 'Hoạt động trước:' : 'Prev:'} {nodeModel.prereqNodes[0]!.name}
                  </button>
                ) : (
                  <span />
                )}

                {nextNode ? (
                  <button
                    type="button"
                    className="btn btn-outline"
                    onClick={() => navigate(`/courses/${courseId}/learn/${encodeURIComponent(nextNode.id)}`)}
                  >
                    {isVi ? 'Hoạt động tiếp theo:' : 'Next:'} {nextNode.name} ›
                  </button>
                ) : (
                  <span />
                )}
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
