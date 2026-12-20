import type { KnowledgeGraphData, User } from '../../types';

// Local view models. The Core LMS contract for this workspace is pending.
export type Faculty = { id: string; code: string; name: string };
export type Major = { id: string; code: string; name: string; faculty: string; archived?: boolean };
export type PublishedCourseGraphMeta = {
  publicationId: string;
  releaseNo: number;
  effectiveTermNo: number;
  conceptCount: number;
  loCount: number;
  publishedAt: string;
  changeClass?: string;
};
export type Subject = {
  id: string;
  code: string;
  name: string;
  credits: number;
  courseType?: 'required' | 'elective';
  knowledgeBlock?: string;
  description?: string;
  assignedTeacherIds?: string[];
  archived?: boolean;
  graphStatus?: 'none' | 'draft' | 'published';
  publishedCourseGraph?: PublishedCourseGraphMeta;
  needsBridgeReview?: boolean;
  publishedGraph?: KnowledgeGraphData;
  publishedCourseId?: string;
};
export type Department = { id: string; name: string; subjectIds: string[]; archived?: boolean };
export type Program = {
  id: string;
  majorId: string;
  name: string;
  cohort: string;
  version: string;
  departments: Department[];
  plannedSemesters?: Record<string, number>;
};
export type CrossCourseBridge = {
  id: string;
  fromCourseId: string;
  fromConcept: string;
  toCourseId: string;
  toConcept: string;
  evidence: string;
  status: 'pending' | 'approved' | 'rejected';
  source?: 'ai' | 'teacher' | 'manual';
};
export type WorkflowNotification = {
  id: string;
  targetRole: 'admin' | 'faculty' | 'teacher';
  facultyScope?: string;
  title: string;
  body: string;
  link?: string;
  createdAt: string;
  read: boolean;
};

export const relationLabels = {
  prerequisite: 'Tiên quyết (TQ)',
  corequisite: 'Song hành (SH)',
  supporting: 'Khuyến nghị (KN)',
} as const;

export type RelationKind = keyof typeof relationLabels;

export const relationCodes: Record<RelationKind, 'TQ' | 'SH' | 'KN'> = {
  prerequisite: 'TQ',
  corequisite: 'SH',
  supporting: 'KN',
};

export type Relation = { id: string; from: string; to: string; kind: RelationKind };

export type ConditionGroup = {
  operator: 'AND' | 'OR';
  conditions: Array<{ subjectId: string; kind: RelationKind }>;
};

export function formatConditionRule(
  rule: ConditionGroup | undefined,
  subjectCodeMap: Map<string, string>,
): string {
  if (!rule || rule.conditions.length === 0) return '';
  const parts = rule.conditions.map(
    (item) => `${relationCodes[item.kind]}[${subjectCodeMap.get(item.subjectId) ?? item.subjectId}]`,
  );
  return `${rule.operator}(${parts.join(', ')})`;
}

export const statusLabels = {
  draft: 'Bản nháp',
  submitted: 'Chờ xét duyệt',
  returned: 'Yêu cầu chỉnh sửa',
  published: 'Đã phát hành',
} as const;

export type ProgramVersion = {
  id: string;
  program: Program;
  revision: string;
  status: keyof typeof statusLabels;
  date: string;
  feedback?: string;
  submissionNote?: string;
  submittedBy?: string;
  submittedAt?: string;
  publishedBy?: string;
  publishedAt?: string;
  fingerprint?: string;
  relations: Relation[];
  prerequisiteRules?: Record<string, ConditionGroup>;
};

