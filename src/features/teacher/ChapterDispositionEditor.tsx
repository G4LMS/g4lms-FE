import { useEffect, useState } from 'react';
import { api } from '../../api/client';
import type { OutlineChapter } from '../../types';
import type { ChapterDisposition, PreviousSyllabusChapter } from '../../types/semesterAuthoring';

export function ChapterDispositionEditor({ courseId, chapter, targets, decision, onChange }: {
  courseId: string;
  chapter: PreviousSyllabusChapter;
  targets: OutlineChapter[];
  decision?: ChapterDisposition;
  onChange: (decision: ChapterDisposition | undefined) => void;
}) {
  const [pdf, setPdf] = useState<{ url: string; page: number }>();
  const [pdfError, setPdfError] = useState('');
  const [pdfLoading, setPdfLoading] = useState(false);
  useEffect(() => () => { if (pdf) URL.revokeObjectURL(pdf.url); }, [pdf]);

  async function openPdf(documentId: string, page: number) {
    setPdfLoading(true);
    setPdfError('');
    try {
      const file = await api.getAuthoringSourcePdf(courseId, documentId);
      if (!(file instanceof Blob)) throw new Error('Máy chủ chưa trả về PDF nguồn.');
      setPdf({ url: URL.createObjectURL(file), page });
    } catch (reason) {
      setPdfError(reason instanceof Error ? reason.message : 'Không mở được PDF nguồn.');
    } finally {
      setPdfLoading(false);
    }
  }

  return (
    <fieldset className="wizard-edit-inline">
      <legend>{chapter.title} ({chapter.id})</legend>
      <label>
        Phương án{' '}
        <select value={decision?.action ?? ''} onChange={(event) => {
          const action = event.target.value as ChapterDisposition['action'] | '';
          onChange(action ? { chapterId: chapter.id, action, targetChapterIds: [], note: '', sourceAssignments: [] } : undefined);
        }}>
          <option value="">Giữ chương hiện có</option>
          <option value="split">Tách chương</option>
          <option value="merge">Gộp chương</option>
          <option value="drop">Bỏ chương và lưu trữ học liệu</option>
        </select>
      </label>
      {decision && (
        <>
          <label>Ghi chú <input value={decision.note} onChange={(event) => onChange({ ...decision, note: event.target.value })} /></label>
          {decision.action !== 'drop' && (
            <>
              <label>Chương đích{' '}
                <select multiple={decision.action === 'split'}
                  value={decision.action === 'split' ? decision.targetChapterIds : (decision.targetChapterIds[0] ?? '')}
                  onChange={(event) => onChange({
                    ...decision,
                    targetChapterIds: Array.from(event.target.selectedOptions, (option) => option.value).filter(Boolean),
                  })}>
                  {decision.action === 'merge' && <option value="">Chọn chương đích</option>}
                  {targets.map((target) => <option key={target.id} value={target.id}>{target.title}</option>)}
                </select>
              </label>
              {decision.sourceAssignments.map((assignment, index) => {
                const change = (patch: Partial<typeof assignment>) => onChange({
                  ...decision,
                  sourceAssignments: decision.sourceAssignments.map((item, position) => position === index ? { ...item, ...patch } : item),
                });
                return (
                  <div className="wizard-meta-row" key={index}>
                    <label>Nguồn{' '}
                      <select value={assignment.sourceId} onChange={(event) => change({ sourceId: event.target.value })}>
                        {(chapter.sources ?? []).map((source) => <option key={source.sourceId} value={source.sourceId}>{source.sourceId}</option>)}
                      </select>
                    </label>
                    <label>Từ trang <input type="number" min={1} value={assignment.startPage || ''} onChange={(event) => change({ startPage: Number(event.target.value) })} /></label>
                    <label>Đến trang <input type="number" min={1} value={assignment.endPage || ''} onChange={(event) => change({ endPage: Number(event.target.value) })} /></label>
                    <label>Đưa vào{' '}
                      <select value={assignment.targetChapterId ?? ''} onChange={(event) => change({ targetChapterId: event.target.value || null })}>
                        <option value="">Lưu trữ</option>
                        {targets.filter((target) => decision.targetChapterIds.includes(target.id)).map((target) =>
                          <option key={target.id} value={target.id}>{target.title}</option>
                        )}
                      </select>
                    </label>
                    <button type="button" className="btn btn-outline sm" onClick={() => onChange({
                      ...decision, sourceAssignments: decision.sourceAssignments.filter((_, position) => position !== index),
                    })}>Bỏ dải</button>
                  </div>
                );
              })}
              {(chapter.sources ?? []).map((source) => (
                <div key={source.sourceId} className="wizard-meta-row">
                  <span>{source.sourceId} · Trang {source.pages.map(({ page }) => page).join(', ')}</span>
                  {source.documentId && <button type="button" className="btn btn-outline sm" disabled={pdfLoading}
                    onClick={() => void openPdf(source.documentId!, source.pages[0]?.page ?? 1)}>Xem PDF</button>}
                  {!!source.pages.length && <button type="button" className="btn btn-outline sm" onClick={() => onChange({
                    ...decision,
                    sourceAssignments: [...decision.sourceAssignments,
                      { sourceId: source.sourceId, startPage: source.pages[0].page, endPage: source.pages[0].page, targetChapterId: null }],
                  })}>Thêm dải trang</button>}
                </div>
              ))}
            </>
          )}
        </>
      )}
      {pdfError && <p className="form-error" role="alert">{pdfError}</p>}
      {pdf && <div>
        <button type="button" className="btn btn-outline sm" onClick={() => setPdf(undefined)}>Đóng PDF</button>
        <iframe title={`PDF nguồn ${chapter.title}`} src={`${pdf.url}#page=${pdf.page}`}
          style={{ width: '100%', height: 480, border: '1px solid var(--line)' }} />
      </div>}
    </fieldset>
  );
}
