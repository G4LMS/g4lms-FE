import { Bell, Building2, Network, RotateCcw } from 'lucide-react';
import { useState } from 'react';
import { Link, NavLink, Outlet, useOutletContext } from 'react-router-dom';
import { api, USE_MOCK_API } from '../../api/client';
import { AppHeader } from '../layout/AppHeader';
import { useDialog } from '../common/DialogProvider';
import { useAsync } from '../common/useAsync';
import type { AcademicAction, AcademicCatalog } from './model';

type Workspace = {
  role: 'faculty' | 'admin';
  base: string;
  catalog: AcademicCatalog | null;
  mutate: (action: AcademicAction) => Promise<void>;
};

const adminLinks = [
  ['master-graph', 'Master Graph'],
  ['program-reviews', 'Bản nháp chờ xét duyệt'],
  ['faculties', 'Danh mục Khoa'],
  ['permissions', 'Phạm vi quyền'],
  ['student-records', 'Hồ sơ sinh viên'],
  ['terms', 'Học kỳ'],
  ['sections', 'Lớp học phần'],
  ['section-enrollments', 'Ghi danh theo lớp'],
] as const;

export const useAcademicWorkspace = () => useOutletContext<Workspace>();

export function AcademicWorkspace({ role }: Pick<Workspace, 'role'>) {
  const base = `/${role}`;
  const dialog = useDialog();
  const [attempt, setAttempt] = useState(0);
  const [updated, setUpdated] = useState<AcademicCatalog | null>(null);
  const { data, loading, error } = useAsync(api.getAcademicCatalog, [role, attempt]);
  const catalog = updated ?? data;
  async function mutate(action: AcademicAction) {
    setUpdated(await api.updateAcademicCatalog(action));
  }
  const title = 'Quản trị chương trình';
  const unreadNotifs = (catalog?.notifications ?? []).filter((n) => !n.read);

  return (
    <div className="page">
      <AppHeader />
      <div className={`container academic-workspace${role === 'admin' ? ' faculty-workspace' : ''}`}>
        {role === 'admin' && (
          <aside className="dashboard-section">
            <h2 className="academic-aside-title"><Building2 size={15} />{title}</h2>
            <nav className="faculty-nav" aria-label={title}>
              {adminLinks.map(([path, label]) => (
                <NavLink key={path} to={`${base}/${path}`}>{label}</NavLink>
              ))}
              <Link to="/admin">Tổng quan quản trị</Link>
              <Link to="/admin/users">Người dùng</Link>
            </nav>
          </aside>
        )}
        <div className="academic-content">
          <div className="academic-connection" role="status" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
            <span>
              {USE_MOCK_API
                ? 'Dữ liệu dùng chung (Shared Mock Store) · Đồng bộ Admin ↔ Khoa ↔ Giảng viên'
                : 'Core LMS chưa cung cấp hợp đồng dữ liệu chương trình và xét duyệt.'}
            </span>
            {USE_MOCK_API && (
              <button
                type="button"
                className="btn btn-outline sm"
                onClick={async () => {
                  if (!(await dialog.confirm('Khôi phục toàn bộ dữ liệu học vụ mẫu về trạng thái ban đầu?'))) return;
                  await mutate({ type: 'resetSeed' });
                }}
              >
                <RotateCcw size={13} /> Khôi phục dữ liệu mẫu
              </button>
            )}
          </div>
          {unreadNotifs.length > 0 && (
            <section className="workflow-inbox" aria-label="Thông báo liên vai trò">
              <div className="workflow-inbox-head">
                <strong><Bell size={14} /> Hộp thư liên vai trò ({unreadNotifs.length} mới)</strong>
              </div>
              <div className="workflow-inbox-list">
                {unreadNotifs.slice(0, 3).map((notif) => (
                  <div key={notif.id} className="workflow-inbox-item">
                    <div>
                      <strong>{notif.title}</strong>
                      <p className="muted-s">{notif.body} · <span>{notif.createdAt}</span></p>
                    </div>
                    <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
                      {notif.link && (
                        <Link className="btn btn-outline sm" to={notif.link} onClick={() => void mutate({ type: 'notificationRead', id: notif.id })}>
                          Mở ngay
                        </Link>
                      )}
                      <button type="button" className="btn btn-outline sm" onClick={() => void mutate({ type: 'notificationRead', id: notif.id })}>
                        Đã đọc
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
          {loading && !catalog ? <p role="status">Đang tải dữ liệu học vụ…</p>
            : error ? <><p className="form-error" role="alert">{error.message}</p><button className="btn btn-outline" onClick={() => setAttempt(attempt + 1)}>Thử lại</button></>
              : <Outlet context={{ role, base, catalog, mutate } satisfies Workspace} />}
        </div>
      </div>
    </div>
  );
}

export function AcademicUnavailable({ resource }: { resource: string }) {
  return (
    <p className="muted" role="status">
      {resource} chưa có dữ liệu từ Core LMS.
    </p>
  );
}

export function AcademicNotFound() {
  const { base, role } = useAcademicWorkspace();
  return (
    <main className="dashboard-section">
      <h1>Không tìm thấy trang trong không gian này</h1>
      <Link to={role === 'admin' ? `${base}/master-graph` : base} className="btn btn-outline">
        <Network size={14} /> Quay về không gian làm việc
      </Link>
    </main>
  );
}
