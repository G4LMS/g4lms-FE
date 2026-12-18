import type { AcademicCatalog, ConditionGroup, Program, Relation } from '../src/features/academic/model';
import { facultyScope, mockAccounts, mockStudentCode, mockInstructorId } from './accounts.ts';

const plannedSemesters2023: Record<string, number> = {
  intro: 1,
  co1007: 1,
  co1027: 1,
  algorithms: 2,
  statistics: 2,
  networks: 3,
  co3135: 4,
};

const plannedSemesters2026: Record<string, number> = {
  co1007: 1,
  co1027: 1,
  algorithms: 2,
  statistics: 2,
  networks: 3,
  co3135: 4,
};

const computing2023: Program = {
  id: 'program-cs',
  majorId: 'major-cs',
  name: 'Khoa học Máy tính (Khung 2023)',
  cohort: '2023',
  version: 'CTĐT 2023.1',
  departments: [
    { id: 'foundations', name: 'Khoa học Máy tính', subjectIds: ['intro', 'co1007', 'co1027', 'algorithms', 'statistics'] },
    { id: 'se-dept', name: 'Kỹ thuật Phần mềm', subjectIds: ['co3135'] },
    { id: 'systems', name: 'Hệ thống & Mạng Máy tính', subjectIds: ['networks'] },
  ],
  plannedSemesters: plannedSemesters2023,
};

const computing2026: Program = {
  id: 'program-cs-2026',
  majorId: 'major-cs',
  name: 'Khoa học Máy tính (Khung 2026)',
  cohort: '2026',
  version: 'CTĐT 2026.1',
  departments: [
    { id: 'foundations-26', name: 'Khoa học Máy tính', subjectIds: ['co1007', 'co1027', 'algorithms', 'statistics'] },
    { id: 'se-dept-26', name: 'Kỹ thuật Phần mềm', subjectIds: ['co3135'] },
    { id: 'systems-26', name: 'Hệ thống & Mạng Máy tính', subjectIds: ['networks'] },
  ],
  plannedSemesters: plannedSemesters2026,
};

const engineering: Program = {
  id: 'program-se',
  majorId: 'major-se',
  name: 'Kỹ thuật Phần mềm',
  cohort: '2026',
  version: 'CTĐT 2026.1',
  departments: [{ id: 'development', name: 'Phát triển phần mềm', subjectIds: ['intro', 'design'] }],
  plannedSemesters: { intro: 1, design: 2 },
};

const prepIntroAlgo: Relation = { id: 'prep-intro-algo', from: 'intro', to: 'algorithms', kind: 'prerequisite' };
const tqAlgoToPl: Relation = { id: 'tq-2003-3135', from: 'algorithms', to: 'co3135', kind: 'prerequisite' };
const tqKtltToPl: Relation = { id: 'tq-1027-3135', from: 'co1027', to: 'co3135', kind: 'prerequisite' };
const knCrrrToAlgo: Relation = { id: 'kn-1007-2003', from: 'co1007', to: 'algorithms', kind: 'supporting' };
const knKtltToAlgo: Relation = { id: 'kn-1027-2003', from: 'co1027', to: 'algorithms', kind: 'supporting' };
const htKtltToNet: Relation = { id: 'ht-1027-3093', from: 'co1027', to: 'networks', kind: 'prior' };
const shAlgoStat: Relation = { id: 'sh-2003-2013', from: 'algorithms', to: 'statistics', kind: 'corequisite' };

const base2026Relations: Relation[] = [tqAlgoToPl, tqKtltToPl, knCrrrToAlgo, knKtltToAlgo];
const submitted2026Relations: Relation[] = [...base2026Relations, htKtltToNet, shAlgoStat];

