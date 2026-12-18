import {
  Bell,
  Check,
  ChevronDown,
  Clock,
  Globe,
  GraduationCap,
  LogOut,
  MessageCircle,
  SlidersHorizontal,
  User,
} from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { useLanguage } from '../i18n/LanguageContext';
import { api } from '../../api/client';
import { useAsync } from '../common/useAsync';
import type { NotificationRecord } from '../../types';

type OpenMenu = 'notifications' | 'user' | null;

interface NotificationItemProps {
  title: string;
  description: string;
  time: string;
}

function NotificationItem({ title, description, time }: NotificationItemProps) {
  return (
    <div className="header-notification-item">
      <div className="header-notification-title">{title}</div>
      <p>{description}</p>
      <div className="header-notification-time"><Clock size={11} /> {time}</div>
    </div>
  );
}

function MenuLink({ icon, children, onClick }: { icon: ReactNode; children: ReactNode; onClick?: () => void }) {
  return (
    <button type="button" className="header-user-menu-item" onClick={onClick}>
      {icon}
      <span>{children}</span>
    </button>
  );
}

export default function LMSHeaderActions() {
  const { user, signOut } = useAuth();
  const { language, setLanguage } = useLanguage();
  const nav = useNavigate();
  const location = useLocation();
  const role = user?.role;
  const isLmsRole = role === 'student' || role === 'teacher';
  const profilePath = role === 'faculty' ? '/faculty/profile' : role === 'admin' ? '/admin?tab=profile' : `/profile/${role}`;
  const [openMenu, setOpenMenu] = useState<OpenMenu>(null);
  const [notificationItems, setNotificationItems] = useState<NotificationRecord[]>([]);
  const [notificationError, setNotificationError] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);
  const { data: notificationData, error: notificationsError } = useAsync(
    () => isLmsRole ? api.getNotifications() : Promise.resolve([]),
    [isLmsRole, user?.id],
  );
  const notifications = notificationItems;
  const hasUnreadNotifications = notifications.some((item) => !item.read);

  useEffect(() => {
    if (notificationData) setNotificationItems(notificationData);
  }, [notificationData]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) setOpenMenu(null);
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const toggleMenu = (menu: Exclude<OpenMenu, null>) => {
    setOpenMenu((current) => current === menu ? null : menu);
  };

  const [logoutError, setLogoutError] = useState('');
  const logout = async () => {
    setLogoutError('');
    try {
      await signOut();
      setOpenMenu(null);
      nav('/login');
    } catch (reason) {
      setLogoutError(reason instanceof Error ? reason.message : 'Không thể đăng xuất.');
    }
  };

  const markNotificationsRead = async () => {
    setNotificationError('');
    try {
      await api.markNotificationsRead();
      setNotificationItems((current) => current.map((item) => ({ ...item, read: true })));
    } catch (reason) {
      setNotificationError(reason instanceof Error ? reason.message : 'Không thể cập nhật thông báo.');
    }
  };

  const openGrades = () => {
    setOpenMenu(null);
    if (user?.role === 'admin') {
      nav('/admin');
      return;
    }
    if (user?.role !== 'teacher') {
      nav('/grades');
      return;
    }
    nav('/teacher/courses');
  };

  return (
    <div ref={containerRef} className="header-actions">
      {isLmsRole && <div className="header-action-menu">
        <button
          type="button"
          className={`icon-btn header-action-button ${openMenu === 'notifications' ? 'active' : ''}`}
          onClick={() => toggleMenu('notifications')}
          aria-label={language === 'vi' ? 'Thông báo' : 'Notifications'}
          aria-expanded={openMenu === 'notifications'}
        >
          <Bell size={15} />
          {hasUnreadNotifications && <span className="badge-dot" />}
        </button>
        {openMenu === 'notifications' && (
          <div className="header-popover header-notifications">
            <div className="header-popover-header">
              <span>{language === 'vi' ? 'Thông báo' : 'Notifications'}</span>
              <button
                type="button"
                onClick={markNotificationsRead}
                className="header-mark-read"
              >
                <Check size={12} /> {language === 'vi' ? 'Đánh dấu đã đọc' : 'Mark as read'}
              </button>
            </div>
            <div className="header-popover-list">
              {notificationError && <p className="form-error" role="alert">{notificationError}</p>}
              {notificationsError && <p className="form-error" role="alert">{notificationsError.message}</p>}
              {notifications.map((item) => (
                <NotificationItem key={item.id} title={item.title} description={item.description} time={item.time} />
              ))}
            </div>
          </div>
        )}
      </div>}

      {isLmsRole && <button
        type="button"
        className={`icon-btn header-action-button ${location.pathname === '/messages' ? 'active' : ''}`}
        onClick={() => { setOpenMenu(null); nav('/messages'); }}
        aria-label={language === 'vi' ? 'Tin nhắn' : 'Messages'}
        title={language === 'vi' ? 'Tin nhắn' : 'Messages'}
        aria-current={location.pathname === '/messages' ? 'page' : undefined}
      >
        <MessageCircle size={15} />
      </button>}

      <div className="header-action-menu header-user-menu">
        <button
          type="button"
          className="avatar-btn header-user-button"
          onClick={() => toggleMenu('user')}
          aria-expanded={openMenu === 'user'}
        >
          {user?.initials ?? 'NA'}
          <ChevronDown size={12} className={openMenu === 'user' ? 'open' : ''} />
        </button>

        {openMenu === 'user' && (
          <div className="header-popover header-user-popover">
            <div className="header-user-summary">
              <strong>{language === 'vi'
                ? (user?.role === 'teacher' ? 'Tài khoản giảng viên' : user?.role === 'admin' ? 'Tài khoản quản trị' : role === 'faculty' ? 'Tài khoản Cán bộ Khoa' : 'Tài khoản sinh viên')
                : (user?.role === 'teacher' ? 'Teacher account' : user?.role === 'admin' ? 'Administrator account' : role === 'faculty' ? 'Faculty account' : 'Student account')}</strong>
              <span>{user?.name}</span>
            </div>
            <MenuLink
              icon={<User size={14} />}
              onClick={() => {
                setOpenMenu(null);
                nav(profilePath);
              }}
            >
              {language === 'vi' ? 'Hồ sơ' : 'Profile'}
            </MenuLink>
            {isLmsRole && (
              <>
                <MenuLink icon={<GraduationCap size={14} />} onClick={openGrades}>{language === 'vi' ? 'Điểm' : 'Grades'}</MenuLink>
                {user?.role === 'student' && (
                  <MenuLink icon={<SlidersHorizontal size={14} />} onClick={() => { setOpenMenu(null); nav('/preferences'); }}>{language === 'vi' ? 'Sở thích học tập' : 'Learning preferences'}</MenuLink>
                )}
              </>
            )}
            <div className="header-language-section">
              <div className="header-language-label"><Globe size={14} /> {language === 'vi' ? 'Ngôn ngữ' : 'Language'}</div>
              <div className="header-language-options">
                <button type="button" className={language === 'vi' ? 'active' : ''} onClick={() => setLanguage('vi')}>Tiếng Việt</button>
                <button type="button" className={language === 'en' ? 'active' : ''} onClick={() => setLanguage('en')}>English</button>
              </div>
            </div>
            <button type="button" className="header-user-menu-item logout" onClick={logout}>
              <LogOut size={14} />
              <span>{language === 'vi' ? 'Thoát' : 'Sign out'}</span>
            </button>
            {logoutError && <p className="form-error" role="alert">{logoutError}</p>}
          </div>
        )}
      </div>
    </div>
  );
}
