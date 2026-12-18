import type { OutlineChapter } from '../../types';
import type { ChapterDisposition, PreviousSyllabusChapter } from '../../types/semesterAuthoring';

export function validateChapterDispositions(
  previous: PreviousSyllabusChapter[],
  targets: OutlineChapter[],
  decisions: ChapterDisposition[],
): string | undefined {
  const validTargets = new Set(targets.map((chapter) => chapter.id));
  for (const chapter of previous) {
    const decision = decisions.find((item) => item.chapterId === chapter.id);
    if (!decision) {
      if (chapter.requires_disposition && !validTargets.has(chapter.id)) return `Chọn phương án cho ${chapter.title}.`;
      continue;
    }
    if (decision.action === 'drop') continue;
    const destinations = decision.targetChapterIds;
    if (destinations.some((id) => !validTargets.has(id))) return `Chương đích của ${chapter.title} không hợp lệ.`;
    if (decision.action === 'split' && new Set(destinations).size < 2) return `Chọn ít nhất hai chương đích cho ${chapter.title}.`;
    if (decision.action === 'merge' && (destinations.length !== 1 || !decisions.some((item) =>
      item.chapterId !== chapter.id && item.action === 'merge' && item.targetChapterIds[0] === destinations[0],
    ))) return `Chọn cùng chương đích cho các chương được gộp với ${chapter.title}.`;
    const remaining = new Set((chapter.sources ?? []).flatMap((source) =>
      source.pages.map(({ page }) => JSON.stringify([source.sourceId, page])),
    ));
    for (const assignment of decision.sourceAssignments) {
      const { sourceId, startPage, endPage, targetChapterId } = assignment;
      if (!Number.isSafeInteger(startPage) || !Number.isSafeInteger(endPage) || startPage < 1 ||
        endPage < startPage || endPage - startPage >= remaining.size ||
        (targetChapterId !== null && !destinations.includes(targetChapterId))) {
        return `Dải trang hoặc chương đích không hợp lệ trong ${chapter.title}.`;
      }
      for (let page = startPage; page <= endPage; page += 1) {
        if (!remaining.delete(JSON.stringify([sourceId, page]))) return `Trang ${page} bị lặp hoặc không thuộc ${chapter.title}.`;
      }
    }
    if (remaining.size) return `Còn ${remaining.size} trang chưa được xử lý trong ${chapter.title}.`;
  }
}
