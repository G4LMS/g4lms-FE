import {
  Building2,
  CheckCircle2,
  KeyRound,
  Lock,
  Pencil,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserMinus,
  Users,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api } from '../api/client';
import { useDialog } from '../features/common/DialogProvider';
import { AppHeader } from '../features/layout/AppHeader';
import type { AcademicCatalog } from '../features/academic/model';
import type { AdminUser, Role } from '../types';

const roleLabels: Record<Role, string> = {
  faculty: 'Cán bộ Khoa',
  admin: 'Quản trị viên',
  teacher: 'Giảng viên',
  student: 'Sinh viên',
};

const SCOPE_STORAGE_KEY = 'g4lms.admin.facultyScopes.v1';

function readStoredScopes(): Record<string, { faculty: string; permissionNote: string }> {
  try {
    const raw = localStorage.getItem(SCOPE_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Record<string, { faculty: string; permissionNote: string }>) : {};
  } catch {
    return {};
  }
}

function saveStoredScopes(map: Record<string, { faculty: string; permissionNote: string }>) {
  try {
    localStorage.setItem(SCOPE_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore storage quota errors
  }
}

export default function AdminUsersPage() {
  const dialog = useDialog();
  const [params, setParams] = useSearchParams();
  const activeTab = params.get('tab') === 'faculty-delegation' ? 'faculty-delegation' : 'users';
  const setTab = (tab: 'users' | 'faculty-delegation') => setParams(tab === 'users' ? {} : { tab });

  const [users, setUsers] = useState<AdminUser[]>([]);
  const [catalog, setCatalog] = useState<AcademicCatalog | null>(null);
  const [scopes, setScopes] = useState<Record<string, { faculty: string; permissionNote: string }>>(readStoredScopes);
  const [query, setQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<'all' | Role>('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionMessage, setActionMessage] = useState('');
  const [busyId, setBusyId] = useState('');

  // Create Account Modal
  const [createOpen, setCreateOpen] = useState(false);
  const [newEmail, setNewEmail] = useState('');
  const [newFullName, setNewFullName] = useState('');
  const [newRole, setNewRole] = useState<Role>('student');
  const [newPassword, setNewPassword] = useState('');
  const [newFacultyScope, setNewFacultyScope] = useState('');

  // Edit / Password Modals
  const [passwordTarget, setPasswordTarget] = useState<AdminUser | null>(null);
  const [temporaryPassword, setTemporaryPassword] = useState('');
  const [editTarget, setEditTarget] = useState<AdminUser | null>(null);
  const [editName, setEditName] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editRole, setEditRole] = useState<Role>('student');
  const [editFacultyScope, setEditFacultyScope] = useState('');

  // Faculty Delegation Modals
  const [delegateModal, setDelegateModal] = useState<{ open: boolean; editingUser?: AdminUser }>({ open: false });
  const [delUserId, setDelUserId] = useState('');
  const [delFaculty, setDelFaculty] = useState('');
  const [delNote, setDelNote] = useState('Quản lý khung CTĐT & Đồ thị chương trình');
  const [delSearch, setDelSearch] = useState('');

  // Faculty Units Modal
  const [facUnitModalOpen, setFacUnitModalOpen] = useState(false);
  const [facCode, setFacCode] = useState('');
  const [facName, setFacName] = useState('');
  const [editingFacId, setEditingFacId] = useState<string | undefined>(undefined);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [userList, cat] = await Promise.all([
        api.getAdminUsers(),
        api.getAcademicCatalog().catch(() => null),
      ]);
      setUsers(userList);
      if (cat) {
        setCatalog(cat);
        // Hydrate default scopes from catalog.facultyAccounts if not yet stored
        setScopes((prev) => {
          const next = { ...prev };
          for (const fa of cat.facultyAccounts) {
            if (!next[fa.id]) {
              next[fa.id] = { faculty: fa.scope, permissionNote: 'Quản lý khung CTĐT & Đồ thị chương trình' };
            }
          }
          return next;
        });
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Không thể tải danh sách người dùng.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const facultyNames = useMemo(
    () => (catalog?.faculties ?? []).map((f) => f.name),
    [catalog?.faculties],
  );

  // Create Account
  const openCreateModal = () => {
    setNewEmail('');
    setNewFullName('');
    setNewRole('student');
    setNewPassword('');
    setNewFacultyScope(facultyNames[0] ?? '');
    setError('');
    setActionMessage('');
    setCreateOpen(true);
  };

  const handleCreateAccount = async (e: FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 8 || !/[A-Z]/.test(newPassword) || !/[0-9]/.test(newPassword)) {
      setError('Mật khẩu tạm thời cần ít nhất 8 ký tự, gồm 1 chữ hoa và 1 chữ số.');
      return;
    }
    if (newRole === 'faculty' && !newFacultyScope.trim()) {
      setError('Bắt buộc chọn Khoa quản lý khi cấp vai trò Cán bộ Khoa (UC-AM-02 3a).');
      return;
    }
    setBusyId('create');
    setError('');
    setActionMessage('');
    try {
      const created = await api.createAdminUser({
        email: newEmail.trim(),
        fullName: newFullName.trim(),
        role: newRole,
        initialPassword: newPassword,
      });
      setUsers((prev) => [created, ...prev]);
      if (newRole === 'faculty') {
        const nextScopes = {
          ...scopes,
          [created.id]: { faculty: newFacultyScope.trim(), permissionNote: 'Quản lý khung CTĐT & Đồ thị chương trình' },
        };
        setScopes(nextScopes);
        saveStoredScopes(nextScopes);
      }
      setActionMessage(`Đã tạo tài khoản ${created.email} (${roleLabels[created.role]}).`);
      setCreateOpen(false);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Không thể tạo tài khoản.');
    } finally {
      setBusyId('');
    }
  };

  // Reset Password
  const resetPassword = async (e: FormEvent) => {
    e.preventDefault();
    if (!passwordTarget) return;
    if (temporaryPassword.length < 8 || !/[A-Z]/.test(temporaryPassword) || !/[0-9]/.test(temporaryPassword)) {
      setError('Mật khẩu tạm thời cần ít nhất 8 ký tự, gồm 1 chữ hoa và 1 chữ số.');
      return;
    }
    setBusyId(passwordTarget.id);
    setError('');
    setActionMessage('');
    try {
      await api.resetAdminUserPassword(passwordTarget.id, temporaryPassword);
      setActionMessage(`Đã đặt lại mật khẩu tạm cho ${passwordTarget.email}.`);
      setPasswordTarget(null);
      setTemporaryPassword('');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Không thể đặt lại mật khẩu.');
    } finally {
      setBusyId('');
    }
  };

  // Edit User
  const startEditUser = (user: AdminUser) => {
    setEditTarget(user);
    setEditName(user.name);
    setEditEmail(user.email);
    setEditRole(user.role);
    setEditFacultyScope(scopes[user.id]?.faculty ?? facultyNames[0] ?? '');
    setError('');
    setActionMessage('');
  };

  const saveEditUser = async (e: FormEvent) => {
    e.preventDefault();
    if (!editTarget) return;
    if (!editName.trim() || !editEmail.trim() || !editEmail.includes('@')) {
      setError('Vui lòng nhập họ tên và email hợp lệ.');
      return;
    }
    if (editRole === 'faculty' && !editFacultyScope.trim()) {
      setError('Bắt buộc chọn Khoa quản lý cho tài khoản Cán bộ Khoa (UC-AM-02 3a).');
      return;
    }
    setBusyId(editTarget.id);
    setError('');
    setActionMessage('');
    try {
      const updated = await api.updateAdminUser(editTarget.id, {
        fullName: editName.trim(),
        email: editEmail.trim(),
        role: editRole,
      });
      setUsers((current) => current.map((item) => (item.id === updated.id ? updated : item)));
      if (editRole === 'faculty') {
        const nextScopes = {
          ...scopes,
          [updated.id]: {
            faculty: editFacultyScope.trim(),
            permissionNote: scopes[updated.id]?.permissionNote ?? 'Quản lý khung CTĐT & Đồ thị chương trình',
          },
        };
        setScopes(nextScopes);
        saveStoredScopes(nextScopes);
      }
      setActionMessage(`Đã cập nhật tài khoản ${updated.email}.`);
      setEditTarget(null);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Không thể cập nhật tài khoản.');
    } finally {
      setBusyId('');
    }
  };

  const toggleUserActive = async (user: AdminUser) => {
    if (user.role === 'admin') return;
    setBusyId(user.id);
    setError('');
    setActionMessage('');
    try {
      const updated = await api.updateAdminUser(user.id, { active: !user.active });
      setUsers((current) => current.map((item) => (item.id === updated.id ? updated : item)));
      setActionMessage(updated.active ? `Đã kích hoạt tài khoản ${updated.email}.` : `Đã vô hiệu hóa tài khoản ${updated.email}.`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Không thể đổi trạng thái tài khoản.');
    } finally {
      setBusyId('');
    }
  };

  const deleteUser = async (user: AdminUser) => {
    if (user.role === 'admin') return;
    if (!(await dialog.confirm(`Xóa tài khoản ${user.email}? Thao tác này không thể hoàn tác.`))) return;
    setBusyId(user.id);
    setError('');
    setActionMessage('');
    try {
      await api.deleteAdminUser(user.id);
      setUsers((current) => current.filter((item) => item.id !== user.id));
      setActionMessage(`Đã xóa tài khoản ${user.email}.`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Không thể xóa tài khoản.');
    } finally {
      setBusyId('');
    }
  };

  // Faculty Delegation Handlers (TODO(BE-CONTRACT): persist faculty_scope on Core LMS role assignment endpoint)
  const facultyOfficers = useMemo(() => users.filter((u) => u.role === 'faculty'), [users]);
  const eligibleCandidates = useMemo(() => {
    const q = delSearch.trim().toLowerCase();
    return users.filter(
      (u) =>
        u.role !== 'admin' &&
        u.role !== 'faculty' &&
        (!q || `${u.name} ${u.email}`.toLowerCase().includes(q)),
    );
  }, [users, delSearch]);

  const openAddOfficerModal = () => {
    setDelegateModal({ open: true });
    setDelUserId(eligibleCandidates[0]?.id ?? '');
    setDelFaculty('');
    setDelNote('Quản lý khung CTĐT & Đồ thị chương trình');
    setDelSearch('');
    setError('');
    setActionMessage('');
  };

  const openEditOfficerModal = (officer: AdminUser) => {
    setDelegateModal({ open: true, editingUser: officer });
    setDelUserId(officer.id);
    setDelFaculty(scopes[officer.id]?.faculty ?? facultyNames[0] ?? '');
    setDelNote(scopes[officer.id]?.permissionNote ?? 'Quản lý khung CTĐT & Đồ thị chương trình');
    setError('');
    setActionMessage('');
  };

  const handleSaveDelegation = async (e: FormEvent) => {
    e.preventDefault();
    const targetUser = delegateModal.editingUser ?? users.find((u) => u.id === delUserId);
    if (!targetUser) {
      setError('Vui lòng chọn người dùng cần ủy quyền.');
      return;
    }
    if (!delFaculty.trim()) {
      setError('Bắt buộc chọn Khoa quản lý trước khi lưu ủy quyền (UC-AM-02 3a).');
      return;
    }
    setBusyId(targetUser.id);
    setError('');
    setActionMessage('');
    try {
      if (targetUser.role !== 'faculty') {
        const updated = await api.updateAdminUser(targetUser.id, { role: 'faculty' });
        setUsers((prev) => prev.map((u) => (u.id === updated.id ? updated : u)));
      }
      const nextScopes = {
        ...scopes,
        [targetUser.id]: {
          faculty: delFaculty.trim(),
          permissionNote: delNote.trim() || 'Quản lý khung CTĐT & Đồ thị chương trình',
        },
      };
      setScopes(nextScopes);
      saveStoredScopes(nextScopes);
      try {
        await api.updateAcademicCatalog({ type: 'scope', id: targetUser.id, scope: delFaculty.trim() });
      } catch {
        // user may not exist in seed facultyAccounts; local scope map keeps UI synced
      }
      setActionMessage(`Đã cập nhật ủy quyền Cán bộ Khoa cho ${targetUser.name} (${delFaculty.trim()}).`);
      setDelegateModal({ open: false });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Không thể lưu ủy quyền cán bộ Khoa.');
    } finally {
      setBusyId('');
    }
  };

  const handleRevokeOfficer = async (officer: AdminUser) => {
    const fac = scopes[officer.id]?.faculty ?? 'chưa gán Khoa';
    const ok = await dialog.confirm(
      `Thu hồi vai trò Cán bộ Khoa của "${officer.name}" khỏi "${fac}"?\n\nLưu ý: Thao tác này chỉ thu hồi quyền cán bộ Khoa (chuyển về Giảng viên), KHÔNG xóa tài khoản người dùng gốc.`,
    );
    if (!ok) return;
    setBusyId(officer.id);
    setError('');
    setActionMessage('');
    try {
      const updated = await api.updateAdminUser(officer.id, { role: 'teacher' });
      setUsers((prev) => prev.map((u) => (u.id === updated.id ? updated : u)));
      const nextScopes = { ...scopes };
      delete nextScopes[officer.id];
      setScopes(nextScopes);
      saveStoredScopes(nextScopes);
      setActionMessage(`Đã thu hồi vai trò Cán bộ Khoa của ${officer.name} (tài khoản gốc vẫn được giữ nguyên).`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Không thể thu hồi vai trò.');
    } finally {
      setBusyId('');
    }
  };

  // Faculty Unit CRUD inside modal
  const handleSaveFacultyUnit = async (e: FormEvent) => {
    e.preventDefault();
    if (!facCode.trim() || !facName.trim()) return;
    setBusyId('fac-unit');
    setError('');
    try {
      const next = await api.updateAcademicCatalog({
        type: 'faculty',
        id: editingFacId,
        code: facCode.trim().toUpperCase(),
        name: facName.trim(),
      });
      setCatalog(next);
      setFacCode('');
      setFacName('');
      setEditingFacId(undefined);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Không thể lưu đơn vị Khoa.');
    } finally {
      setBusyId('');
    }
  };

  const handleDeleteFacultyUnit = async (id: string, name: string) => {
    if (!(await dialog.confirm(`Xóa đơn vị Khoa "${name}"? Khoa đang có ngành đào tạo trực thuộc sẽ bị chặn xóa.`))) return;
    setBusyId('fac-unit');
    setError('');
    try {
      const next = await api.updateAcademicCatalog({ type: 'facultyDelete', id });
      setCatalog(next);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Không thể xóa Khoa.');
    } finally {
      setBusyId('');
    }
  };

  const filteredUsers = useMemo(() => {
    const q = query.trim().toLowerCase();
    return users.filter((u) => {
      if (roleFilter !== 'all' && u.role !== roleFilter) return false;
      if (q && !`${u.name} ${u.email}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [users, query, roleFilter]);

  return (
    <div className="page">
      <AppHeader />
      <main className="container admin-container">
        <div className="admin-heading" style={{ marginBottom: 14 }}>
          <div>
            <span className="profile-kicker">Phòng Đào tạo · UC-AM-01, UC-AM-02</span>
            <h1 className="page-title">Người dùng</h1>
            <p className="muted">Quản lý tài khoản hệ thống và ủy quyền cán bộ Khoa theo đơn vị quản lý.</p>
          </div>
          {activeTab === 'users' ? (
            <button type="button" className="btn btn-primary" onClick={openCreateModal}>
              <Plus size={14} /> Tạo tài khoản
            </button>
          ) : (
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button type="button" className="btn btn-outline" onClick={() => setFacUnitModalOpen(true)}>
                <Building2 size={14} /> Quản lý danh mục Khoa
              </button>
              <button type="button" className="btn btn-primary" onClick={openAddOfficerModal}>
                <Plus size={14} /> Thêm cán bộ Khoa
              </button>
            </div>
          )}
        </div>

        {/* 2 Horizontal Tabs */}
        <div className="tabs-pill course-detail-tabs" style={{ marginBottom: 16 }}>
          <button type="button" className={activeTab === 'users' ? 'on' : ''} onClick={() => setTab('users')}>
            <Users size={14} /> Danh sách người dùng ({users.length})
          </button>
          <button type="button" className={activeTab === 'faculty-delegation' ? 'on' : ''} onClick={() => setTab('faculty-delegation')}>
            <ShieldCheck size={14} /> Ủy quyền cán bộ Khoa ({facultyOfficers.length})
          </button>
        </div>

        {error && <p className="form-error" role="alert" style={{ marginBottom: 12 }}>{error}</p>}
        {actionMessage && <p className="admin-success" role="status" style={{ marginBottom: 12 }}>{actionMessage}</p>}

        {activeTab === 'users' ? (
          <section className="dashboard-section">
            <div className="admin-filter-row" style={{ marginBottom: 14 }}>
              <div style={{ position: 'relative', display: 'inline-flex', alignItems: 'center', flex: '1 1 240px' }}>
                <Search size={14} style={{ position: 'absolute', left: 10, color: 'var(--muted)' }} />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Tìm theo tên hoặc email..."
                  style={{ paddingLeft: 32, width: '100%' }}
                />
              </div>
              <select aria-label="Lọc vai trò" value={roleFilter} onChange={(e) => setRoleFilter(e.target.value as 'all' | Role)}>
                <option value="all">Tất cả vai trò</option>
                <option value="student">Sinh viên</option>
                <option value="teacher">Giảng viên</option>
                <option value="faculty">Cán bộ Khoa</option>
                <option value="admin">Quản trị viên</option>
              </select>
            </div>

            {loading ? (
              <p className="muted">Đang tải danh sách người dùng...</p>
            ) : (
              <div className="academic-table">
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>Họ và tên</th>
                      <th>Email</th>
                      <th>Vai trò</th>
                      <th>Trạng thái</th>
                      <th>Thao tác</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredUsers.map((user) => (
                      <tr key={user.id}>
                        <td><strong>{user.name}</strong></td>
                        <td>{user.email}</td>
                        <td><span className="pill-badge">{roleLabels[user.role]}</span></td>
                        <td>
                          <span className={`pill-badge ${user.active ? 'green' : 'red'}`}>
                            {user.active ? <><CheckCircle2 size={11} /> Hoạt động</> : <><Lock size={11} /> Đã khóa</>}
                          </span>
                        </td>
                        <td style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                          <button type="button" className="btn btn-outline sm" disabled={busyId === user.id} onClick={() => startEditUser(user)}>
                            <Pencil size={12} /> Sửa
                          </button>
                          <button type="button" className="btn btn-outline sm" disabled={busyId === user.id} onClick={() => { setPasswordTarget(user); setTemporaryPassword(''); }}>
                            <KeyRound size={12} /> Đặt lại MK
                          </button>
                          {user.role !== 'admin' && (
                            <>
                              <button type="button" className="btn btn-outline sm" disabled={busyId === user.id} onClick={() => void toggleUserActive(user)}>
                                {user.active ? 'Khóa' : 'Kích hoạt'}
                              </button>
                              <button type="button" className="btn btn-reject sm" disabled={busyId === user.id} onClick={() => void deleteUser(user)}>
                                <Trash2 size={12} /> Xóa
                              </button>
                            </>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        ) : (
          <section className="dashboard-section">
            <div style={{ marginBottom: 12 }}>
              <h2 className="admin-card-title" style={{ marginBottom: 4 }}>Danh sách Cán bộ Khoa được ủy quyền</h2>
              <p className="muted-s">Gán hoặc thu hồi vai trò Cán bộ Khoa kèm phạm vi đơn vị Khoa quản lý (<code>UC-AM-02</code>).</p>
            </div>
            {facultyOfficers.length === 0 ? (
              <div style={{ textAlign: 'center', padding: 28 }}>
                <UserCheck size={24} color="var(--muted)" />
                <p className="muted" style={{ margin: '8px 0 12px' }}>Chưa có cán bộ Khoa nào được ủy quyền.</p>
                <button type="button" className="btn btn-primary sm" onClick={openAddOfficerModal}>+ Thêm cán bộ Khoa</button>
              </div>
            ) : (
              <div className="academic-table">
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>Họ và tên</th>
                      <th>Email</th>
                      <th>Khoa quản lý</th>
                      <th>Vai trò / Phạm vi quyền</th>
                      <th>Trạng thái</th>
                      <th>Thao tác</th>
                    </tr>
                  </thead>
                  <tbody>
                    {facultyOfficers.map((officer) => {
                      const info = scopes[officer.id];
                      return (
                        <tr key={officer.id}>
                          <td><strong>{officer.name}</strong></td>
                          <td>{officer.email}</td>
                          <td>{info?.faculty ?? <span className="form-error">Chưa gán Khoa</span>}</td>
                          <td>{info?.permissionNote ?? 'Quản lý khung CTĐT & Đồ thị chương trình'}</td>
                          <td>
                            <span className={`pill-badge ${officer.active ? 'green' : 'red'}`}>
                              {officer.active ? <><CheckCircle2 size={11} /> Hoạt động</> : <><Lock size={11} /> Đã khóa</>}
                            </span>
                          </td>
                          <td style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                            <button type="button" className="btn btn-outline sm" disabled={busyId === officer.id} onClick={() => openEditOfficerModal(officer)}>
                              <Pencil size={12} /> Sửa
                            </button>
                            <button type="button" className="btn btn-reject sm" disabled={busyId === officer.id} onClick={() => void handleRevokeOfficer(officer)}>
                              <UserMinus size={12} /> Thu hồi
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}

        {/* Modal: Create Account */}
        {createOpen && (
          <div className="dialog-backdrop" role="presentation" onClick={() => setCreateOpen(false)}>
            <form className="dialog-card admin-modal-card" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()} onSubmit={handleCreateAccount}>
              <h2 className="dialog-title">Tạo tài khoản mới</h2>
              <div className="form-grid-2">
                <label className="field"><span>Họ và tên *</span><input required value={newFullName} onChange={(e) => setNewFullName(e.target.value)} placeholder="VD: Nguyễn Văn A" /></label>
                <label className="field"><span>Email *</span><input type="email" required value={newEmail} onChange={(e) => setNewEmail(e.target.value)} placeholder="email@g4lms.edu.vn" /></label>
              </div>
              <div className="form-grid-2">
                <label className="field">
                  <span>Vai trò *</span>
                  <select value={newRole} onChange={(e) => setNewRole(e.target.value as Role)}>
                    <option value="student">Sinh viên</option>
                    <option value="teacher">Giảng viên</option>
                    <option value="faculty">Cán bộ Khoa</option>
                    <option value="admin">Quản trị viên</option>
                  </select>
                </label>
                <label className="field">
                  <span>Mật khẩu tạm thời *</span>
                  <input type="password" required minLength={8} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder="≥8 ký tự, 1 hoa, 1 số" />
                </label>
              </div>
              {newRole === 'faculty' && (
                <label className="field">
                  <span>Khoa quản lý (bắt buộc) *</span>
                  <select required value={newFacultyScope} onChange={(e) => setNewFacultyScope(e.target.value)}>
                    <option value="">-- Chọn Khoa quản lý --</option>
                    {facultyNames.map((f) => <option key={f} value={f}>{f}</option>)}
                  </select>
                </label>
              )}
              <div className="dialog-actions">
                <button type="button" className="btn btn-outline" onClick={() => setCreateOpen(false)}>Hủy</button>
                <button type="submit" className="btn btn-primary" disabled={busyId === 'create'}>Tạo tài khoản</button>
              </div>
            </form>
          </div>
        )}

        {/* Modal: Edit User */}
        {editTarget && (
          <div className="dialog-backdrop" role="presentation" onClick={() => setEditTarget(null)}>
            <form className="dialog-card admin-modal-card" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()} onSubmit={saveEditUser}>
              <h2 className="dialog-title">Chỉnh sửa tài khoản · {editTarget.email}</h2>
              <div className="form-grid-2">
                <label className="field"><span>Họ tên *</span><input required value={editName} onChange={(e) => setEditName(e.target.value)} /></label>
                <label className="field"><span>Email *</span><input type="email" required value={editEmail} onChange={(e) => setEditEmail(e.target.value)} /></label>
              </div>
              <label className="field">
                <span>Vai trò</span>
                <select value={editRole} onChange={(e) => setEditRole(e.target.value as Role)} disabled={editTarget.role === 'admin'}>
                  <option value="student">Sinh viên</option>
                  <option value="teacher">Giảng viên</option>
                  <option value="faculty">Cán bộ Khoa</option>
                  <option value="admin">Quản trị viên</option>
                </select>
              </label>
              {editRole === 'faculty' && (
                <label className="field">
                  <span>Khoa quản lý *</span>
                  <select required value={editFacultyScope} onChange={(e) => setEditFacultyScope(e.target.value)}>
                    <option value="">-- Chọn Khoa quản lý --</option>
                    {facultyNames.map((f) => <option key={f} value={f}>{f}</option>)}
                  </select>
                </label>
              )}
              <div className="dialog-actions">
                <button type="button" className="btn btn-outline" onClick={() => setEditTarget(null)}>Hủy</button>
                <button type="submit" className="btn btn-primary" disabled={busyId === editTarget.id}>Lưu thay đổi</button>
              </div>
            </form>
          </div>
        )}

        {/* Modal: Reset Password */}
        {passwordTarget && (
          <div className="dialog-backdrop" role="presentation" onClick={() => setPasswordTarget(null)}>
            <form className="dialog-card admin-modal-card" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()} onSubmit={resetPassword}>
              <h2 className="dialog-title">Đặt lại mật khẩu tạm · {passwordTarget.email}</h2>
              <label className="field">
                <span>Mật khẩu tạm mới *</span>
                <input type="password" required minLength={8} value={temporaryPassword} onChange={(e) => setTemporaryPassword(e.target.value)} placeholder="Ít nhất 8 ký tự, 1 chữ hoa, 1 chữ số" />
              </label>
              <div className="dialog-actions">
                <button type="button" className="btn btn-outline" onClick={() => setPasswordTarget(null)}>Hủy</button>
                <button type="submit" className="btn btn-primary" disabled={busyId === passwordTarget.id}>Cập nhật mật khẩu</button>
              </div>
            </form>
          </div>
        )}

        {/* Modal: Add / Edit Faculty Officer Delegation */}
        {delegateModal.open && (
          <div className="dialog-backdrop" role="presentation" onClick={() => setDelegateModal({ open: false })}>
            <form className="dialog-card admin-modal-card" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()} onSubmit={handleSaveDelegation}>
              <h2 className="dialog-title">
                {delegateModal.editingUser ? `Cập nhật ủy quyền · ${delegateModal.editingUser.name}` : 'Thêm cán bộ Khoa'}
              </h2>
              {!delegateModal.editingUser && (
                <>
                  <label className="field">
                    <span>Tìm người dùng hiện có</span>
                    <input value={delSearch} onChange={(e) => setDelSearch(e.target.value)} placeholder="Lọc theo tên hoặc email..." />
                  </label>
                  <label className="field">
                    <span>Chọn người dùng *</span>
                    <select required value={delUserId} onChange={(e) => setDelUserId(e.target.value)}>
                      <option value="">-- Chọn người dùng --</option>
                      {eligibleCandidates.map((u) => (
                        <option key={u.id} value={u.id}>{u.name} ({u.email} · {roleLabels[u.role]})</option>
                      ))}
                    </select>
                  </label>
                </>
              )}
              <label className="field">
                <span>Khoa quản lý (bắt buộc theo UC-AM-02) *</span>
                <select required value={delFaculty} onChange={(e) => setDelFaculty(e.target.value)}>
                  <option value="">-- Chọn đơn vị Khoa --</option>
                  {facultyNames.map((f) => <option key={f} value={f}>{f}</option>)}
                </select>
              </label>
              <label className="field">
                <span>Phạm vi quyền áp dụng</span>
                <input value={delNote} onChange={(e) => setDelNote(e.target.value)} placeholder="Quản lý khung CTĐT & Đồ thị chương trình" />
              </label>
              <div className="dialog-actions">
                <button type="button" className="btn btn-outline" onClick={() => setDelegateModal({ open: false })}>Hủy</button>
                <button type="submit" className="btn btn-primary" disabled={Boolean(busyId)}>
                  {delegateModal.editingUser ? 'Lưu thay đổi' : 'Xác nhận ủy quyền'}
                </button>
              </div>
            </form>
          </div>
        )}

        {/* Modal: Manage Faculty Units */}
        {facUnitModalOpen && (
          <div className="dialog-backdrop" role="presentation" onClick={() => setFacUnitModalOpen(false)}>
            <div className="dialog-card admin-modal-card" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
              <h2 className="dialog-title">Quản lý danh mục đơn vị Khoa</h2>
              <form className="admin-form" onSubmit={handleSaveFacultyUnit} style={{ marginBottom: 14 }}>
                <div className="form-grid-2">
                  <label className="field"><span>Mã Khoa *</span><input required value={facCode} onChange={(e) => setFacCode(e.target.value)} placeholder="VD: CSE" /></label>
                  <label className="field"><span>Tên Khoa *</span><input required value={facName} onChange={(e) => setFacName(e.target.value)} placeholder="VD: Khoa KH&KT Máy tính" /></label>
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button type="submit" className="btn btn-primary sm" disabled={busyId === 'fac-unit'}>
                    {editingFacId ? 'Lưu cập nhật Khoa' : '+ Thêm đơn vị Khoa'}
                  </button>
                  {editingFacId && (
                    <button type="button" className="btn btn-outline sm" onClick={() => { setEditingFacId(undefined); setFacCode(''); setFacName(''); }}>
                      Hủy sửa
                    </button>
                  )}
                </div>
              </form>
              <div className="academic-table" style={{ maxHeight: 220, overflowY: 'auto' }}>
                <table className="admin-table">
                  <thead><tr><th>Mã</th><th>Tên Khoa</th><th>Thao tác</th></tr></thead>
                  <tbody>
                    {(catalog?.faculties ?? []).map((f) => (
                      <tr key={f.id}>
                        <td><code>{f.code}</code></td>
                        <td>{f.name}</td>
                        <td style={{ display: 'flex', gap: 6 }}>
                          <button type="button" className="btn btn-outline sm" onClick={() => { setEditingFacId(f.id); setFacCode(f.code); setFacName(f.name); }}>Sửa</button>
                          <button type="button" className="btn btn-reject sm" onClick={() => void handleDeleteFacultyUnit(f.id, f.name)}>Xóa</button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="dialog-actions" style={{ marginTop: 12 }}>
                <button type="button" className="btn btn-outline" onClick={() => setFacUnitModalOpen(false)}>Đóng</button>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
