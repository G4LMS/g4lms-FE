import type { Role, User } from '../src/types';

export const mockPassword = 'G4LMS-dev-2026!';
export const mockFacultyOptions = [
  'Khoa Khoa học Máy tính',
  'Khoa Khoa học Ứng dụng',
  'Khoa Điện - Điện tử',
] as const;
export const facultyScope = mockFacultyOptions[0];
export const mockStudentCode = '2252001';
export const mockInstructorId = 'usr-teacher-demo';
export const mockAccounts: Record<Role, User> = {
  student: { id: 'usr-student-demo', name: 'Nguyễn Anh', initials: 'NA', email: 'student@g4lms.edu.vn', role: 'student' },
  teacher: { id: 'usr-teacher-demo', name: 'Nguyễn Văn Hùng', initials: 'NH', email: 'teacher@g4lms.edu.vn', role: 'teacher' },
  faculty: { id: 'usr-faculty-demo', name: 'Trần Minh', initials: 'TM', email: 'faculty@g4lms.edu.vn', role: 'faculty' },
  admin: { id: 'usr-admin-demo', name: 'Quản trị G4LMS', initials: 'QT', email: 'admin@g4lms.edu.vn', role: 'admin' },
};

