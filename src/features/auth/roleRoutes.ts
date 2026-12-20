import type { Role } from '../../types';

/**
 * Hằng số vai trò tập trung để dễ đổi nếu BE chốt tên khác (ví dụ: 'faculty_officer').
 */
export const ROLES = {
  STUDENT: 'student',
  TEACHER: 'teacher',
  FACULTY: 'faculty',
  ADMIN: 'admin',
} as const satisfies Record<string, Role>;

export function roleHome(role?: string): string {
  switch (role) {
    case ROLES.STUDENT:
    case ROLES.TEACHER:
      return '/home';
    case ROLES.FACULTY:
      return '/faculty';
    case ROLES.ADMIN:
      return '/admin';
    default:
      return '/login';
  }
}

export function defaultProtectedRoute(role: Role): string {
  if (role === ROLES.STUDENT) return '/courses';
  if (role === ROLES.TEACHER) return '/teacher/courses';
  return roleHome(role);
}