export type GradeComponent = {
  id?: string;
  name: string;
  category?: 'attendance' | 'assignment' | 'quiz' | 'midterm' | 'final' | 'project' | 'other';
  weight: number;
};
export type GradeScheme = { subjectId: string; programId: string; version: string; components: GradeComponent[] };
export type AcademicCatalog = {
  faculties: Faculty[];
  majors: Major[];
  subjects: Subject[];
  programs: Program[];
  versions: ProgramVersion[];
  schemes: GradeScheme[];
  bridges: CrossCourseBridge[];
  notifications: WorkflowNotification[];
  facultyAccounts: Array<{ id: string; name: string; scope: string }>;
  studentRecords: Array<{ id: string; code: string; name: string; major: string; cohort: string }>;
  terms: Array<{ id: string; code: string; name: string; startsOn: string; endsOn: string }>;
  sections: Array<{ id: string; code: string; name: string; termId: string; subjectId: string; lecturerId?: string }>;
  enrollments: Array<{ studentId: string; sectionId: string }>;
};

export type AcademicAction =
  | { type: 'faculty'; id?: string; code: string; name: string }
  | { type: 'facultyDelete'; id: string }
  | { type: 'major'; id?: string; code: string; name: string; faculty?: string }
  | { type: 'majorArchive'; id: string; archived: boolean }
  | { type: 'majorDelete'; id: string }
  | { type: 'program'; id?: string; majorId: string; name: string; cohort: string; version: string; createDraft?: boolean }
  | { type: 'programClone'; sourceProgramId: string; cohort: string; version: string; name?: string }
  | { type: 'programDelete'; id: string }
  | { type: 'department'; programId: string; id?: string; name: string }
  | { type: 'departmentDelete'; programId: string; departmentId: string }
  | {
      type: 'subject';
      id?: string;
      code: string;
      name: string;
      credits: number;
      courseType?: 'required' | 'elective';
      knowledgeBlock?: string;
      description?: string;
      assignedTeacherIds?: string[];
      addToProgramId?: string;
      departmentId?: string;
      plannedSemester?: number;
    }
  | { type: 'subjectArchive'; id: string; archived: boolean }
  | { type: 'subjectDelete'; id: string }
  | { type: 'subjectClearBridgeReview'; id: string }
  | {
      type: 'subjectImport';
      programId?: string;
      departmentId?: string;
      items: Array<{ code: string; name: string; credits: number; courseType?: 'required' | 'elective'; knowledgeBlock?: string; plannedSemester?: number }>;
    }
  | { type: 'programAddSubject'; programId: string; subjectId: string; departmentId: string; plannedSemester?: number }
  | { type: 'programRemoveSubject'; programId: string; subjectId: string }
  | { type: 'programSetSemester'; programId: string; subjectId: string; semester: number }
  | { type: 'group'; programId: string; subjectId: string; departmentId: string }
  | { type: 'grade'; programId: string; subjectId: string; components: GradeComponent[] }
  | { type: 'draft'; programId: string; note: string }
  | {
      type: 'relations';
      versionId: string;
      revision: string;
      relations: Relation[];
      prerequisiteRules?: Record<string, ConditionGroup>;
    }
  | { type: 'submit'; versionId: string; revision: string; note: string }
  | { type: 'withdraw'; versionId: string; revision: string }
  | { type: 'versionDelete'; versionId: string }
  | { type: 'return'; versionId: string; revision: string; feedback: string }
  | { type: 'publish'; versionId: string; revision: string; fingerprint?: string }
  | { type: 'bridgeUpsert'; bridge: CrossCourseBridge }
  | { type: 'bridgeReview'; bridgeId: string; status: 'approved' | 'rejected' }
  | { type: 'bridgeDelete'; bridgeId: string }
  | { type: 'notificationRead'; id: string }
  | { type: 'scope'; id: string; scope: string }
  | { type: 'record'; id?: string; code: string; name: string; major: string; cohort: string }
  | { type: 'term'; id?: string; code: string; name: string; startsOn: string; endsOn: string }
  | { type: 'termDelete'; id: string }
  | { type: 'section'; id?: string; code: string; name: string; termId: string; subjectId: string; lecturerId?: string }
  | { type: 'sectionDelete'; id: string }
  | { type: 'enroll'; studentId: string; sectionId: string }
  | { type: 'resetSeed' };

