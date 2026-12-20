import { Building2, Network } from 'lucide-react';
import { useState } from 'react';
import { Link, NavLink, Outlet, useOutletContext } from 'react-router-dom';
import { api } from '../../api/client';
import { AppHeader } from '../layout/AppHeader';
import { useAsync } from '../common/useAsync';
import type { AcademicAction, AcademicCatalog } from './model';

type Workspace = {
  role: 'faculty' | 'admin';
  base: string;
  catalog: AcademicCatalog | null;
  mutate: (action: AcademicAction) => Promise<void>;
};

const adminLinks = [
  ['program-management', 'Quản trị chương trình'],
  ['master-graph', 'Master Graph (Chỉ đọc)'],
  ['program-reviews', 'Hàng đợi duyệt CTĐT'],
  ['permissions', 'Phạm vi quyền Khoa'],
  ['student-records', 'Hồ sơ sinh viên'],
] as const;

export const useAcademicWorkspace = () => useOutletContext<Workspace>();

export function AcademicWorkspace({ role }: Pick<Workspace, 'role'>) {
  const base = `/${role}`;
  const [attempt, setAttempt] = useState(0);
  const [updated, setUpdated] = useState<AcademicCatalog | null>(null);
  const { data, loading, error } = useAsync(api.getAcademicCatalog, [role, attempt]);
  const catalog = updated ?? data;
  async function mutate(action: AcademicAction) {
    setUpdated(await api.updateAcademicCatalog(action));
  }
  const title = 'Quản trị chương trình';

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
            </nav>
          </aside>
        )}
        <div className="academic-content">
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
