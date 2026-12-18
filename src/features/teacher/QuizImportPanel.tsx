import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  HelpCircle,
  Plus,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { useState, type DragEvent } from 'react';
import { SAMPLE_IMPORT_CSV, SAMPLE_IMPORT_TXT } from '../../../mockdata/microLearningFixtures';
import { useDialog } from '../common/DialogProvider';
import {
  downloadQuizCsvTemplate,
  exportQuestionsToCsv,
  parseCsvStringToQuiz,
  parseQuizFile,
  parseTextQuiz,
  validateImportedQuestion,
  type ImportedQuizQuestion,
} from './quizImporter';

interface Props {
  existingCount: number;
  onApply: (questions: ImportedQuizQuestion[], mode: 'append' | 'replace') => void;
}

export function QuizImportPanel({ existingCount, onApply }: Props) {
  const dialog = useDialog();
  const [dragging, setDragging] = useState(false);
  const [parsing, setParsing] = useState(false);
  const [error, setError] = useState('');
  const [warnings, setWarnings] = useState<string[]>([]);
  const [fileName, setFileName] = useState('');
  const [questions, setQuestions] = useState<ImportedQuizQuestion[]>([]);
  const [onlyErrors, setOnlyErrors] = useState(false);
  const [showGuide, setShowGuide] = useState(false);

  const errorCount = questions.filter((q) => q.errors.length > 0).length;
  const validCount = questions.length - errorCount;
  const visibleQuestions = onlyErrors ? questions.filter((q) => q.errors.length > 0) : questions;

  const updateQuestion = (id: string, patch: Partial<Omit<ImportedQuizQuestion, 'errors'>>) => {
    setQuestions((prev) =>
      prev.map((q) => {
        if (q.id !== id) return q;
        const next = { ...q, ...patch };
        return { ...next, errors: validateImportedQuestion(next) };
      }),
    );
  };

  const moveQuestion = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= questions.length) return;
    const next = [...questions];
    [next[index], next[target]] = [next[target], next[index]];
    setQuestions(next);
  };

  const handleFile = async (file: File) => {
    if (file.size > 10 * 1024 * 1024) {
      setError('Dung lượng tệp tối đa là 10MB.');
      return;
    }
    setParsing(true);
    setError('');
    setWarnings([]);
    setFileName(file.name);
    try {
      const res = await parseQuizFile(file);
      setQuestions(res.questions);
      setWarnings(res.warnings);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Không thể đọc tệp câu hỏi.');
      setQuestions([]);
    } finally {
      setParsing(false);
    }
  };

  const onDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragging(false);
    const file = event.dataTransfer.files?.[0];
    if (file) void handleFile(file);
  };

  const handleApplyMode = async (mode: 'append' | 'replace') => {
    if (!questions.length || errorCount > 0) return;
    if (mode === 'replace' && existingCount > 0) {
      const ok = await dialog.confirm(
        `Thay thế toàn bộ ${existingCount} câu hỏi hiện tại bằng ${questions.length} câu hỏi vừa import?`,
      );
      if (!ok) return;
    }
    onApply(questions, mode);
  };

  return (
    <section style={{ display: 'grid', gap: 14 }}>
      <div className="review-toolbar">
        <button type="button" className="btn btn-outline sm" onClick={() => downloadQuizCsvTemplate(SAMPLE_IMPORT_CSV)}>
          <Download size={13} /> Tải file mẫu CSV
        </button>
        <button
          type="button"
          className="btn btn-outline sm"
          onClick={() => {
            const res = parseCsvStringToQuiz(SAMPLE_IMPORT_CSV);
            setFileName('sample-dsa-quiz.csv');
            setQuestions(res.questions);
            setWarnings(res.warnings);
            setError('');
          }}
        >
          <Sparkles size={13} /> Dùng dữ liệu mẫu CSV (DSA)
        </button>
        <button
          type="button"
          className="btn btn-outline sm"
          onClick={() => {
            const res = parseTextQuiz(SAMPLE_IMPORT_TXT);
            setFileName('sample-mmt-quiz.txt');
            setQuestions(res.questions);
            setWarnings(res.warnings);
            setError('');
          }}
        >
          <Sparkles size={13} /> Dùng mẫu Word/Text (MMT)
        </button>
        <button type="button" className="btn btn-outline sm" onClick={() => setShowGuide((v) => !v)}>
          <HelpCircle size={13} /> Hướng dẫn định dạng
        </button>
      </div>

      {showGuide && (
        <div className="proposal-evidence">
          <strong>Định dạng hỗ trợ trên trình duyệt:</strong>
          <ul style={{ margin: '6px 0 0 18px', lineHeight: 1.6 }}>
            <li><strong>Excel / CSV (`.xlsx`, `.xls`, `.csv`):</strong> Cột <code>Câu hỏi</code> (hoặc <code>Question</code>), <code>A</code>, <code>B</code>, <code>C</code>, <code>D</code>, <code>Đáp án đúng</code> (A/B/C/D hoặc 1/2/3/4), tùy chọn: <code>Giải thích</code>, <code>Bloom</code> (1–6), <code>Điểm</code>.</li>
            <li><strong>Word / PDF có text (`.docx`, `.pdf`):</strong> Bắt đầu bằng <code>Câu 1: ...</code> (hoặc <code>1. ...</code>), phương án <code>A.</code> / <code>B.</code> (hoặc <code>*A.</code>), dòng <code>Đáp án: B</code>, <code>Giải thích: ...</code>, <code>Bloom: 2</code>.</li>
            <li><em>Lưu ý:</em> File <code>.doc</code> cũ vui lòng lưu sang <code>.docx</code>; PDF ảnh quét chưa hỗ trợ OCR trực tiếp trên trình duyệt.</li>
          </ul>
        </div>
      )}

      <div
        className={`quiz-dropzone${dragging ? ' dragging' : ''}`}
        onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
      >
        <Upload size={22} color="var(--primary)" />
        <div>
          <strong>Kéo thả tệp đề thi vào đây hoặc chọn từ máy</strong>
          <p className="muted-s">Hỗ trợ .pdf, .xlsx, .xls, .csv, .docx, .txt (tối đa 10MB)</p>
        </div>
        <label className="btn btn-primary sm" style={{ cursor: 'pointer' }}>
          Chọn tệp
          <input
            type="file"
            accept=".pdf,.xlsx,.xls,.csv,.docx,.txt"
            style={{ display: 'none' }}
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void handleFile(file);
              e.target.value = '';
            }}
          />
        </label>
        {parsing && <p className="muted-s" role="status">Đang phân tích tệp {fileName}...</p>}
      </div>

      {error && <p className="form-error" role="alert">{error}</p>}
      {warnings.length > 0 && (
        <div className="proposal-card" style={{ borderColor: 'var(--orange-border)', background: 'var(--orange-soft)' }}>
          {warnings.map((w, i) => <p key={i} className="muted-s" style={{ color: 'var(--orange)' }}>{w}</p>)}
        </div>
      )}

      {questions.length > 0 && (
        <section style={{ display: 'grid', gap: 12 }}>
          <div className="review-toolbar" style={{ justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              <span className="pill-badge">Tổng: {questions.length}</span>
              <span className="pill-badge green"><CheckCircle2 size={12} /> Hợp lệ: {validCount}</span>
              {errorCount > 0 && (
                <span className="pill-badge red"><AlertTriangle size={12} /> Cần sửa: {errorCount}</span>
              )}
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12.5 }}>
                <input type="checkbox" checked={onlyErrors} onChange={(e) => setOnlyErrors(e.target.checked)} />
                Chỉ hiện câu còn lỗi
              </label>
            </div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <button type="button" className="btn btn-outline sm" onClick={() => exportQuestionsToCsv(questions)}>
                <FileSpreadsheet size={13} /> Xuất CSV
              </button>
              <button
                type="button"
                className="btn btn-outline sm"
                onClick={() =>
                  setQuestions((prev) => [
                    ...prev,
                    {
                      id: `imp-manual-${Date.now()}`,
                      prompt: '',
                      options: ['', ''],
                      correctIndex: 0,
                      explanation: '',
                      bloomLevel: 2,
                      points: 1,
                      errors: ['Thiếu nội dung câu hỏi.'],
                    },
                  ])
                }
              >
                <Plus size={13} /> Thêm câu
              </button>
            </div>
          </div>

          <div style={{ display: 'grid', gap: 10 }}>
            {visibleQuestions.map((q) => {
              const realIdx = questions.findIndex((item) => item.id === q.id);
              return (
                <article
                  key={q.id}
                  className="proposal-card"
                  style={q.errors.length ? { borderColor: 'var(--red-border)' } : undefined}
                >
                  <div className="proposal-head">
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <strong>Câu {realIdx + 1}</strong>
                      {q.sourcePage != null && <span className="pill-badge">Trang {q.sourcePage}</span>}
                      {q.errors.length > 0 ? (
                        <span className="pill-badge red">{q.errors.join(' ')}</span>
                      ) : (
                        <span className="pill-badge green">Hợp lệ</span>
                      )}
                    </div>
                    <div style={{ display: 'flex', gap: 4 }}>
                      <button type="button" className="btn btn-outline sm" disabled={realIdx === 0} onClick={() => moveQuestion(realIdx, -1)} aria-label="Lên">
                        <ArrowUp size={12} />
                      </button>
                      <button type="button" className="btn btn-outline sm" disabled={realIdx === questions.length - 1} onClick={() => moveQuestion(realIdx, 1)} aria-label="Xuống">
                        <ArrowDown size={12} />
                      </button>
                      <button type="button" className="btn btn-reject sm" onClick={() => setQuestions((prev) => prev.filter((item) => item.id !== q.id))} aria-label="Xóa">
                        <Trash2 size={12} />
                      </button>
                    </div>
                  </div>

                  <label className="field">
                    <span>Nội dung câu hỏi</span>
                    <textarea rows={2} value={q.prompt} onChange={(e) => updateQuestion(q.id, { prompt: e.target.value })} />
                  </label>

                  <div style={{ display: 'grid', gap: 6 }}>
                    <span className="muted-s">Phương án trả lời (chọn 1 đáp án đúng)</span>
                    {q.options.map((opt, optIdx) => (
                      <div key={optIdx} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <input
                          type="radio"
                          name={`ans-${q.id}`}
                          checked={q.correctIndex === optIdx}
                          onChange={() => updateQuestion(q.id, { correctIndex: optIdx })}
                        />
                        <span style={{ width: 20, fontWeight: 600 }}>{String.fromCharCode(65 + optIdx)}.</span>
                        <input
                          style={{ flex: 1 }}
                          value={opt}
                          onChange={(e) => {
                            const nextOpts = q.options.map((o, i) => (i === optIdx ? e.target.value : o));
                            updateQuestion(q.id, { options: nextOpts });
                          }}
                        />
                        {q.options.length > 2 && (
                          <button
                            type="button"
                            className="btn btn-outline sm"
                            onClick={() => {
                              const nextOpts = q.options.filter((_, i) => i !== optIdx);
                              const nextCorrect = q.correctIndex === optIdx ? -1 : q.correctIndex > optIdx ? q.correctIndex - 1 : q.correctIndex;
                              updateQuestion(q.id, { options: nextOpts, correctIndex: nextCorrect });
                            }}
                          >
                            ×
                          </button>
                        )}
                      </div>
                    ))}
                    {q.options.length < 6 && (
                      <button
                        type="button"
                        className="btn btn-outline sm"
                        style={{ justifySelf: 'start' }}
                        onClick={() => updateQuestion(q.id, { options: [...q.options, ''] })}
                      >
                        + Thêm phương án
                      </button>
                    )}
                  </div>

                  <div className="academic-filters">
                    <label className="field" style={{ flex: 2 }}>
                      <span>Giải thích</span>
                      <input value={q.explanation} onChange={(e) => updateQuestion(q.id, { explanation: e.target.value })} placeholder="Giải thích đáp án đúng..." />
                    </label>
                    <label className="field">
                      <span>Bloom (1–6)</span>
                      <select value={q.bloomLevel} onChange={(e) => updateQuestion(q.id, { bloomLevel: Number(e.target.value) })}>
                        {[1, 2, 3, 4, 5, 6].map((b) => <option key={b} value={b}>Mức {b}</option>)}
                      </select>
                    </label>
                    <label className="field">
                      <span>Điểm</span>
                      <input type="number" min={0.5} step={0.5} style={{ width: 70 }} value={q.points} onChange={(e) => updateQuestion(q.id, { points: Number(e.target.value) || 1 })} />
                    </label>
                  </div>
                </article>
              );
            })}
          </div>

          <div className="review-toolbar" style={{ justifyContent: 'space-between' }}>
            <span className="muted-s">
              {errorCount > 0
                ? `Hãy sửa ${errorCount} câu còn lỗi trước khi đưa vào Quiz.`
                : `Sẵn sàng đưa ${questions.length} câu hỏi vào Quiz.`}
            </span>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn btn-accept"
                disabled={errorCount > 0 || questions.length === 0}
                onClick={() => void handleApplyMode('append')}
              >
                Gộp thêm vào Quiz hiện tại ({existingCount} + {questions.length})
              </button>
              <button
                type="button"
                className="btn btn-primary"
                disabled={errorCount > 0 || questions.length === 0}
                onClick={() => void handleApplyMode('replace')}
              >
                Thay thế toàn bộ câu hỏi
              </button>
            </div>
          </div>
        </section>
      )}
    </section>
  );
}
