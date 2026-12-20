import { Eye, EyeOff, GraduationCap } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, USE_MOCK_API } from '../api/client';
import { useAuth } from '../features/auth/AuthContext';
import { useAsync } from '../features/common/useAsync';
import { useLanguage } from '../features/i18n/LanguageContext';
import { defaultProtectedRoute } from '../features/auth/roleRoutes';
import { mockAccounts, mockPassword } from '../../mockdata/accounts';

export default function LoginPage() {
  const [identity, setIdentity] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const { setUser, authError } = useAuth();
  const { language } = useLanguage();
  const nav = useNavigate();
  const { data, error: statsError } = useAsync(() => api.getLoginHeroStats(), []);
  const stats = data ?? [];
  const [error, setError] = useState('');
  const [resetMessage, setResetMessage] = useState('');

  useEffect(() => {
    if (authError) setError(authError);
  }, [authError]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const user = await api.login(identity.trim(), password);
      setUser(user);
      nav(user.passwordResetRequired ? '/change-password' : defaultProtectedRoute(user.role), { replace: true });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Không thể đăng nhập.');
    } finally {
      setBusy(false);
    }
  };

  const requestPasswordReset = () => {
    setError('');
    setResetMessage('Vui lòng liên hệ quản trị viên để được cấp mật khẩu tạm thời.');
  };

  const quickAccounts = [
    { roleLabel: 'Sinh viên', email: mockAccounts.student.email },
    { roleLabel: 'Giảng viên', email: mockAccounts.teacher.email },
    { roleLabel: 'Cán bộ Khoa', email: mockAccounts.faculty.email },
    { roleLabel: 'Quản trị viên', email: mockAccounts.admin.email },
  ];

  return (
    <div className="login-page">
      <section className="login-hero">
        <div className="hero-logo"><GraduationCap size={16} /> G4LMS</div>
        <div className="hero-card">
          <h2>Chào mừng đến G4LMS</h2>
          <p>Hệ thống học tập thích ứng dựa trên Knowledge Graph — cá nhân hoá lộ trình học cho từng học viên.</p>
          <div className="hero-stats">
            {stats.map((item) => (
              <div key={item.labelVi}>
                <b>{item.value}</b>
                <span>{language === 'vi' ? item.labelVi : item.labelEn}</span>
              </div>
            ))}
          </div>
          {statsError && <p className="form-error" role="alert">{statsError.message}</p>}
        </div>
      </section>

      <section className="login-form-wrap">
        <form className="login-form" onSubmit={submit}>
          <div className="login-brand-head">
            <span className="login-brand-badge"><GraduationCap size={16} /> G4LMS</span>
            <h1>Đăng nhập</h1>
            <p className="muted">Nhập tài khoản của bạn để tự động vào không gian làm việc phù hợp.</p>
          </div>

          <label className="field">
            <span>Tên đăng nhập hoặc email</span>
            <input
              value={identity}
              onChange={(e) => setIdentity(e.target.value)}
              placeholder="email@g4lms.edu.vn"
              autoComplete="username"
              required
            />
          </label>
          <label className="field">
            <span>Mật khẩu</span>
            <div className="pw">
              <input
                type={show ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Nhập mật khẩu"
                autoComplete="current-password"
                required
              />
              <button type="button" onClick={() => setShow((s) => !s)} aria-label="Hiện/ẩn mật khẩu">
                {show ? <EyeOff size={13} /> : <Eye size={13} />}
              </button>
            </div>
          </label>
          <a className="forgot" href="#" onClick={(e) => { e.preventDefault(); requestPasswordReset(); }}>Quên mật khẩu?</a>

          {error && <p className="form-error" role="alert">{error}</p>}
          {resetMessage && <p className="admin-success" role="status">{resetMessage}</p>}
          <button className="btn btn-primary btn-block" disabled={busy || !identity.trim() || !password.trim()}>
            {busy ? 'Đang đăng nhập...' : 'Đăng nhập'}
          </button>

          <p className="no-account">
            Chưa có tài khoản?{' '}
            <a
              href="#"
              onClick={(e) => {
                e.preventDefault();
                setError('');
                setResetMessage('Vui lòng liên hệ quản trị viên qua email support@g4lms.edu.vn hoặc Phòng Đào tạo để được cấp tài khoản.');
              }}
            >
              Liên hệ quản trị viên
            </a>
          </p>

          {USE_MOCK_API && (
            <details className="login-mock-details">
              <summary>Tài khoản thử nghiệm (chỉ hiện ở chế độ mock)</summary>
              <div className="login-mock-list">
                {quickAccounts.map((acc) => (
                  <button
                    key={acc.email}
                    type="button"
                    className="login-mock-chip"
                    onClick={() => {
                      setIdentity(acc.email);
                      setPassword(mockPassword);
                      setError('');
                    }}
                  >
                    <strong>{acc.roleLabel}</strong>
                    <code>{acc.email}</code>
                  </button>
                ))}
              </div>
            </details>
          )}
        </form>
      </section>
    </div>
  );
}
