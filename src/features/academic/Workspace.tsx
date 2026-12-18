import { Building2, Network } from 'lucide-react';
import { useState } from 'react';
import { Link, NavLink, Outlet, useOutletContext } from 'react-router-dom';
import { api, USE_MOCK_API } from '../../api/client';
import { AppHeader } from '../layout/AppHeader';
import { useAsync } from '../common/useAsync';
import type { AcademicAction, AcademicCatalog } from './model';

type Workspace = {
  role: 'faculty' | 'admin';
  base: string;
  catalog: AcademicCatalog | null;
  mutate: (action: AcademicAction) => Promise<void>;
};

const facultyLinks = [
  ['', 'Tổng quan'], ['majors', 'Ngành đào tạo'], ['programs', 'Chương trình đào tạo'],
  ['subjects', 'Bộ môn và học phần'], ['master-graph', 'Master Graph'],
  ['drafts', 'Bản nháp và phiên bản'], ['grade-schemes', 'Cơ cấu điểm'],
] as const;
const adminLinks = [
  ['master-graph', 'Master Graph'], ['master-graph/drafts', 'Bản nháp chờ xét duyệt'],
  ['permissions', 'Phạm vi quyền'], ['student-records', 'Hồ sơ sinh viên'],
  ['terms', 'Học kỳ'], ['sections', 'Lớp học phần'], ['section-enrollments', 'Ghi danh theo lớp'],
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
  const links = role === 'faculty' ? facultyLinks : adminLinks;
  const title = role === 'faculty' ? 'Không gian Khoa' : 'Quản trị chương trình';

  return (
    <div className="page">
      <AppHeader />
      <div className="container faculty-workspace academic-workspace">
        <aside className="dashboard-section">
          <h2 className="academic-aside-title"><Building2 size={15} />{title}</h2>
          <nav className="faculty-nav" aria-label={title}>
            {links.map(([path, label]) => (
              <NavLink key={path} to={path ? `${base}/${path}` : base} end>{label}</NavLink>
            ))}
            {role === 'faculty' && <NavLink to="/faculty/profile">Tài khoản cá nhân</NavLink>}
            {role === 'admin' && <>
              <Link to="/admin">Tổng quan quản trị</Link>
              <Link to="/admin/users">Người dùng</Link>
            </>}
          </nav>
        </aside>
        <div className="academic-content">
          <div className="academic-connection" role="status">
            {USE_MOCK_API
              ? 'Dữ liệu kiểm thử development · Thao tác mô phỏng không gửi đến Core LMS'
              : 'Core LMS chưa cung cấp hợp đồng dữ liệu chương trình và xét duyệt.'}
          </div>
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
