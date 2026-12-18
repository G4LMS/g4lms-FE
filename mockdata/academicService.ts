import type { KnowledgeGraphData, User } from '../src/types';
import {
  validateGradeScheme,
  validateRelations,
  type AcademicAction,
  type AcademicCatalog,
  type AcademicProgramRepository,
  type GradeComponent,
  type ProgramVersion,
  type PublishedCourseGraphMeta,
} from '../src/features/academic/model';
import { academicFixtures } from './academicFixtures';

const key = 'g4lms.mock.academic.v3';

function read(): AcademicCatalog {
  const stored = localStorage.getItem(key);
  if (!stored) return structuredClone(academicFixtures);
  const parsed = JSON.parse(stored) as AcademicCatalog;
  return {
    ...structuredClone(academicFixtures),
    ...parsed,
    faculties: parsed.faculties ?? structuredClone(academicFixtures.faculties),
    bridges: parsed.bridges ?? structuredClone(academicFixtures.bridges),
    notifications: parsed.notifications ?? structuredClone(academicFixtures.notifications),
  };
}

function nowFormatted() {
  return new Intl.DateTimeFormat('vi-VN', {
    timeZone: 'Asia/Bangkok',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date());
}

function computeFingerprint(version: ProgramVersion): string {
  const relCount = version.relations.length;
  const ruleCount = Object.keys(version.prerequisiteRules ?? {}).length;
  return `fp-${version.revision}-${relCount}e-${ruleCount}r`;
}

function scope(catalog: AcademicCatalog, user: User) {
  return catalog.facultyAccounts.find((account) => account.id === user.id)?.scope;
}

function withinScope(catalog: AcademicCatalog, user: User): AcademicCatalog {
  if (user.role === 'admin') {
    return {
      ...catalog,
      versions: catalog.versions.filter((version) => version.status !== 'draft'),
      notifications: catalog.notifications.filter((n) => n.targetRole === 'admin'),
    };
  }
  requireCondition(user.role === 'faculty', 'Tài khoản không có quyền truy cập dữ liệu học vụ.');
  const faculty = scope(catalog, user);
  const majors = catalog.majors.filter((major) => major.faculty === faculty);
  const programs = catalog.programs.filter((program) => majors.some((major) => major.id === program.majorId));
  const versions = catalog.versions.filter((version) => programs.some((program) => program.id === version.program.id));
  const programSubjectIds = new Set([...programs, ...versions.map((version) => version.program)]
    .flatMap((program) => program.departments.flatMap((department) => department.subjectIds)));
  const subjects = catalog.subjects.filter((subject) => programSubjectIds.has(subject.id) || !subject.archived);
  const subjectIds = new Set(subjects.map((subject) => subject.id));
  const bridges = catalog.bridges.filter((b) => subjectIds.has(b.fromCourseId) || subjectIds.has(b.toCourseId));
  const notifications = catalog.notifications.filter(
    (n) => n.targetRole === 'faculty' && (!n.facultyScope || n.facultyScope === faculty),
  );
  return {
    faculties: catalog.faculties,
    majors,
    programs,
    versions,
    subjects,
    schemes: catalog.schemes.filter((scheme) => programs.some((program) => program.id === scheme.programId)),
    bridges,
    notifications,
    facultyAccounts: [],
    studentRecords: [],
    terms: [],
    sections: [],
    enrollments: [],
  };
}

function requireCondition(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

function upsert<T extends { id: string }>(items: T[], record: T) {
  const index = items.findIndex((item) => item.id === record.id);
  if (index < 0) items.push(record);
  else items[index] = record;
}

export const getAcademicCatalog = (user: User) => withinScope(read(), user);
export const getFacultyScope = (user: User) => scope(read(), user);

export function getFacultyNames(): string[] {
  const catalog = read();
  const names = catalog.faculties.map((f) => f.name).filter(Boolean);
  return names.length ? names : academicFixtures.faculties.map((f) => f.name);
}

export function resetAcademicCatalog(): AcademicCatalog {
  localStorage.removeItem(key);
  const fresh = structuredClone(academicFixtures);
  localStorage.setItem(key, JSON.stringify(fresh));
  return fresh;
}

export function getCourseGradeScheme(courseId: string): { components: GradeComponent[]; programId?: string; version?: string } | null {
  try {
    const raw = localStorage.getItem(`g4lms.mock.grade.${courseId}`);
    if (raw) {
      const parsed = JSON.parse(raw) as { components?: GradeComponent[]; programId?: string; version?: string };
      if (Array.isArray(parsed.components) && parsed.components.length) {
        return { components: parsed.components, programId: parsed.programId, version: parsed.version };
      }
    }
  } catch {
    // ignore invalid JSON
  }
  const catalog = read();
  const subject = catalog.subjects.find((s) => s.publishedCourseId === courseId || s.code === courseId || s.id === courseId);
  if (!subject) return null;
  const scheme = catalog.schemes.find((sc) => sc.subjectId === subject.id);
  return scheme ? { components: scheme.components, programId: scheme.programId, version: scheme.version } : null;
}

export function notifyCourseGraphPublished(
  courseId: string,
  courseCode: string,
  meta: PublishedCourseGraphMeta,
  graph: KnowledgeGraphData,
) {
  const catalog = read();
  const target = catalog.subjects.find(
    (s) => s.publishedCourseId === courseId || s.code.toUpperCase() === courseCode.toUpperCase() || s.id === courseId,
  );
  if (!target) return;
  const prevRelease = target.publishedCourseGraph?.releaseNo ?? 0;
  target.publishedCourseId = courseId;
  target.graphStatus = 'published';
  target.publishedCourseGraph = meta;
  target.publishedGraph = graph;
  if (prevRelease > 0 && meta.releaseNo > prevRelease) {
    target.needsBridgeReview = true;
  }
  const linkedPrograms = catalog.programs.filter((p) =>
    p.departments.some((d) => d.subjectIds.includes(target.id)),
  );
  const faculties = new Set(
    linkedPrograms
      .map((p) => catalog.majors.find((m) => m.id === p.majorId)?.faculty)
      .filter((f): f is string => Boolean(f)),
  );
  for (const fac of faculties) {
    catalog.notifications.unshift({
      id: `notif-${crypto.randomUUID().slice(0, 8)}`,
      targetRole: 'faculty',
      facultyScope: fac,
      title: `${target.code} · ${target.name} đã phát hành đồ thị v${meta.releaseNo}`,
      body: `Giảng viên vừa phát hành đồ thị học phần (${meta.conceptCount} khái niệm, ${meta.loCount} LO, Kỳ ${meta.effectiveTermNo}).`,
      link: `/faculty/subjects/${target.id}`,
      createdAt: meta.publishedAt,
      read: false,
    });
  }
  localStorage.setItem(key, JSON.stringify(catalog));
}

export function updateAcademicCatalog(user: User, action: AcademicAction): AcademicCatalog {
  if (action.type === 'resetSeed') {
    const fresh = resetAcademicCatalog();
    return withinScope(fresh, user);
  }
  const catalog = read();
  const visible = withinScope(catalog, user);
  const id = () => crypto.randomUUID();
  const time = nowFormatted;

  if (action.type === 'notificationRead') {
    const notif = catalog.notifications.find((n) => n.id === action.id);
    if (notif) notif.read = true;
    localStorage.setItem(key, JSON.stringify(catalog));
    return withinScope(catalog, user);
  }

  const facultyActions = new Set([
    'major', 'majorArchive', 'program', 'programClone', 'department', 'departmentDelete',
    'subject', 'subjectArchive', 'subjectClearBridgeReview', 'subjectImport',
    'programAddSubject', 'programRemoveSubject', 'programSetSemester',
    'group', 'grade', 'draft', 'relations', 'submit', 'bridgeUpsert', 'bridgeReview',
  ]);

  if (facultyActions.has(action.type)) {
    const faculty = scope(catalog, user);
    requireCondition(user.role === 'faculty' && faculty, 'Tài khoản chưa được cấp phạm vi Khoa.');
    if (action.type === 'major') {
      requireCondition(!action.id || visible.majors.some((major) => major.id === action.id), 'Ngành nằm ngoài phạm vi Khoa.');
      requireCondition(action.code && action.name, 'Nhập mã và tên ngành.');
      requireCondition(!catalog.majors.some((major) => major.code.toUpperCase() === action.code.toUpperCase() && major.id !== action.id), 'Mã ngành đã tồn tại.');
      const existing = catalog.majors.find((m) => m.id === action.id);
      upsert(catalog.majors, { id: action.id ?? id(), code: action.code, name: action.name, faculty, archived: existing?.archived });
    } else if (action.type === 'majorArchive') {
      const target = visible.majors.find((m) => m.id === action.id);
      requireCondition(target, 'Ngành nằm ngoài phạm vi Khoa.');
      target.archived = action.archived;
    } else if (action.type === 'program') {
      const current = visible.programs.find((program) => program.id === action.id);
      requireCondition((!action.id || current) && visible.majors.some((major) => major.id === action.majorId), 'Chương trình nằm ngoài phạm vi Khoa.');
      requireCondition(action.name && action.cohort && action.version, 'Nhập tên, khóa tuyển sinh và phiên bản.');
      const duplicate = catalog.programs.some((program) =>
        program.majorId === action.majorId &&
        program.cohort.trim() === action.cohort.trim() &&
        program.version.trim().toUpperCase() === action.version.trim().toUpperCase() &&
        program.id !== action.id);
      requireCondition(!duplicate, 'Phiên bản chương trình của khóa tuyển sinh này đã tồn tại.');
      upsert(catalog.programs, {
        id: action.id ?? id(),
        majorId: action.majorId,
        name: action.name,
        cohort: action.cohort,
        version: action.version,
        departments: current?.departments ?? [{ id: `dept-${id().slice(0, 6)}`, name: 'Chuyên ngành chung', subjectIds: [] }],
        plannedSemesters: current?.plannedSemesters ?? {},
      });
    } else if (action.type === 'programClone') {
      const source = visible.programs.find((p) => p.id === action.sourceProgramId);
      requireCondition(source, 'Chương trình nguồn nằm ngoài phạm vi Khoa.');
      requireCondition(action.cohort.trim() && action.version.trim(), 'Nhập khóa tuyển sinh và phiên bản mới.');
      const duplicate = catalog.programs.some((p) =>
        p.majorId === source.majorId &&
        p.cohort.trim() === action.cohort.trim() &&
        p.version.trim().toUpperCase() === action.version.trim().toUpperCase());
      requireCondition(!duplicate, 'Phiên bản chương trình đích đã tồn tại.');
      const newProgramId = `prog-${id().slice(0, 8)}`;
      const clonedDepts = source.departments.map((d) => ({ ...d, id: `dept-${id().slice(0, 6)}`, subjectIds: [...d.subjectIds] }));
      const clonedProgram = {
        id: newProgramId,
        majorId: source.majorId,
        name: action.name?.trim() || `${source.name} (${action.cohort})`,
        cohort: action.cohort.trim(),
        version: action.version.trim(),
        departments: clonedDepts,
        plannedSemesters: { ...(source.plannedSemesters ?? {}) },
      };
      catalog.programs.push(clonedProgram);
      const sourceVersion = visible.versions.find((v) => v.program.id === source.id && v.status === 'published')
        ?? visible.versions.find((v) => v.program.id === source.id);
      const newVerId = `ver-${id().slice(0, 8)}`;
      catalog.versions.unshift({
        id: newVerId,
        program: structuredClone(clonedProgram),
        revision: `r-${newVerId.slice(4)}`,
        status: 'draft',
        date: time(),
        submissionNote: `Nhân bản từ ${source.name} (${source.version})`,
        relations: sourceVersion ? structuredClone(sourceVersion.relations) : [],
        prerequisiteRules: sourceVersion?.prerequisiteRules ? structuredClone(sourceVersion.prerequisiteRules) : undefined,
      });
    } else if (action.type === 'department') {
      const program = visible.programs.find((p) => p.id === action.programId);
      requireCondition(program && action.name.trim(), 'Chương trình hoặc tên bộ môn không hợp lệ.');
      const existing = program.departments.find((d) => d.id === action.id);
      if (existing) {
        existing.name = action.name.trim();
      } else {
        program.departments.push({ id: `dept-${id().slice(0, 6)}`, name: action.name.trim(), subjectIds: [] });
      }
      catalog.versions.filter((v) => v.program.id === program.id && v.status === 'draft').forEach((v) => {
        v.program = structuredClone(program);
      });
    } else if (action.type === 'departmentDelete') {
      const program = visible.programs.find((p) => p.id === action.programId);
      requireCondition(program, 'Chương trình nằm ngoài phạm vi Khoa.');
      const dept = program.departments.find((d) => d.id === action.departmentId);
      requireCondition(dept, 'Không tìm thấy bộ môn.');
      requireCondition(dept.subjectIds.length === 0, 'Chỉ có thể xóa bộ môn rỗng. Hãy chuyển học phần sang bộ môn khác trước.');
      program.departments = program.departments.filter((d) => d.id !== action.departmentId);
      catalog.versions.filter((v) => v.program.id === program.id && v.status === 'draft').forEach((v) => {
        v.program = structuredClone(program);
      });
    } else if (action.type === 'subject') {
      const code = action.code.trim().toUpperCase();
      const name = action.name.trim();
      requireCondition(code && name && action.credits > 0, 'Nhập mã môn, tên môn và số tín chỉ hợp lệ.');
      requireCondition(!catalog.subjects.some((s) => s.code.toUpperCase() === code && s.id !== action.id), 'Mã học phần đã tồn tại.');
      const existing = catalog.subjects.find((s) => s.id === action.id);
      const subjectId = existing?.id ?? `sub-${id().slice(0, 8)}`;
      upsert(catalog.subjects, {
        ...existing,
        id: subjectId,
        code,
        name,
        credits: action.credits,
        courseType: action.courseType ?? existing?.courseType ?? 'required',
        knowledgeBlock: action.knowledgeBlock?.trim() || existing?.knowledgeBlock,
        description: action.description?.trim() || existing?.description,
        assignedTeacherIds: action.assignedTeacherIds ?? existing?.assignedTeacherIds,
        graphStatus: existing?.graphStatus ?? 'none',
      });
      if (action.addToProgramId) {
        const program = visible.programs.find((p) => p.id === action.addToProgramId);
        requireCondition(program, 'Chương trình nằm ngoài phạm vi Khoa.');
        const targetDept = program.departments.find((d) => d.id === action.departmentId) ?? program.departments[0];
        requireCondition(targetDept, 'Chương trình chưa có bộ môn nào để gắn học phần.');
        if (!targetDept.subjectIds.includes(subjectId)) targetDept.subjectIds.push(subjectId);
        if (action.plannedSemester) {
          program.plannedSemesters = { ...(program.plannedSemesters ?? {}), [subjectId]: action.plannedSemester };
        }
        catalog.versions.filter((v) => v.program.id === program.id && v.status === 'draft').forEach((v) => {
          v.program = structuredClone(program);
        });
      }
    } else if (action.type === 'subjectArchive') {
      const target = catalog.subjects.find((s) => s.id === action.id);
      requireCondition(target, 'Không tìm thấy học phần.');
      target.archived = action.archived;
    } else if (action.type === 'subjectClearBridgeReview') {
      const target = catalog.subjects.find((s) => s.id === action.id);
      requireCondition(target, 'Không tìm thấy học phần.');
      target.needsBridgeReview = false;
    } else if (action.type === 'subjectImport') {
      requireCondition(action.items.length > 0, 'Danh sách import trống.');
      const program = action.programId ? visible.programs.find((p) => p.id === action.programId) : undefined;
      const targetDept = program ? (program.departments.find((d) => d.id === action.departmentId) ?? program.departments[0]) : undefined;
      for (const item of action.items) {
        const code = item.code.trim().toUpperCase();
        if (!code || !item.name.trim()) continue;
        let existing = catalog.subjects.find((s) => s.code.toUpperCase() === code);
        if (!existing) {
          existing = {
            id: `sub-${id().slice(0, 8)}`,
            code,
            name: item.name.trim(),
            credits: item.credits > 0 ? item.credits : 3,
            courseType: item.courseType ?? 'required',
            knowledgeBlock: item.knowledgeBlock?.trim(),
            graphStatus: 'none',
          };
          catalog.subjects.push(existing);
        }
        if (program && targetDept && !program.departments.some((d) => d.subjectIds.includes(existing!.id))) {
          targetDept.subjectIds.push(existing.id);
          if (item.plannedSemester) {
            program.plannedSemesters = { ...(program.plannedSemesters ?? {}), [existing.id]: item.plannedSemester };
          }
        }
      }
      if (program) {
        catalog.versions.filter((v) => v.program.id === program.id && v.status === 'draft').forEach((v) => {
          v.program = structuredClone(program);
        });
      }
    } else if (action.type === 'programAddSubject') {
      const program = visible.programs.find((p) => p.id === action.programId);
      requireCondition(program, 'Chương trình nằm ngoài phạm vi Khoa.');
      requireCondition(catalog.subjects.some((s) => s.id === action.subjectId), 'Không tìm thấy học phần.');
      const dept = program.departments.find((d) => d.id === action.departmentId);
      requireCondition(dept, 'Bộ môn không thuộc chương trình.');
      for (const d of program.departments) {
        d.subjectIds = d.subjectIds.filter((sid) => sid !== action.subjectId);
      }
      dept.subjectIds.push(action.subjectId);
      if (action.plannedSemester) {
        program.plannedSemesters = { ...(program.plannedSemesters ?? {}), [action.subjectId]: action.plannedSemester };
      }
      catalog.versions.filter((v) => v.program.id === program.id && v.status === 'draft').forEach((v) => {
        v.program = structuredClone(program);
      });
    } else if (action.type === 'programRemoveSubject') {
      const program = visible.programs.find((p) => p.id === action.programId);
      requireCondition(program, 'Chương trình nằm ngoài phạm vi Khoa.');
      for (const d of program.departments) {
        d.subjectIds = d.subjectIds.filter((sid) => sid !== action.subjectId);
      }
      if (program.plannedSemesters) delete program.plannedSemesters[action.subjectId];
      catalog.versions.filter((v) => v.program.id === program.id && v.status === 'draft').forEach((v) => {
        v.program = structuredClone(program);
        v.relations = v.relations.filter((r) => r.from !== action.subjectId && r.to !== action.subjectId);
      });
    } else if (action.type === 'programSetSemester') {
      const program = visible.programs.find((p) => p.id === action.programId);
      requireCondition(program && action.semester >= 1, 'Học kỳ dự kiến không hợp lệ.');
      program.plannedSemesters = { ...(program.plannedSemesters ?? {}), [action.subjectId]: action.semester };
      catalog.versions.filter((v) => v.program.id === program.id && v.status === 'draft').forEach((v) => {
        v.program = structuredClone(program);
      });
    } else if (action.type === 'bridgeUpsert') {
      upsert(catalog.bridges, action.bridge);
    } else if (action.type === 'bridgeReview') {
      const bridge = catalog.bridges.find((b) => b.id === action.bridgeId);
      requireCondition(bridge, 'Không tìm thấy cầu nối liên môn.');
      bridge.status = action.status;
    } else if (action.type === 'relations' || action.type === 'submit') {
      const version = visible.versions.find((item) => item.id === action.versionId && item.revision === action.revision);
      requireCondition(version && (version.status === 'draft' || version.status === 'returned'), 'Bản nháp đã thay đổi hoặc nằm ngoài phạm vi chỉnh sửa.');
      const relations = action.type === 'relations' ? action.relations : version.relations;
      const issue = validateRelations(version.program.departments.flatMap((department) => department.subjectIds), relations)[0];
      requireCondition(!issue, issue ?? '');
      if (action.type === 'relations') {
        upsert(catalog.versions, {
          ...version,
          relations,
          prerequisiteRules: action.prerequisiteRules ?? version.prerequisiteRules,
        });
      } else {
        const nextRev = version.status === 'returned' ? `r-${id().slice(0, 8)}` : version.revision;
        const nextVersion: ProgramVersion = {
          ...version,
          revision: nextRev,
          status: 'submitted',
          submissionNote: action.note,
          feedback: undefined,
          date: time(),
          submittedBy: user.name || user.email,
          submittedAt: time(),
        };
        nextVersion.fingerprint = computeFingerprint(nextVersion);
        upsert(catalog.versions, nextVersion);
        catalog.notifications.unshift({
          id: `notif-${id().slice(0, 8)}`,
          targetRole: 'admin',
          title: `Khoa chuyển duyệt ${nextVersion.program.name} (${nextVersion.revision})`,
          body: action.note || 'Bản nháp đồ thị chương trình đã đạt kiểm tra DAG và chờ xét duyệt.',
          link: `/admin/master-graph/versions/${nextVersion.id}`,
          createdAt: time(),
          read: false,
        });
      }
    } else if (action.type === 'draft' || action.type === 'group' || action.type === 'grade') {
      const program = visible.programs.find((item) => item.id === action.programId);
      requireCondition(program, 'Chương trình nằm ngoài phạm vi Khoa.');
      if (action.type === 'draft') {
        const previous = visible.versions.find((item) => item.program.id === program.id && item.status === 'published');
        const versionId = id();
        catalog.versions.unshift({
          id: versionId,
          program: structuredClone(program),
          revision: `r-${versionId.slice(0, 8)}`,
          status: 'draft',
          date: time(),
          submissionNote: action.note,
          relations: previous?.relations ? structuredClone(previous.relations) : [],
          prerequisiteRules: previous?.prerequisiteRules ? structuredClone(previous.prerequisiteRules) : undefined,
        });
      } else {
        requireCondition(program.departments.some((department) => department.subjectIds.includes(action.subjectId)), 'Học phần không thuộc chương trình.');
        if (action.type === 'group') {
          requireCondition(program.departments.some((department) => department.id === action.departmentId), 'Bộ môn không thuộc chương trình.');
          upsert(catalog.programs, { ...program, departments: program.departments.map((department) => ({
            ...department, subjectIds: [
              ...department.subjectIds.filter((subjectId) => subjectId !== action.subjectId),
              ...(department.id === action.departmentId ? [action.subjectId] : []),
            ],
          })) });
          catalog.versions.filter((v) => v.program.id === program.id && v.status === 'draft').forEach((v) => {
            v.program = structuredClone(catalog.programs.find((p) => p.id === program.id)!);
          });
        } else if (action.type === 'grade') {
          const issue = validateGradeScheme(action.components);
          requireCondition(!issue, issue ?? '');
          catalog.schemes = catalog.schemes.filter((item) => item.programId !== program.id || item.subjectId !== action.subjectId);
          catalog.schemes.push({ subjectId: action.subjectId, programId: program.id, version: program.version, components: action.components });
          const subject = catalog.subjects.find((item) => item.id === action.subjectId);
          const courseId = subject?.publishedCourseId ?? subject?.code;
          if (courseId) localStorage.setItem(`g4lms.mock.grade.${courseId}`, JSON.stringify({ components: action.components, programId: program.id, version: program.version }));
        }
      }
    }
  } else {
    requireCondition(user.role === 'admin', 'Thao tác yêu cầu quyền Phòng Đào tạo.');
    if (action.type === 'faculty') {
      requireCondition(action.code.trim() && action.name.trim(), 'Nhập mã và tên Khoa.');
      requireCondition(
        !catalog.faculties.some((f) => f.code.toUpperCase() === action.code.trim().toUpperCase() && f.id !== action.id),
        'Mã Khoa đã tồn tại.',
      );
      upsert(catalog.faculties, { id: action.id ?? `fac-${id().slice(0, 6)}`, code: action.code.trim().toUpperCase(), name: action.name.trim() });
    } else if (action.type === 'return' || action.type === 'publish') {
      const version = visible.versions.find((item) => item.id === action.versionId && item.revision === action.revision);
      requireCondition(version?.status === 'submitted', 'Phiên bản đã thay đổi hoặc không còn chờ xét duyệt.');
      const targetFaculty = catalog.majors.find((m) => m.id === version.program.majorId)?.faculty;
      if (action.type === 'return') {
        requireCondition(action.feedback.trim(), 'Nhập nội dung cần chỉnh sửa.');
        upsert(catalog.versions, { ...version, status: 'returned', feedback: action.feedback, date: time() });
        catalog.notifications.unshift({
          id: `notif-${id().slice(0, 8)}`,
          targetRole: 'faculty',
          facultyScope: targetFaculty,
          title: `Phòng Đào tạo trả lại ${version.program.name} (${version.revision})`,
          body: action.feedback,
          link: `/faculty/master-graph/versions/${version.id}`,
          createdAt: time(),
          read: false,
        });
      } else {
        if (action.fingerprint && version.fingerprint) {
          requireCondition(action.fingerprint === version.fingerprint, 'Xung đột phiên bản: mã fingerprint bản nháp đã thay đổi.');
        }
        upsert(catalog.versions, {
          ...version,
          status: 'published',
          date: time(),
          publishedBy: user.name || user.email,
          publishedAt: time(),
        });
        catalog.notifications.unshift({
          id: `notif-${id().slice(0, 8)}`,
          targetRole: 'faculty',
          facultyScope: targetFaculty,
          title: `Đã phát hành chính thức ${version.program.name} (${version.revision})`,
          body: `Phòng Đào tạo đã phát hành phiên bản ${version.revision}.`,
          link: `/faculty/master-graph/versions/${version.id}`,
          createdAt: time(),
          read: false,
        });
      }
    } else if (action.type === 'scope') {
      const account = catalog.facultyAccounts.find((item) => item.id === action.id);
      requireCondition(account && catalog.faculties.some((f) => f.name === action.scope), 'Tài khoản hoặc Khoa không hợp lệ.');
      upsert(catalog.facultyAccounts, { ...account, scope: action.scope });
    } else if (action.type === 'record') {
      requireCondition(action.code && action.name && action.cohort && catalog.majors.some((major) => major.id === action.major), 'Thông tin hồ sơ chưa hợp lệ.');
      requireCondition(!catalog.studentRecords.some((record) => record.code === action.code && record.id !== action.id), 'Mã sinh viên đã tồn tại.');
      const { type: _, ...record } = action;
      upsert(catalog.studentRecords, { ...record, id: action.id ?? id() });
    } else if (action.type === 'term') {
      requireCondition(action.code && action.name && action.startsOn && action.endsOn >= action.startsOn, 'Thông tin học kỳ chưa hợp lệ.');
      requireCondition(!catalog.terms.some((term) => term.code === action.code && term.id !== action.id), 'Mã học kỳ đã tồn tại.');
      const { type: _, ...term } = action;
      upsert(catalog.terms, { ...term, id: action.id ?? id() });
    } else if (action.type === 'section') {
      requireCondition(action.code && action.name && catalog.terms.some((term) => term.id === action.termId) &&
        catalog.subjects.some((subject) => subject.id === action.subjectId), 'Thông tin lớp học phần chưa hợp lệ.');
      requireCondition(!catalog.sections.some((section) => section.code === action.code && section.termId === action.termId && section.id !== action.id),
        'Mã lớp học phần đã tồn tại trong học kỳ.');
      const { type: _, ...section } = action;
      upsert(catalog.sections, { ...section, id: action.id ?? id() });
    } else if (action.type === 'enroll') {
      requireCondition(catalog.studentRecords.some((student) => student.id === action.studentId) &&
        catalog.sections.some((section) => section.id === action.sectionId), 'Sinh viên hoặc lớp học phần không hợp lệ.');
      requireCondition(!catalog.enrollments.some((item) => item.studentId === action.studentId && item.sectionId === action.sectionId),
        'Sinh viên đã được ghi danh vào lớp này.');
      catalog.enrollments.push({ studentId: action.studentId, sectionId: action.sectionId });
    }
  }
  localStorage.setItem(key, JSON.stringify(catalog));
  return withinScope(catalog, user);
}

export const mockAcademicRepository: AcademicProgramRepository = {
  getCatalog: getAcademicCatalog,
  mutate: updateAcademicCatalog,
};