export type SemesterConflict = {
  relationId: string;
  fromId: string;
  toId: string;
  fromSemester: number;
  toSemester: number;
  kind: RelationKind;
  message: string;
};

export function findSemesterConflicts(
  relations: Relation[],
  plannedSemesters: Record<string, number> | undefined,
  subjectCodeMap: Map<string, string>,
): SemesterConflict[] {
  if (!plannedSemesters) return [];
  const conflicts: SemesterConflict[] = [];
  for (const rel of relations) {
    if (rel.kind !== 'prerequisite') continue;
    const fromSem = plannedSemesters[rel.from];
    const toSem = plannedSemesters[rel.to];
    if (typeof fromSem === 'number' && typeof toSem === 'number' && fromSem >= toSem) {
      const fromCode = subjectCodeMap.get(rel.from) ?? rel.from;
      const toCode = subjectCodeMap.get(rel.to) ?? rel.to;
      conflicts.push({
        relationId: rel.id,
        fromId: rel.from,
        toId: rel.to,
        fromSemester: fromSem,
        toSemester: toSem,
        kind: rel.kind,
        message: `${fromCode} (HK${fromSem}) là ${relationCodes[rel.kind]} của ${toCode} (HK${toSem})`,
      });
    }
  }
  return conflicts;
}