const cs2026Rules: Record<string, ConditionGroup> = {
  co3135: {
    operator: 'AND',
    conditions: [
      { subjectId: 'algorithms', kind: 'prerequisite' },
      { subjectId: 'co1027', kind: 'prerequisite' },
    ],
  },
  algorithms: {
    operator: 'AND',
    conditions: [
      { subjectId: 'co1007', kind: 'supporting' },
      { subjectId: 'co1027', kind: 'supporting' },
    ],
  },
};

export const academicFixtures: AcademicCatalog = {
  faculties: [
    { id: 'fac-cse', code: 'CSE', name: facultyScope },
    { id: 'fac-tech', code: 'TECH', name: 'Khoa Công nghệ' },
  ],
  majors: [
    { id: 'major-cs', code: 'KHMT', name: 'Khoa học Máy tính', faculty: facultyScope },
    { id: 'major-se', code: 'KTPM', name: 'Kỹ thuật Phần mềm', faculty: 'Khoa Công nghệ' },
  ],
  programs: [computing2023, computing2026, engineering],
  subjects: [
    {
      id: 'intro',
      code: 'DEMO101',
      name: 'Nhập môn Lập trình',
      credits: 3,
      courseType: 'required',
      knowledgeBlock: 'Cơ sở ngành',
      description: 'Biến, kiểu dữ liệu, vòng lặp và hàm cơ bản.',
      graphStatus: 'published',
      publishedCourseGraph: {
        publicationId: 'pub-DEMO101-1',
        releaseNo: 1,
        effectiveTermNo: 261,
        conceptCount: 1,
        loCount: 1,
        publishedAt: '15/11/2026 09:00',
      },
      publishedGraph: {
        nodes: [
          { id: 'demo-course', name: 'Nhập môn Lập trình', type: 'Course', properties: { code: 'DEMO101' } },
          { id: 'demo-concept', name: 'Biến và kiểu dữ liệu', type: 'Concept', description: 'Tổ chức giá trị trong chương trình.' },
        ],
        edges: [{ source: 'demo-concept', target: 'demo-course', type: 'PART_OF' }],
      },
    },
    {
      id: 'co1007',
      code: 'CO1007',
      name: 'Cấu trúc rời rạc cho Khoa học Máy tính',
      credits: 4,
      courseType: 'required',
      knowledgeBlock: 'Cơ sở ngành',
      description: 'Logic mệnh đề, quan hệ, đồ thị và tổ hợp.',
      graphStatus: 'none',
      assignedTeacherIds: [mockInstructorId],
    },
    {
      id: 'co1027',
      code: 'CO1027',
      name: 'Kỹ thuật lập trình',
      credits: 3,
      courseType: 'required',
      knowledgeBlock: 'Cơ sở ngành',
      description: 'Con trỏ, đệ quy, quản lý bộ nhớ và lập trình hướng đối tượng.',
      graphStatus: 'none',
      assignedTeacherIds: [mockInstructorId],
    },
    {
      id: 'algorithms',
      code: 'CO2003',
      name: 'Cấu trúc dữ liệu và giải thuật',
      credits: 4,
      courseType: 'required',
      knowledgeBlock: 'Chuyên ngành',
      description: 'Danh sách, cây, đồ thị, sắp xếp và đánh giá độ phức tạp.',
      publishedCourseId: 'CO2003',
      graphStatus: 'published',
      assignedTeacherIds: [mockInstructorId],
      publishedCourseGraph: {
        publicationId: 'pub-CO2003-2',
        releaseNo: 2,
        effectiveTermNo: 261,
        conceptCount: 163,
        loCount: 5,
        publishedAt: '10/12/2026 14:20',
      },
    },
    {
      id: 'statistics',
      code: 'MT2013',
      name: 'Xác suất thống kê',
      credits: 3,
      courseType: 'required',
      knowledgeBlock: 'Toán & Khoa học tự nhiên',
      publishedCourseId: 'MT2013',
      graphStatus: 'published',
      assignedTeacherIds: [mockInstructorId],
      publishedCourseGraph: {
        publicationId: 'pub-MT2013-1',
        releaseNo: 1,
        effectiveTermNo: 261,
        conceptCount: 24,
        loCount: 4,
        publishedAt: '05/12/2026 11:00',
      },
    },
    {
      id: 'networks',
      code: 'CO3093',
      name: 'Mạng máy tính',
      credits: 3,
      courseType: 'required',
      knowledgeBlock: 'Chuyên ngành',
      description: 'Tầng ứng dụng, tầng giao vận TCP/UDP, định tuyến IP.',
      publishedCourseId: 'CO3093',
      graphStatus: 'published',
      needsBridgeReview: true,
      assignedTeacherIds: [mockInstructorId],
      publishedCourseGraph: {
        publicationId: 'pub-CO3093-3',
        releaseNo: 3,
        effectiveTermNo: 261,
        conceptCount: 348,
        loCount: 6,
        publishedAt: '17/12/2026 16:45',
      },
    },
    {
      id: 'co3135',
      code: 'CO3135',
      name: 'Nguyên lý ngôn ngữ lập trình',
      credits: 3,
      courseType: 'required',
      knowledgeBlock: 'Chuyên ngành',
      description: 'Phân tích từ vựng, cú pháp, ngữ nghĩa và kiểu dữ liệu.',
      graphStatus: 'draft',
      assignedTeacherIds: [mockInstructorId],
    },
    {
      id: 'design',
      code: 'DEMO220',
      name: 'Thiết kế phần mềm',
      credits: 3,
      courseType: 'elective',
      knowledgeBlock: 'Chuyên ngành',
      graphStatus: 'none',
    },
  ],
  versions: [
    {
      id: 'cs26-draft',
      program: computing2026,
      revision: 'CS26-r3',
      status: 'draft',
      date: '18/12/2026',
      relations: submitted2026Relations,
      prerequisiteRules: cs2026Rules,
    },
    {
      id: 'cs26-submitted',
      program: computing2026,
      revision: 'CS26-r2',
      status: 'submitted',
      date: '16/12/2026',
      submissionNote: 'Bổ sung quan hệ HT (CO1027 → CO3093) và SH (CO2003 ↔ MT2013) cho khóa 2026.',
      submittedBy: mockAccounts.faculty.name,
      submittedAt: '16/12/2026 09:30',
      fingerprint: 'fp-cs26-r2-6e',
      relations: submitted2026Relations,
      prerequisiteRules: cs2026Rules,
    },
    {
      id: 'cs26-published',
      program: computing2026,
      revision: 'CS26-r1',
      status: 'published',
      date: '01/12/2026',
      publishedBy: mockAccounts.admin.name,
      publishedAt: '01/12/2026 14:15',
      fingerprint: 'fp-cs26-r1-4e',
      relations: base2026Relations,
      prerequisiteRules: cs2026Rules,
    },
    {
      id: 'cs-draft',
      program: computing2023,
      revision: 'CS23-r4',
      status: 'draft',
      date: '15/12/2026',
      relations: [prepIntroAlgo, tqAlgoToPl, knKtltToAlgo],
      prerequisiteRules: {
        co3135: { operator: 'AND', conditions: [{ subjectId: 'algorithms', kind: 'prerequisite' }] },
      },
    },
    {
      id: 'cs-submitted',
      program: computing2023,
      revision: 'CS23-r3',
      status: 'submitted',
      date: '12/12/2026',
      submittedBy: mockAccounts.faculty.name,
      submittedAt: '12/12/2026 10:00',
      fingerprint: 'fp-cs23-r3-2e',
      relations: [prepIntroAlgo, tqAlgoToPl],
    },
    {
      id: 'cs-returned',
      program: computing2023,
      revision: 'CS23-r2',
      status: 'returned',
      date: '08/12/2026',
      relations: [prepIntroAlgo],
      feedback: 'Cần bổ sung điều kiện tiên quyết AND(TQ[CO2003], TQ[CO1027]) cho CO3135 trước khi phát hành.',
    },
    {
      id: 'cs-released',
      program: computing2023,
      revision: 'CS23-r1',
      status: 'published',
      date: '18/11/2026',
      publishedBy: mockAccounts.admin.name,
      publishedAt: '18/11/2026 16:00',
      fingerprint: 'fp-cs23-r1-1e',
      relations: [prepIntroAlgo],
    },
    {
      id: 'se-submitted',
      program: engineering,
      revision: 'SE-r1',
      status: 'submitted',
      date: '14/12/2026',
      submittedBy: 'Cán bộ Khoa Công nghệ',
      submittedAt: '14/12/2026 11:20',
      fingerprint: 'fp-se-r1-1e',
      relations: [{ id: 'se-prior', from: 'intro', to: 'design', kind: 'prior' }],
    },
  ],
  schemes: [
    {
      subjectId: 'algorithms',
      programId: computing2026.id,
      version: computing2026.version,
      components: [
        { name: 'Quá trình / Thí nghiệm', weight: 20 },
        { name: 'Bài tập lớn', weight: 30 },
        { name: 'Cuối kỳ', weight: 50 },
      ],
    },
    {
      subjectId: 'networks',
      programId: computing2026.id,
      version: computing2026.version,
      components: [
        { name: 'Lab / Thực hành', weight: 30 },
        { name: 'Giữa kỳ', weight: 20 },
        { name: 'Cuối kỳ', weight: 50 },
      ],
    },
    {
      subjectId: 'intro',
      programId: computing2023.id,
      version: computing2023.version,
      components: [
        { name: 'Thực hành', weight: 40 },
        { name: 'Cuối kỳ', weight: 60 },
      ],
    },
  ],
  bridges: [
    {
      id: 'bridge-1',
      fromCourseId: 'algorithms',
      fromConcept: 'Đồ thị & Đường đi ngắn nhất (Dijkstra)',
      toCourseId: 'networks',
      toConcept: 'Thuật toán định tuyến Link-State (OSPF)',
      evidence: 'Tầng mạng sử dụng trực tiếp thuật toán Dijkstra từ CO2003 để tính bảng định tuyến.',
      status: 'approved',
      source: 'teacher',
    },
    {
      id: 'bridge-2',
      fromCourseId: 'co1027',
      fromConcept: 'Con trỏ & Cấu trúc phân tích biểu thức',
      toCourseId: 'co3135',
      toConcept: 'Cây cú pháp trừu tượng (AST)',
      evidence: 'Đề xuất liên môn từ mô tả học phần CO1027 → CO3135.',
      status: 'pending',
      source: 'ai',
    },
  ],
  notifications: [
    {
      id: 'notif-1',
      targetRole: 'faculty',
      facultyScope,
      title: 'CO3093 · Mạng máy tính có bản phát hành đồ thị mới (v3)',
      body: 'Giảng viên vừa cập nhật đồ thị môn CO3093. Nên rà lại cầu nối liên môn trên Master Graph.',
      link: '/faculty/subjects/networks',
      createdAt: '17/12/2026 16:45',
      read: false,
    },
    {
      id: 'notif-2',
      targetRole: 'admin',
      title: 'Bản nháp CS26-r2 đang chờ Phòng Đào tạo xét duyệt',
      body: 'Khoa Khoa học và Kỹ thuật Máy tính đã chuyển duyệt Khung KHMT 2026.',
      link: '/admin/master-graph/versions/cs26-submitted',
      createdAt: '16/12/2026 09:30',
      read: false,
    },
  ],
  facultyAccounts: [{ id: mockAccounts.faculty.id, name: mockAccounts.faculty.name, scope: facultyScope }],
  studentRecords: [{ id: mockAccounts.student.id, code: mockStudentCode, name: mockAccounts.student.name, major: 'major-cs', cohort: '2023' }],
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
