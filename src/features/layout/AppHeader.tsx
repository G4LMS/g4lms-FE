import { GraduationCap } from 'lucide-react';
import { Link, NavLink } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { useLanguage } from '../i18n/LanguageContext';
import { roleHome } from '../auth/roleRoutes';
import LMSHeaderActions from './LMSHeaderActions';

interface Props {
  editMode?: boolean;
  onEditModeChange?: (v: boolean) => void;
  showEditToggle?: boolean;
}

export function AppHeader({ editMode, onEditModeChange, showEditToggle }: Props) {
  const { user } = useAuth();
  const { t } = useLanguage();
  const isTeacher = user?.role === 'teacher';
  const isFaculty = user?.role === 'faculty';
  const coursesPath = isTeacher ? '/teacher/courses' : '/courses';

  return (
    <header className="app-header">
      <Link to={roleHome(user?.role)} className="brand">
        <GraduationCap size={14} /> <b>G4LMS</b>
      </Link>
      <nav className="main-nav">
        {user?.role === 'admin' ? (
          <>
            <NavLink to="/admin" end>Quản trị hệ thống</NavLink>
            <NavLink to="/admin/users">Người dùng</NavLink>
            <NavLink to="/admin/enrollments">Ghi danh</NavLink>
            <NavLink to="/admin/master-graph">Master Graph</NavLink>
          </>
        ) : isFaculty ? (
          <>
            <NavLink to="/faculty" end>Tổng quan</NavLink>
            <NavLink to="/faculty/majors">Ngành đào tạo</NavLink>
            <NavLink to="/faculty/programs">Chương trình đào tạo</NavLink>
          </>
        ) : (
          <>
            <NavLink to="/home">{t('home')}</NavLink>
            <NavLink to="/dashboard">{t('dashboard')}</NavLink>
            <NavLink to={coursesPath}>{t('courses')}</NavLink>
          </>
        )}
      </nav>

      <div className="header-right">
        {showEditToggle && (
          <label className="edit-toggle">
            Chế độ chỉnh sửa
            <input type="checkbox" checked={!!editMode} onChange={(e) => onEditModeChange?.(e.target.checked)} />
          </label>
        )}
        <LMSHeaderActions />
      </div>
    </header>
  );
}
