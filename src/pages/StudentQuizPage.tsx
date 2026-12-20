import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, AlertTriangle, CheckCircle2, Clock3, Flag, RotateCcw, XCircle } from 'lucide-react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { api } from '../api/client';
import { useDialog } from '../features/common/DialogProvider';
import { useAsync } from '../features/common/useAsync';
import { AppHeader } from '../features/layout/AppHeader';
import { useLanguage } from '../features/i18n/LanguageContext';
import type { QuizAttempt } from '../types';

function formatTime(seconds: number) {
  const minutes = Math.floor(seconds / 60).toString().padStart(2, '0');
  const remainder = (seconds % 60).toString().padStart(2, '0');
  return `${minutes}:${remainder}`;
}

export default function StudentQuizPage() {
  const { courseId = '', quizId = '' } = useParams();
  const [params] = useSearchParams();
  return <QuizSession key={JSON.stringify([courseId, quizId, params.get('nodeId')])} />;
}

function QuizSession() {
  const dialog = useDialog();
  const { courseId = '', quizId = '' } = useParams();
  const [searchParams] = useSearchParams();
  const nodeId = searchParams.get('nodeId') ?? undefined;
  const { language } = useLanguage();
  const isVi = language === 'vi';
  const { data: quiz, loading, error: loadError } = useAsync(
    () => api.getQuiz(courseId, quizId),
    [courseId, quizId],
  );
  const [attempt, setAttempt] = useState<QuizAttempt | null>(null);
  const [result, setResult] = useState<QuizAttempt | null>(null);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [flagged, setFlagged] = useState<Set<string>>(() => new Set());
  const [remaining, setRemaining] = useState(0);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState('');
  const autoSubmitted = useRef(false);
  const inFlight = useRef(false);
  // NFR05: Keep a consistent idempotency key per attempt for retry safety.
  const submissionKeyRef = useRef<string | null>(null);
  const deadline = attempt?.expiresAt ? Date.parse(attempt.expiresAt) : null;
  const questions = attempt?.questions ?? (nodeId ? [] : (quiz?.questions ?? []));
  const unanswered = questions.filter((question) => !answers[question.id]).length;

  useEffect(() => {
    if (deadline == null || !Number.isFinite(deadline) || result) return;
    const update = () => setRemaining(Math.max(0, Math.ceil((deadline - Date.now()) / 1000)));
    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, [deadline, result]);

  const submit = useCallback(async (automatic = false) => {
    if (!attempt || inFlight.current || result || !questions.length) return;
    if (!automatic && unanswered && !(await dialog.confirm(`Còn ${unanswered} câu chưa trả lời. Nộp bài?`))) return;
    inFlight.current = true;
    setBusy(true);
    setActionError('');
    if (!submissionKeyRef.current) {
      submissionKeyRef.current = `sub-${attempt.id}`;
    }
    try {
      // TODO(BE-CONTRACT): Pass submissionKeyRef.current as Idempotency-Key header once BE enforces NFR05 header.
      const submitted = await api.submitQuizAttempt(courseId, quizId, attempt.id, { answers, nodeId });
      setResult(submitted);
    } catch (reason) {
      setActionError(reason instanceof Error ? reason.message : 'Không thể nộp bài kiểm tra.');
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }, [attempt, result, questions.length, unanswered, courseId, quizId, answers, nodeId]);

  useEffect(() => {
    if (remaining === 0 && deadline != null && Date.now() >= deadline
      && !result && !busy && questions.length > 0 && !autoSubmitted.current) {
      autoSubmitted.current = true;
      void submit(true);
    }
  }, [remaining, deadline, result, busy, questions.length, submit]);

  const start = async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setActionError('');
    try {
      const started = await api.startQuizAttempt(courseId, quizId);
      setAttempt(started);
      setRemaining(started.expiresAt ? Math.max(0, Math.ceil((Date.parse(started.expiresAt) - Date.now()) / 1000)) : 0);
    } catch (reason) {
      setActionError(reason instanceof Error ? reason.message : 'Không thể bắt đầu bài kiểm tra.');
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  };

  const canStart = !!quiz && quiz.status === 'published' && quiz.attemptsUsed < quiz.attemptsAllowed;

  return (
    <div className="page">
      <AppHeader />
      <main className="container quiz-page">
        <Link className="quiz-back" to={`/courses/${courseId}/content`}><ArrowLeft size={15} />{isVi ? 'Quay lại nội dung môn học' : 'Back to course content'}</Link>
        {loading && <p className="muted">{isVi ? 'Đang tải bài kiểm tra...' : 'Loading quiz...'}</p>}
        {loadError && <p className="form-error" role="alert">{loadError.message}</p>}
        {quiz && (
          <>
            <header className="quiz-heading">
              <span className="profile-kicker">{courseId}</span>
              <h1>{quiz.title}</h1>
              <p>{quiz.description}</p>
              <div className="quiz-meta">
                <span><Clock3 size={14} />{quiz.timeLimitMinutes} {isVi ? 'phút' : 'minutes'}</span>
                <span>{quiz.questions.length} {isVi ? 'câu hỏi' : 'questions'}</span>
                {quiz.passScorePct != null && (
                  <span>Ngưỡng đạt: {quiz.passScorePct}%</span>
                )}
                <span>
                  {isVi ? 'Số lần làm' : 'Attempts'}:{' '}
                  {quiz.attemptsUsed}/{quiz.attemptsAllowed}
                </span>
              </div>
            </header>

            {actionError && <p className="form-error" role="alert">{actionError}</p>}
            {!attempt && !result && (
              <section className="quiz-start-card">
                <p>{isVi ? 'Thời gian bắt đầu tính ngay khi bạn bắt đầu. Hệ thống sẽ tự nộp khi hết giờ.' : 'The timer starts when you begin. Your answers will be submitted automatically when time runs out.'}</p>
                <button className="btn btn-primary" onClick={start} disabled={busy || !canStart}>
                  {canStart ? (isVi ? 'Bắt đầu làm bài' : 'Start quiz') : (isVi ? 'Không còn lượt làm' : 'No attempts remaining')}
                </button>
              </section>
            )}

            {attempt && !result && questions.length === 0 && (
              <p className="form-error" role="alert">Máy chủ chưa cung cấp bộ câu hỏi cho lượt làm này.</p>
            )}
            {attempt && !result && questions.length > 0 && (
              <>
                {deadline != null && Number.isFinite(deadline) && <div className={`quiz-timer ${remaining < 60 ? 'urgent' : ''}`} aria-live="polite">
                  <Clock3 size={16} />{isVi ? 'Thời gian còn lại' : 'Time remaining'} <strong>{formatTime(remaining)}</strong>
                </div>}
                <div className="quiz-progress-wrap">
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5, fontVariantNumeric: 'tabular-nums' }}>
                    <span>Đã chọn: <strong>{questions.length - unanswered}/{questions.length}</strong> câu</span>
                    {flagged.size > 0 && <span style={{ color: 'var(--orange)' }}><Flag size={12} /> {flagged.size} câu đánh dấu xem lại</span>}
                  </div>
                  <div className="quiz-progress-bar">
                    <div
                      className="quiz-progress-fill"
                      style={{ width: `${Math.round(((questions.length - unanswered) / questions.length) * 100)}%` }}
                    />
                  </div>
                </div>
                <div className="quiz-question-list">
                  {questions.map((question, index) => {
                    const isFlagged = flagged.has(question.id);
                    return (
                    <fieldset className={`quiz-question${isFlagged ? ' flagged' : ''}`} key={question.id}>
                      <legend style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%', gap: 8 }}>
                        <span>{isVi ? `Câu ${index + 1}` : `Question ${index + 1}`}: {question.prompt}</span>
                        <button
                          type="button"
                          className={`btn btn-outline sm${isFlagged ? ' on' : ''}`}
                          onClick={() => setFlagged((prev) => {
                            const next = new Set(prev);
                            if (next.has(question.id)) next.delete(question.id);
                            else next.add(question.id);
                            return next;
                          })}
                        >
                          <Flag size={12} /> {isFlagged ? 'Đã đánh dấu' : 'Xem lại'}
                        </button>
                      </legend>
                      {question.options.map((option) => (
                        <label className="quiz-option" key={option.id}>
                          <input
                            type="radio"
                            name={question.id}
                            value={option.id}
                            checked={answers[question.id] === option.id}
                            onChange={() => setAnswers((current) => ({ ...current, [question.id]: option.id }))}
                          />
                          <span>{option.text}</span>
                        </label>
                      ))}
                    </fieldset>
                    );
                  })}
                </div>
                <div className="quiz-submit-row">
                  <span>{questions.length - unanswered}/{questions.length} {isVi ? 'câu đã trả lời' : 'answered'}</span>
                  <button className="btn btn-primary" onClick={() => void submit()} disabled={busy}>
                    {isVi ? 'Nộp bài kiểm tra' : 'Submit quiz'}
                  </button>
                </div>
              </>
            )}

            {result && (
              <section className="quiz-result-card">
                {result.passed === false ? <XCircle size={28} color="var(--red)" /> : <CheckCircle2 size={28} color="var(--green)" />}
                <h2>{isVi ? 'Kết quả bài kiểm tra' : 'Quiz submitted'}</h2>
                <strong style={{ fontVariantNumeric: 'tabular-nums' }}>
                  {result.score?.toLocaleString(isVi ? 'vi-VN' : 'en-US')} / {result.maxScore}
                </strong>
                <p>{result.correctCount}/{result.totalQuestions} {isVi ? 'câu trả lời đúng' : 'correct answers'}</p>
                {result.passed == null ? (
                  <p className="pill-badge">Chưa đủ dữ liệu đánh giá trạng thái đạt ngưỡng.</p>
                ) : (
                  <span className={`pill-badge ${result.passed ? 'green' : 'red'}`}>
                    {result.passed ? <CheckCircle2 size={13} /> : <XCircle size={13} />}
                    {result.passed ? ' Đạt yêu cầu — đã mở khóa bước tiếp theo' : ' Chưa đạt yêu cầu — chưa mở khóa bài mới'}
                    {result.passScorePct != null && ` · Ngưỡng ${result.passScorePct}%`}
                  </span>
                )}
                {(() => {
                  // FR06 / UC-AL-05 / NFR10: Strictly > 50% wrong (nX > 0 && 2*eX > nX).
                  const total = result.totalQuestions ?? 0;
                  const wrong = Math.max(0, total - (result.correctCount ?? 0));
                  const triggerRemediation = total > 0 && 2 * wrong > total;
                  if (!triggerRemediation) return null;
                  const wrongPct = Math.round((wrong / total) * 100);
                  return (
                    <div
                      className="proposal-card"
                      role="status"
                      style={{ width: '100%', textAlign: 'left', borderColor: 'var(--orange-border)', background: 'var(--orange-soft)', marginTop: 10 }}
                    >
                      <strong style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: 'var(--orange)' }}>
                        <AlertTriangle size={15} /> Gợi ý học bù kiến thức nền (UC-AL-05 · NFR10)
                      </strong>
                      <p className="muted-s" style={{ marginTop: 4 }}>
                        Tỷ lệ câu sai của khái niệm là <strong>{wrong}/{total} ({wrongPct}% &gt; 50%)</strong>. Hệ thống đề xuất ôn tập các khái niệm tiên quyết (<code>PREREQUISITE</code>) chưa vững trước khi làm lại bài kiểm tra.
                      </p>
                    </div>
                  );
                })()}
                <div style={{ width: '100%', display: 'grid', gap: 8, textAlign: 'left', marginTop: 8 }}>
                  {questions.map((question, idx) => {
                    const selectedId = answers[question.id];
                    const selectedText = question.options.find((o) => o.id === selectedId)?.text;
                    const fb = result.feedback?.find((item) => item.questionId === question.id);
                    return (
                      <div key={question.id} className="proposal-evidence">
                        <strong>Câu {idx + 1}: {question.prompt}</strong>
                        <p className="muted-s">Bạn chọn: {selectedText ?? 'Chưa trả lời'}</p>
                        {fb?.explanation && <p style={{ marginTop: 4 }}>{fb.explanation}</p>}
                      </div>
                    );
                  })}
                </div>
                <div className="quiz-submit-row">
                  {nodeId && <Link className="btn btn-outline sm" to={`/courses/${courseId}/learn/${encodeURIComponent(nodeId)}`}>Ôn lại bài học</Link>}
                  {result.passed === false && quiz.attemptsUsed + 1 < quiz.attemptsAllowed && (
                    <button
                      type="button"
                      className="btn btn-outline sm"
                      onClick={() => {
                        setResult(null);
                        setAttempt(null);
                        setAnswers({});
                        setFlagged(new Set());
                        autoSubmitted.current = false;
                        submissionKeyRef.current = null;
                      }}
                    >
                      <RotateCcw size={13} /> Làm lại Quiz
                    </button>
                  )}
                  <Link className="btn btn-primary sm" to={`/courses/${courseId}/graph`}>Xem lộ trình cập nhật</Link>
                </div>
              </section>
            )}
          </>
        )}
      </main>
    </div>
  );
}
