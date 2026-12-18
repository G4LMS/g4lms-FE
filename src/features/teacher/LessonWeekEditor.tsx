import { useState } from 'react';
import type { ChapterLessonItem } from '../../types';

const WEEK_LABELS = {
  syllabus: 'Theo đề cương',
  confirmed: 'Đã xác nhận',
  needs_confirmation: 'Chờ xác nhận tuần',
  inherited: 'Kế thừa từ chương sở hữu',
};

export function LessonWeekEditor({ lesson, schedule, disabled, onSave }: {
  lesson: ChapterLessonItem;
  schedule: string[];
  disabled: boolean;
  onSave: (week: number) => Promise<void>;
}) {
  const [editedWeek, setEditedWeek] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const currentWeek = lesson.weekStatus === 'needs_confirmation' ? '' : String(lesson.defaultWeek ?? '');
  const value = editedWeek ?? currentWeek;
  const week = Number(value);
  const candidates = lesson.candidateWeeks ?? [];
  const inherited = lesson.weekStatus === 'inherited';

  async function save() {
    if (saving || disabled || !Number.isSafeInteger(week) || week < 1) return;
    setSaving(true);
    setError('');
    try {
      await onSave(week);
      setEditedWeek(null);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Không thể cập nhật tuần.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="lesson-card-details">
      <p className="muted-s">
        {lesson.weekStatus ? WEEK_LABELS[lesson.weekStatus] : 'Chưa có trạng thái xác nhận'}
        {currentWeek && ` · Tuần ${currentWeek}`}
      </p>
      {schedule.length > 0 && <p className="muted-s">Lịch chương trong đề cương: {schedule.join(', ')}</p>}
      {inherited ? <p className="muted-s">Mở chương sở hữu bài học để cập nhật lịch.</p> : (
        <div className="wizard-meta-row">
          <label>
            Tuần dự kiến{' '}
            {candidates.length ? (
              <select value={value} onChange={(event) => setEditedWeek(event.target.value)} disabled={saving || disabled}>
                <option value="">Chọn tuần</option>
                {[...new Set([...candidates, ...(currentWeek ? [Number(currentWeek)] : [])])].map((candidate) =>
                  <option key={candidate} value={candidate}>{candidate}</option>
                )}
              </select>
            ) : (
              <input type="number" min={1} step={1} value={value}
                onChange={(event) => setEditedWeek(event.target.value)} disabled={saving || disabled} />
            )}
          </label>
          <button type="button" className="btn btn-outline sm" onClick={() => void save()}
            disabled={disabled || saving || !Number.isSafeInteger(week) || week < 1 || value === currentWeek}>
            {saving ? 'Đang lưu…' : 'Xác nhận tuần'}
          </button>
        </div>
      )}
      {error && <p className="form-error" role="alert">{error}</p>}
    </div>
  );
}
