import type { KnowledgeGraphData } from '../../types';

// Local view models. The Core LMS contract for this workspace is pending.
export type Major = { id: string; code: string; name: string; faculty: string };
export type Subject = { id: string; code: string; name: string; credits: number; publishedGraph?: KnowledgeGraphData; publishedCourseId?: string };
export type Department = { id: string; name: string; subjectIds: string[] };
export type Program = { id: string; majorId: string; name: string; cohort: string; version: string; departments: Department[] };
export const relationLabels = {
  prerequisite: 'Tiên quyết',
  prior: 'Học trước',
  supporting: 'Bổ trợ',
  corequisite: 'Song hành',
} as const;
export type RelationKind = keyof typeof relationLabels;
export type Relation = { id: string; from: string; to: string; kind: RelationKind };
export const statusLabels = {
  draft: 'Bản nháp', submitted: 'Chờ xét duyệt', returned: 'Yêu cầu chỉnh sửa', published: 'Đã phát hành',
} as const;
export type ProgramVersion = {
  id: string;
  program: Program;
  revision: string;
  status: keyof typeof statusLabels;
  date: string;
  feedback?: string;
  submissionNote?: string;
  relations: Relation[];
};
export type GradeComponent = { name: string; weight: number };
export type GradeScheme = { subjectId: string; programId: string; version: string; components: GradeComponent[] };
export type AcademicCatalog = {
  majors: Major[];
  subjects: Subject[];
  programs: Program[];
  versions: ProgramVersion[];
  schemes: GradeScheme[];
  facultyAccounts: Array<{ id: string; name: string; scope: string }>;
  studentRecords: Array<{ id: string; code: string; name: string; major: string; cohort: string }>;
  terms: Array<{ id: string; code: string; name: string; startsOn: string; endsOn: string }>;
  sections: Array<{ id: string; code: string; name: string; termId: string; subjectId: string; lecturerId?: string }>;
  enrollments: Array<{ studentId: string; sectionId: string }>;
};

export type AcademicAction =
  | { type: 'major'; id?: string; code: string; name: string }
  | { type: 'program'; id?: string; majorId: string; name: string; cohort: string; version: string }
  | { type: 'group'; programId: string; subjectId: string; departmentId: string }
  | { type: 'grade'; programId: string; subjectId: string; components: GradeComponent[] }
  | { type: 'draft'; programId: string; note: string }
  | { type: 'relations'; versionId: string; revision: string; relations: Relation[] }
  | { type: 'submit'; versionId: string; revision: string; note: string }
  | { type: 'return'; versionId: string; revision: string; feedback: string }
  | { type: 'publish'; versionId: string; revision: string }
  | { type: 'scope'; id: string; scope: string }
  | { type: 'record'; id?: string; code: string; name: string; major: string; cohort: string }
  | { type: 'term'; id?: string; code: string; name: string; startsOn: string; endsOn: string }
  | { type: 'section'; id?: string; code: string; name: string; termId: string; subjectId: string; lecturerId?: string }
  | { type: 'enroll'; studentId: string; sectionId: string };

export function validateRelations(subjectIds: string[], relations: Relation[]): string[] {
  const allowed = new Set(subjectIds);
  const errors: string[] = [];
  const seen = new Set<string>();
  const outgoing = new Map<string, string[]>();
  for (const { from, to, kind } of relations) {
    if (!allowed.has(from) || !allowed.has(to) || from === to) {
      errors.push('Hai đầu quan hệ phải là hai học phần khác nhau trong phiên bản chương trình.');
      continue;
    }
    const ends = kind === 'corequisite' ? [from, to].sort() : [from, to];
    const key = JSON.stringify([kind, ...ends]);
    if (seen.has(key)) errors.push('Có quan hệ trùng trong bản nháp.');
    seen.add(key);
    if (kind === 'prerequisite' || kind === 'prior') {
      const targets = outgoing.get(from) ?? [];
      targets.push(to);
      outgoing.set(from, targets);
    }
  }

  const visiting = new Set<string>();
  const visited = new Set<string>();
  function visit(id: string): boolean {
    if (visiting.has(id)) return true;
    if (visited.has(id)) return false;
    visiting.add(id);
    if ((outgoing.get(id) ?? []).some(visit)) return true;
    visiting.delete(id);
    visited.add(id);
    return false;
  }
  if (subjectIds.some(visit)) errors.push('Các quan hệ tiên quyết và học trước tạo thành chu trình.');
  return [...new Set(errors)];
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
  prerequisite: 'PREREQUISITE', prior: 'PRIOR_STUDY', supporting: 'SUPPORTING', corequisite: 'COREQUISITE',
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
