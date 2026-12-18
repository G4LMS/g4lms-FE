export const targets = [{ id: 'new-a' }, { id: 'new-b' }];
export const old = {
  id: 'old',
  title: 'Chương cũ',
  requires_disposition: true,
  sources: [{ sourceId: 'slides', pages: [{ page: 2 }, { page: 3 }, { page: 4 }] }],
};
export const split = {
  chapterId: 'old', action: 'split', targetChapterIds: ['new-a', 'new-b'], note: '',
  sourceAssignments: [
    { sourceId: 'slides', startPage: 2, endPage: 2, targetChapterId: 'new-a' },
    { sourceId: 'slides', startPage: 3, endPage: 3, targetChapterId: 'new-b' },
    { sourceId: 'slides', startPage: 4, endPage: 4, targetChapterId: null },
  ],
};

export const second = { id: 'second', title: 'Chương thứ hai' };
export const merge = { ...split, action: 'merge', targetChapterIds: ['new-a'], sourceAssignments: [
  { sourceId: 'slides', startPage: 2, endPage: 4, targetChapterId: 'new-a' },
] };
export const secondMerge = { ...merge, chapterId: second.id, sourceAssignments: [] };

export const drop = { chapterId: old.id, action: 'drop', targetChapterIds: [], note: '', sourceAssignments: [] };
