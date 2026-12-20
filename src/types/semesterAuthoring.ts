import type { CourseOutlineData, GraphCitation } from './index';

export interface CrossCourseComparisonInput {
  expectedRevision: number;
  targetCourseId: string;
  targetReleaseId: string;
  pairLimit?: number;
}

export type CrossCourseDecisions = Record<string, 'approved' | 'rejected'>;

export interface CrossCourseEdge {
  id: string;
  sourceName: string;
  targetName: string;
  sourceEvidence: GraphCitation[];
  targetEvidence: GraphCitation[];
  decision?: 'approved' | 'rejected' | 'pending';
}

export interface CycleRepairProposal {
  fingerprint: string;
  cyclePath: string[];
  edges?: Array<{ sourceName: string; targetName: string; evidence: GraphCitation[] }>;
}

export interface ChapterSourceAssignment {
  sourceId: string;
  startPage: number;
  endPage: number;
  targetChapterId: string | null;
}

export interface ChapterDisposition {
  chapterId: string;
  action: 'split' | 'merge' | 'drop';
  targetChapterIds: string[];
  note: string;
  sourceAssignments: ChapterSourceAssignment[];
}

export interface PreviousSyllabusChapter {
  id: string;
  title: string;
  requires_disposition?: boolean;
  sources?: Array<{ sourceId: string; documentId?: string; pages: Array<{ page: number }> }>;
}

export interface SyllabusRevision {
  revision?: number;
  sourceSha256?: string;
  outline?: CourseOutlineData;
  loMapping?: Record<string, string | string[] | null>;
  previous_chapters?: PreviousSyllabusChapter[];
  last_syllabus_impact?: { retired_chapter_ids?: string[]; review_chapter_ids?: string[] };
}

export interface SyllabusRevisionApproval {
  expectedRevision: number;
  sourceSha256: string;
  loMapping: NonNullable<SyllabusRevision['loMapping']>;
  outline: CourseOutlineData;
  chapterChanges: ChapterDisposition[];
}
