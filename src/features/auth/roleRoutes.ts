import type { Role } from '../../types';

export function roleHome(role?: string): string {
  switch (role) {
    case 'student':
    case 'teacher':
      return '/home';
    case 'faculty':
      return '/faculty';
    case 'admin':
      return '/admin';
    default:
      return '/login';
  }
}

export function defaultProtectedRoute(role: Role): string {
  if (role === 'student') return '/courses';
  if (role === 'teacher') return '/teacher/courses';
  return roleHome(role);
}
