import type { CourseOutlineData } from '../../types';

export function OutlineScheduleEditor({ outline, disabled, onChange }: {
  outline: CourseOutlineData;
  disabled: boolean;
  onChange: (sessions: NonNullable<CourseOutlineData['sessions']>) => void;
}) {
  const sessions = outline.sessions ?? [];
  return (
    <section className="wizard-block">
      <h4>Lịch dự kiến từ đề cương</h4>
      {!sessions.length && <p className="muted-s">Đề cương chưa có lịch rõ ràng. Có thể thêm dòng theo kế hoạch của lớp.</p>}
      {sessions.map((session, index) => {
        const patch = (changes: Partial<typeof session>) =>
          onChange(sessions.map((current, position) => position === index ? { ...current, ...changes } : current));
        return (
          <fieldset key={index} className="wizard-edit-inline" disabled={disabled}>
            <label>Nhãn tuần hoặc dải tuần <input value={session.label} onChange={(event) => patch({ label: event.target.value })} /></label>
            <label>Chủ đề dự kiến <input value={session.title} onChange={(event) => patch({ title: event.target.value })} /></label>
            {(session.topics ?? []).map((topic, topicIndex) => (
              <div className="wizard-meta-row" key={topicIndex}>
                <label>Chương{' '}
                  <select value={topic.chapter_id} onChange={(event) => patch({
                    topics: session.topics?.map((item, position) => position === topicIndex
                      ? { ...item, chapter_id: event.target.value } : item),
                  })}>
                    {!outline.chapters.some((chapter) => chapter.id === topic.chapter_id) &&
                      <option value={topic.chapter_id}>{topic.chapter_id || 'Chọn chương'}</option>}
                    {outline.chapters.map((chapter) => <option key={chapter.id} value={chapter.id}>{chapter.title}</option>)}
                  </select>
                </label>
                <label>Nội dung <input value={topic.title} onChange={(event) => patch({
                  topics: session.topics?.map((item, position) => position === topicIndex
                    ? { ...item, title: event.target.value } : item),
                })} /></label>
                {!disabled && <button type="button" className="btn btn-outline sm" onClick={() =>
                  patch({ topics: session.topics?.filter((_, position) => position !== topicIndex) })}>Bỏ chủ đề</button>}
              </div>
            ))}
            {!disabled && (
              <div className="wizard-meta-row">
                <button type="button" className="btn btn-outline sm" disabled={!outline.chapters.length} onClick={() =>
                  patch({ topics: [...(session.topics ?? []), { chapter_id: outline.chapters[0].id, title: '' }] })}>Thêm chủ đề</button>
                <button type="button" className="btn btn-outline sm" onClick={() =>
                  onChange(sessions.filter((_, position) => position !== index))}>Bỏ dòng lịch</button>
              </div>
            )}
          </fieldset>
        );
      })}
      {!disabled && <button type="button" className="btn btn-outline sm" onClick={() =>
        onChange([...sessions, { label: '', title: '', topics: [] }])}>Thêm dòng lịch</button>}
    </section>
  );
}
