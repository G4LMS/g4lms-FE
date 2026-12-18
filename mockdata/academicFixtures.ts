import type { AcademicCatalog, Program, Relation } from '../src/features/academic/model';
import { facultyScope, mockAccounts, mockStudentCode, mockInstructorId } from './accounts.ts';

const computing: Program = {
  id: 'program-cs', majorId: 'major-cs', name: 'Khoa học Máy tính', cohort: '2022', version: 'CTĐT 2022.1',
  departments: [
    { id: 'foundations', name: 'Nền tảng tính toán', subjectIds: ['intro', 'algorithms', 'statistics'] },
    { id: 'systems', name: 'Hệ thống máy tính', subjectIds: ['networks'] },
  ],
};
const engineering: Program = {
  id: 'program-se', majorId: 'major-se', name: 'Kỹ thuật Phần mềm', cohort: '2026', version: 'CTĐT 2026.1',
  departments: [{ id: 'development', name: 'Phát triển phần mềm', subjectIds: ['intro', 'design'] }],
};
const prerequisite: Relation = { id: 'prep', from: 'intro', to: 'algorithms', kind: 'prerequisite' };
const supporting: Relation = { id: 'support', from: 'algorithms', to: 'networks', kind: 'supporting' };
const draftRelations = [prerequisite, supporting];

export const academicFixtures: AcademicCatalog = {
  majors: [
    { id: 'major-cs', code: 'DEMO-CS', name: 'Khoa học Máy tính', faculty: facultyScope },
    { id: 'major-se', code: 'DEMO-SE', name: 'Kỹ thuật Phần mềm', faculty: 'Khoa Công nghệ' },
  ],
  programs: [computing, engineering],
  subjects: [
    { id: 'intro', code: 'DEMO101', name: 'Nhập môn Lập trình', credits: 3,
      publishedGraph: {
        nodes: [
          { id: 'demo-course', name: 'Nhập môn Lập trình', type: 'Course', properties: { code: 'DEMO101' } },
          { id: 'demo-concept', name: 'Biến và kiểu dữ liệu', type: 'Concept', description: 'Tổ chức giá trị trong chương trình.' },
        ],
        edges: [{ source: 'demo-concept', target: 'demo-course', type: 'PART_OF' }],
      },
    },
    { id: 'algorithms', code: 'CO2003', name: 'Cấu trúc dữ liệu và giải thuật', credits: 4 },
    { id: 'statistics', code: 'MT2013', name: 'Xác suất thống kê', credits: 3, publishedCourseId: 'MT2013' },
    { id: 'networks', code: 'CO3093', name: 'Mạng máy tính', credits: 3, publishedCourseId: 'CO3093' },
    { id: 'design', code: 'DEMO220', name: 'Thiết kế phần mềm', credits: 3 },
  ],
  versions: [
    { id: 'cs-draft', program: computing, revision: 'CS-r4', status: 'draft', date: '15/12/2026', relations: draftRelations },
    { id: 'cs-submitted', program: computing, revision: 'CS-r3', status: 'submitted', date: '12/12/2026', relations: draftRelations },
    { id: 'cs-returned', program: computing, revision: 'CS-r2', status: 'returned', date: '08/12/2026', relations: [prerequisite],
      feedback: 'Rà soát chiều của quan hệ học trước trong nhóm nền tảng.' },
    { id: 'cs-released', program: computing, revision: 'CS-r1', status: 'published', date: '18/11/2026', relations: [prerequisite] },
    { id: 'se-submitted', program: engineering, revision: 'SE-r1', status: 'submitted', date: '14/12/2026',
      relations: [{ id: 'se-prior', from: 'intro', to: 'design', kind: 'prior' }] },
  ],
  schemes: [{
    subjectId: 'intro', programId: computing.id, version: computing.version,
    components: [{ name: 'Thực hành', weight: 40 }, { name: 'Cuối kỳ', weight: 60 }],
  }],
  facultyAccounts: [{ id: mockAccounts.faculty.id, name: mockAccounts.faculty.name, scope: facultyScope }],
  studentRecords: [{ id: mockAccounts.student.id, code: mockStudentCode, name: mockAccounts.student.name, major: 'major-cs', cohort: '2022' }],
  terms: [{ id: 'term-demo', code: 'DEMO-261', name: 'Học kỳ minh họa', startsOn: '2026-08-24', endsOn: '2026-12-31' }],
  sections: [
    { id: 'CO2003-L01', code: 'CO2003-L01', name: 'Cấu trúc dữ liệu và giải thuật · L01', termId: 'term-demo', subjectId: 'algorithms', lecturerId: mockInstructorId },
    { id: 'MT2013-L01', code: 'MT2013-L01', name: 'Xác suất thống kê · L01', termId: 'term-demo', subjectId: 'statistics', lecturerId: mockInstructorId },
    { id: 'CO3093-L01', code: 'CO3093-L01', name: 'Mạng máy tính · L01', termId: 'term-demo', subjectId: 'networks', lecturerId: mockInstructorId },
  ],
  enrollments: [
    { studentId: mockAccounts.student.id, sectionId: 'CO2003-L01' },
    { studentId: mockAccounts.student.id, sectionId: 'MT2013-L01' },
    { studentId: mockAccounts.student.id, sectionId: 'CO3093-L01' },
  ],
};
