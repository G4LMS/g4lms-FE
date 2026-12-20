import {
  Bell,
  Check,
  ChevronDown,
  Clock,
  Globe,
  GraduationCap,
  LogOut,
  MessageSquare,
  SlidersHorizontal,
  Trash2,
  User,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { useLanguage } from '../i18n/LanguageContext';
import { api, USE_MOCK_API } from '../../api/client';
import { MessagesDrawer } from './MessagesDrawer';
import {
  deleteMockNotification,
  getMockConversations,
  getMockNotifications,
  markAllMockNotificationsRead,
  markMockNotificationRead,
  type AppNotification,
} from '../../../mockdata/communicationStore';

type OpenMenu = 'notifications' | 'user' | null;

function MenuLink({ icon, children, onClick }: { icon: ReactNode; children: ReactNode; onClick?: () => void }) {
  return (
    <button type="button" className="header-user-menu-item" onClick={onClick}>
      {icon}
      <span>{children}</span>
    </button>
  );
}

function formatBadgeCount(count: number): string {
  return count > 99 ? '99+' : String(count);
}

export default function LMSHeaderActions() {
  const { user, signOut } = useAuth();
  const { language, setLanguage } = useLanguage();
  const nav = useNavigate();
  const role = user?.role;
  const isLmsRole = role === 'student' || role === 'teacher';
  const profilePath = role === 'faculty' ? '/faculty/profile' : role === 'admin' ? '/admin?tab=profile' : `/profile/${role}`;

  const [openMenu, setOpenMenu] = useState<OpenMenu>(null);
  const [msgDrawerOpen, setMsgDrawerOpen] = useState(false);
  const [notifFilter, setNotifFilter] = useState<'all' | 'unread'>('all');
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [msgUnreadCount, setMsgUnreadCount] = useState(0);
  const [notificationError, setNotificationError] = useState('');
  const [logoutError, setLogoutError] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);

  const loadHeaderCounts = useCallback(async () => {
    if (!user) return;
    setNotificationError('');
    if (USE_MOCK_API) {
      setNotifications(getMockNotifications(user.role));
      const convs = getMockConversations(user.id);
      const totalUnread = convs.reduce((sum, c) => sum + (c.unreadBy[user.id] ?? 0), 0);
      setMsgUnreadCount(totalUnread);
      return;
    }
    if (isLmsRole) {
      try {
        const list = await api.getNotifications();
        setNotifications(
          list.map((n) => ({
            id: n.id,
            targetRoles: [user.role],
            title: n.title,
            description: n.description,
            time: n.time,
            read: n.read,
          })),
        );
      } catch (reason) {
        setNotificationError(reason instanceof Error ? reason.message : 'Không thể tải thông báo.');
      }
      try {
        const convs = await api.getConversations();
        setMsgUnreadCount(convs.reduce((sum, c) => sum + (c.unreadCount ?? 0), 0));
      } catch {
        // ignore secondary unread badge failure
      }
    }
  }, [user, isLmsRole]);

  useEffect(() => {
    void loadHeaderCounts();
  }, [loadHeaderCounts]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) setOpenMenu(null);
    };
    const handleEsc = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpenMenu(null);
    };
    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, []);

  const unreadNotifCount = notifications.filter((n) => !n.read).length;
  const visibleNotifs = notifFilter === 'unread' ? notifications.filter((n) => !n.read) : notifications;

  const toggleMenu = (menu: Exclude<OpenMenu, null>) => {
    setOpenMenu((current) => (current === menu ? null : menu));
  };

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

  const markAllRead = async () => {
    if (!user) return;
    setNotificationError('');
    if (USE_MOCK_API) {
      markAllMockNotificationsRead(user.role);
      setNotifications(getMockNotifications(user.role));
      return;
    }
    try {
      await api.markNotificationsRead();
      setNotifications((current) => current.map((item) => ({ ...item, read: true })));
    } catch (reason) {
      setNotificationError(reason instanceof Error ? reason.message : 'Không thể cập nhật thông báo.');
    }
  };

  const handleClickNotif = (item: AppNotification) => {
    if (USE_MOCK_API) {
      markMockNotificationRead(item.id);
      if (user) setNotifications(getMockNotifications(user.role));
    } else {
      setNotifications((curr) => curr.map((n) => (n.id === item.id ? { ...n, read: true } : n)));
    }
    if (item.targetRoute) {
      setOpenMenu(null);
      nav(item.targetRoute);
    }
  };

  const handleDeleteNotif = (id: string) => {
    if (USE_MOCK_API) {
      deleteMockNotification(id);
      if (user) setNotifications(getMockNotifications(user.role));
    } else {
      setNotifications((curr) => curr.filter((n) => n.id !== id));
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
    nav('/teacher/grades');
  };

  return (
    <>
      <div ref={containerRef} className="header-actions">
        <div className="header-action-menu">
          <button
            type="button"
            className={`icon-btn header-action-button ${openMenu === 'notifications' ? 'active' : ''}`}
            onClick={() => toggleMenu('notifications')}
            aria-label={language === 'vi' ? 'Thông báo' : 'Notifications'}
            aria-expanded={openMenu === 'notifications'}
          >
            <Bell size={16} strokeWidth={1.8} />
            {unreadNotifCount > 0 && (
              <span className="header-badge-count" aria-label={`${unreadNotifCount} chưa đọc`}>
                {formatBadgeCount(unreadNotifCount)}
              </span>
            )}
          </button>

          {openMenu === 'notifications' && (
            <div className="header-popover header-notifications" role="dialog" aria-label="Thông báo">
              <div className="header-popover-header">
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span>{language === 'vi' ? 'Thông báo' : 'Notifications'}</span>
                  <div className="notif-filter-pills">
                    <button type="button" className={notifFilter === 'all' ? 'on' : ''} onClick={() => setNotifFilter('all')}>
                      Tất cả
                    </button>
                    <button type="button" className={notifFilter === 'unread' ? 'on' : ''} onClick={() => setNotifFilter('unread')}>
                      Chưa đọc ({unreadNotifCount})
                    </button>
                  </div>
                </div>
                {unreadNotifCount > 0 && (
                  <button type="button" onClick={() => void markAllRead()} className="header-mark-read">
                    <Check size={12} /> Đã đọc hết
                  </button>
                )}
              </div>
              <div className="header-popover-list">
                {notificationError && <p className="form-error" role="alert">{notificationError}</p>}
                {visibleNotifs.length === 0 ? (
                  <div style={{ padding: '20px 14px', textAlign: 'center' }}>
                    <Bell size={22} color="var(--muted)" />
                    <p className="muted-s" style={{ marginTop: 6 }}>
                      {notifFilter === 'unread' ? 'Không có thông báo chưa đọc.' : 'Chưa có thông báo nào.'}
                    </p>
                  </div>
                ) : (
                  visibleNotifs.map((item) => (
                    <div
                      key={item.id}
                      className={`header-notification-item${!item.read ? ' unread' : ''}`}
                    >
                      <button
                        type="button"
                        className="header-notif-click"
                        onClick={() => handleClickNotif(item)}
                      >
                        <div className="header-notification-title">
                          {!item.read && <span className="notif-unread-dot" aria-hidden="true" />}
                          <span>{item.title}</span>
                        </div>
                        <p>{item.description}</p>
                        <div className="header-notification-time"><Clock size={11} /> {item.time}</div>
                      </button>
                      <button
                        type="button"
                        className="header-notif-delete"
                        aria-label="Xóa thông báo"
                        onClick={() => handleDeleteNotif(item.id)}
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        <button
          type="button"
          className={`icon-btn header-action-button ${msgDrawerOpen ? 'active' : ''}`}
          onClick={() => {
            setOpenMenu(null);
            setMsgDrawerOpen(true);
          }}
          aria-label={language === 'vi' ? 'Tin nhắn' : 'Messages'}
          title={language === 'vi' ? 'Tin nhắn' : 'Messages'}
        >
          <MessageSquare size={16} strokeWidth={1.8} />
          {msgUnreadCount > 0 && (
            <span className="header-badge-count" aria-label={`${msgUnreadCount} tin chưa đọc`}>
              {formatBadgeCount(msgUnreadCount)}
            </span>
          )}
        </button>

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
                <strong>
                  {language === 'vi'
                    ? (user?.role === 'teacher' ? 'Tài khoản giảng viên' : user?.role === 'admin' ? 'Tài khoản quản trị' : role === 'faculty' ? 'Tài khoản Cán bộ Khoa' : 'Tài khoản sinh viên')
                    : (user?.role === 'teacher' ? 'Teacher account' : user?.role === 'admin' ? 'Administrator account' : role === 'faculty' ? 'Faculty account' : 'Student account')}
                </strong>
                <span>{user?.name}</span>
                {user?.email && <small className="muted-xs">{user.email}</small>}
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

      <MessagesDrawer
        open={msgDrawerOpen}
        onClose={() => setMsgDrawerOpen(false)}
        onUnreadChanged={() => void loadHeaderCounts()}
      />
    </>
  );
}
