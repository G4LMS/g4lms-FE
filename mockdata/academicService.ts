import type { User } from '../src/types';
import { validateGradeScheme, validateRelations, type AcademicAction, type AcademicCatalog } from '../src/features/academic/model';
import { academicFixtures } from './academicFixtures';

const key = 'g4lms.mock.academic.v1';

function read(): AcademicCatalog {
  const stored = localStorage.getItem(key);
  return stored ? JSON.parse(stored) as AcademicCatalog : structuredClone(academicFixtures);
}

function scope(catalog: AcademicCatalog, user: User) {
  return catalog.facultyAccounts.find((account) => account.id === user.id)?.scope;
}

function withinScope(catalog: AcademicCatalog, user: User): AcademicCatalog {
  if (user.role === 'admin') return { ...catalog, versions: catalog.versions.filter((version) => version.status !== 'draft') };
  requireCondition(user.role === 'faculty', 'Tài khoản không có quyền truy cập dữ liệu học vụ.');
  const faculty = scope(catalog, user);
  const majors = catalog.majors.filter((major) => major.faculty === faculty);
  const programs = catalog.programs.filter((program) => majors.some((major) => major.id === program.majorId));
  const versions = catalog.versions.filter((version) => programs.some((program) => program.id === version.program.id));
  const subjectIds = new Set([...programs, ...versions.map((version) => version.program)]
    .flatMap((program) => program.departments.flatMap((department) => department.subjectIds)));
  return {
    majors, programs, versions, subjects: catalog.subjects.filter((subject) => subjectIds.has(subject.id)),
    schemes: catalog.schemes.filter((scheme) => programs.some((program) => program.id === scheme.programId)),
    facultyAccounts: [], studentRecords: [], terms: [], sections: [], enrollments: [],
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

export function updateAcademicCatalog(user: User, action: AcademicAction): AcademicCatalog {
  const catalog = read();
  const visible = withinScope(catalog, user);
  const id = () => crypto.randomUUID();
  const time = () => new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Bangkok' }).format(new Date());
  if (action.type === 'major' || action.type === 'program' || action.type === 'group' || action.type === 'grade' ||
      action.type === 'draft' || action.type === 'relations' || action.type === 'submit') {
    const faculty = scope(catalog, user);
    requireCondition(user.role === 'faculty' && faculty, 'Tài khoản chưa được cấp phạm vi Khoa.');
    if (action.type === 'major') {
      requireCondition(!action.id || visible.majors.some((major) => major.id === action.id), 'Ngành nằm ngoài phạm vi Khoa.');
      requireCondition(action.code && action.name, 'Nhập mã và tên ngành.');
      requireCondition(!catalog.majors.some((major) => major.code.toUpperCase() === action.code.toUpperCase() && major.id !== action.id), 'Mã ngành đã tồn tại.');
      upsert(catalog.majors, { id: action.id ?? id(), code: action.code, name: action.name, faculty });
    } else if (action.type === 'program') {
      const current = visible.programs.find((program) => program.id === action.id);
      requireCondition((!action.id || current) && visible.majors.some((major) => major.id === action.majorId), 'Chương trình nằm ngoài phạm vi Khoa.');
      requireCondition(action.name && action.cohort && action.version, 'Nhập tên, khóa tuyển sinh và phiên bản.');
      upsert(catalog.programs, { id: action.id ?? id(), majorId: action.majorId, name: action.name, cohort: action.cohort,
        version: action.version, departments: current?.departments ?? [] });
    } else if (action.type === 'relations' || action.type === 'submit') {
      const version = visible.versions.find((item) => item.id === action.versionId && item.revision === action.revision);
      requireCondition(version && (version.status === 'draft' || version.status === 'returned'), 'Bản nháp đã thay đổi hoặc nằm ngoài phạm vi chỉnh sửa.');
      const relations = action.type === 'relations' ? action.relations : version.relations;
      const issue = validateRelations(version.program.departments.flatMap((department) => department.subjectIds), relations)[0];
      requireCondition(!issue, issue ?? '');
      upsert(catalog.versions, action.type === 'relations' ? { ...version, relations } : {
        ...version, revision: version.status === 'returned' ? `r-${id().slice(0, 8)}` : version.revision,
        status: 'submitted', submissionNote: action.note, feedback: undefined, date: time(),
      });
    } else {
      const program = visible.programs.find((item) => item.id === action.programId);
      requireCondition(program, 'Chương trình nằm ngoài phạm vi Khoa.');
      if (action.type === 'draft') {
        const previous = visible.versions.find((item) => item.program.id === program.id && item.status === 'published');
        const versionId = id();
        catalog.versions.unshift({
          id: versionId, program: structuredClone(program), revision: `r-${versionId.slice(0, 8)}`,
          status: 'draft', date: time(), submissionNote: action.note, relations: previous?.relations ?? [],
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
        } else {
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
    if (action.type === 'return' || action.type === 'publish') {
      const version = visible.versions.find((item) => item.id === action.versionId && item.revision === action.revision);
      requireCondition(version?.status === 'submitted', 'Phiên bản đã thay đổi hoặc không còn chờ xét duyệt.');
      if (action.type === 'return') requireCondition(action.feedback.trim(), 'Nhập nội dung cần chỉnh sửa.');
      upsert(catalog.versions, action.type === 'return' ? { ...version, status: 'returned', feedback: action.feedback, date: time() }
        : { ...version, status: 'published', date: time() });
    } else if (action.type === 'scope') {
      const account = catalog.facultyAccounts.find((item) => item.id === action.id);
      requireCondition(account && catalog.majors.some((major) => major.faculty === action.scope), 'Tài khoản hoặc Khoa không hợp lệ.');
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
    } else {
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