// TODO(BE-CONTRACT): Replace localStorage mock adapter once Core LMS implements FR02 / UC-DT-01..03.
// TODO(BE-CONTRACT): Enforce unique (majorId, cohort) constraint on Core LMS backend so each cohort has exactly 1 program & 1 graph.
export function dedupeProgramsByCohort(programs: Program[]): Program[] {
  const seen = new Set<string>();
  return programs.filter((program) => {
    const key = `${program.majorId}::${program.cohort.trim()}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function dedupeVersionsByCohort(versions: ProgramVersion[]): ProgramVersion[] {
  const byCohort = new Map<string, ProgramVersion>();
  for (const v of versions) {
    const key = `${v.program.majorId}::${v.program.cohort.trim()}`;
    const current = byCohort.get(key);
    if (!current || (current.status !== 'published' && v.status === 'published')) {
      byCohort.set(key, v);
    }
  }
  return [...byCohort.values()];
}

export interface AcademicProgramRepository {
  getCatalog(user: User): Promise<AcademicCatalog> | AcademicCatalog;
  mutate(user: User, action: AcademicAction): Promise<AcademicCatalog> | AcademicCatalog;
}

export type RelationValidationResult = {
  errors: string[];
  cyclePath: string[];
  cycleEdgeIds: string[];
};

export function validateRelationsDetailed(subjectIds: string[], relations: Relation[]): RelationValidationResult {
  const allowed = new Set(subjectIds);
  const errors: string[] = [];
  const seen = new Set<string>();
  const outgoing = new Map<string, Array<{ to: string; edgeId: string }>>();

  for (const { id, from, to, kind } of relations) {
    if (!allowed.has(from) || !allowed.has(to) || from === to) {
      errors.push('Hai đầu quan hệ phải là hai học phần khác nhau trong phiên bản chương trình.');
      continue;
    }
    const ends = kind === 'corequisite' ? [from, to].sort() : [from, to];
    const key = JSON.stringify([kind, ...ends]);
    if (seen.has(key)) errors.push('Có quan hệ trùng trong bản nháp.');
    seen.add(key);
    if (kind === 'prerequisite') {
      const targets = outgoing.get(from) ?? [];
      targets.push({ to, edgeId: id });
      outgoing.set(from, targets);
    }
  }

  const state = new Map<string, 'visiting' | 'visited'>();
  const stack: Array<{ nodeId: string; viaEdgeId?: string }> = [];
  let cyclePath: string[] = [];
  let cycleEdgeIds: string[] = [];

  function dfs(nodeId: string): boolean {
    const current = state.get(nodeId);
    if (current === 'visiting') return true;
    if (current === 'visited') return false;

    state.set(nodeId, 'visiting');
    for (const edge of outgoing.get(nodeId) ?? []) {
      const edgeState = state.get(edge.to);
      if (edgeState === 'visiting') {
        const startIdx = stack.findIndex((entry) => entry.nodeId === edge.to);
        const loopEntries = startIdx >= 0 ? stack.slice(startIdx) : [];
        cyclePath = [...loopEntries.map((entry) => entry.nodeId), edge.to];
        cycleEdgeIds = [
          ...loopEntries.slice(1).map((entry) => entry.viaEdgeId).filter((val): val is string => Boolean(val)),
          edge.edgeId,
        ];
        return true;
      }
      if (edgeState !== 'visited') {
        stack.push({ nodeId: edge.to, viaEdgeId: edge.edgeId });
        if (dfs(edge.to)) return true;
        stack.pop();
      }
    }
    state.set(nodeId, 'visited');
    return false;
  }

  for (const id of subjectIds) {
    if (state.has(id)) continue;
    stack.push({ nodeId: id });
    if (dfs(id)) {
      errors.push('Các quan hệ tiên quyết (TQ) tạo thành chu trình.');
      break;
    }
    stack.pop();
  }

  return {
    errors: [...new Set(errors)],
    cyclePath,
    cycleEdgeIds: [...new Set(cycleEdgeIds)],
  };
}

export function validateRelations(subjectIds: string[], relations: Relation[]): string[] {
  return validateRelationsDetailed(subjectIds, relations).errors;
}

export type ProgramDiffItem = {
  kind: 'added' | 'changed' | 'removed';
  category: 'relation' | 'rule' | 'department';
  summary: string;
  detail?: string;
};

export function diffProgramVersions(
  draft: ProgramVersion,
  published: ProgramVersion | undefined,
  subjects: Subject[],
): ProgramDiffItem[] {
  const codeMap = new Map(subjects.map((item) => [item.id, item.code]));
  const items: ProgramDiffItem[] = [];
  const labelOf = (id: string) => codeMap.get(id) ?? id;

  if (!published) {
    for (const rel of draft.relations) {
      items.push({
        kind: 'added',
        category: 'relation',
        summary: `${relationCodes[rel.kind]}: ${labelOf(rel.from)} → ${labelOf(rel.to)}`,
        detail: 'Quan hệ mới (chưa có phiên bản phát hành trước đó)',
      });
    }
    for (const [targetId, rule] of Object.entries(draft.prerequisiteRules ?? {})) {
      const formatted = formatConditionRule(rule, codeMap);
      if (formatted) {
        items.push({
          kind: 'added',
          category: 'rule',
          summary: `${labelOf(targetId)}: ${formatted}`,
        });
      }
    }
    return items;
  }

  const keyOf = (rel: Relation) => `${rel.from}->${rel.to}`;
  const pubRelMap = new Map(published.relations.map((rel) => [keyOf(rel), rel]));
  const draftRelMap = new Map(draft.relations.map((rel) => [keyOf(rel), rel]));

  for (const [key, rel] of draftRelMap) {
    const prev = pubRelMap.get(key);
    if (!prev) {
      items.push({
        kind: 'added',
        category: 'relation',
        summary: `${relationCodes[rel.kind]}: ${labelOf(rel.from)} → ${labelOf(rel.to)}`,
      });
    } else if (prev.kind !== rel.kind) {
      items.push({
        kind: 'changed',
        category: 'relation',
        summary: `${labelOf(rel.from)} → ${labelOf(rel.to)}: ${relationCodes[prev.kind]} → ${relationCodes[rel.kind]}`,
      });
    }
  }
  for (const [key, prev] of pubRelMap) {
    if (!draftRelMap.has(key)) {
      items.push({
        kind: 'removed',
        category: 'relation',
        summary: `${relationCodes[prev.kind]}: ${labelOf(prev.from)} → ${labelOf(prev.to)}`,
      });
    }
  }

  const draftRules = draft.prerequisiteRules ?? {};
  const pubRules = published.prerequisiteRules ?? {};
  const allRuleTargets = new Set([...Object.keys(draftRules), ...Object.keys(pubRules)]);
  for (const targetId of allRuleTargets) {
    const nextText = formatConditionRule(draftRules[targetId], codeMap);
    const prevText = formatConditionRule(pubRules[targetId], codeMap);
    if (!prevText && nextText) {
      items.push({ kind: 'added', category: 'rule', summary: `${labelOf(targetId)}: ${nextText}` });
    } else if (prevText && !nextText) {
      items.push({ kind: 'removed', category: 'rule', summary: `${labelOf(targetId)}: ${prevText}` });
    } else if (prevText !== nextText) {
      items.push({
        kind: 'changed',
        category: 'rule',
        summary: `${labelOf(targetId)}: ${prevText} → ${nextText}`,
      });
    }
  }

  const pubDeptMap = new Map<string, string>();
  for (const dept of published.program.departments) {
    for (const sid of dept.subjectIds) pubDeptMap.set(sid, dept.name);
  }
  for (const dept of draft.program.departments) {
    for (const sid of dept.subjectIds) {
      const prevDept = pubDeptMap.get(sid);
      if (prevDept && prevDept !== dept.name) {
        items.push({
          kind: 'changed',
          category: 'department',
          summary: `${labelOf(sid)}: ${prevDept} → ${dept.name}`,
        });
      } else if (!prevDept) {
        items.push({
          kind: 'added',
          category: 'department',
          summary: `${labelOf(sid)} → ${dept.name}`,
        });
      }
    }
  }

  return items;
}

export function validateGradeScheme(components: GradeComponent[]): string | undefined {
  if (!components.length || components.some(({ name, weight }) =>
    !name.trim() || !Number.isFinite(weight) || weight <= 0 || weight > 100)) {
    return 'Nhập tên thành phần và tỷ trọng lớn hơn 0, tối đa 100%.';
  }
  if (new Set(components.map(({ name }) => name.trim().toLocaleLowerCase('vi'))).size !== components.length) {
    return 'Tên thành phần điểm bị trùng.';
  }
  if (Math.abs(components.reduce((total, { weight }) => total + weight, 0) - 100) > 0.00001) {
    return 'Tổng tỷ trọng phải bằng 100%.';
  }
}

const edgeTypes: Record<RelationKind, string> = {
  prerequisite: 'PREREQUISITE', supporting: 'SUPPORTING', corequisite: 'COREQUISITE',
};

export function toProgramGraph(major: Major, program: Program, subjects: Subject[], relations: Relation[]): KnowledgeGraphData {
  const nodes: KnowledgeGraphData['nodes'] = [
    { id: 'major', name: major.name, type: 'AcademicMajor', description: major.faculty },
    { id: 'program', name: program.name, type: 'AcademicProgram', description: `Khóa ${program.cohort} · ${program.version}` },
  ];
  const edges: KnowledgeGraphData['edges'] = [{ source: 'program', target: 'major', type: 'PART_OF' }];
  const byId = new Map(subjects.map((subject) => [subject.id, subject]));
  const included = new Set<string>();
  for (const department of program.departments) {
    const groupId = `department:${department.id}`;
    nodes.push({ id: groupId, name: department.name, type: 'AcademicDepartment' });
    edges.push({ source: groupId, target: 'program', type: 'PART_OF' });
    for (const id of department.subjectIds) {
      const subject = byId.get(id);
      if (!subject) continue;
      if (!included.has(id)) {
        included.add(id);
        nodes.push({ id: `subject:${id}`, name: `${subject.code} · ${subject.name}`, type: 'AcademicSubject',
          description: `${subject.credits} tín chỉ` });
      }
      edges.push({ source: `subject:${id}`, target: groupId, type: 'PART_OF' });
    }
  }
  for (const { from, to, kind } of relations) {
    if (included.has(from) && included.has(to)) {
      edges.push({ source: `subject:${from}`, target: `subject:${to}`, type: edgeTypes[kind] });
    }
  }
  return { nodes, edges };
}
