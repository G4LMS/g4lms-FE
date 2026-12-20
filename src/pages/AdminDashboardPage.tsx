import { AlertCircle, Bell, BookOpen, CheckCircle2, Layers, ShieldCheck, UserCheck, Users } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api } from '../api/client';
import { AppHeader } from '../features/layout/AppHeader';
import ProfileSettings from '../features/profile/ProfileSettings';
import type { AdminStats } from '../types';

export default function AdminDashboardPage() {
  const [params] = useSearchParams();
  const isProfile = params.get('tab') === 'profile';
  const [stats, setStats] = useState<AdminStats | null>(null);

  useEffect(() => {
    if (isProfile) return;
    let active = true;
    void api.getAdminStats().then((data) => {
      if (active) setStats(data);
    }).catch(() => {
      // keep silent read-only fallback
    });
    return () => { active = false; };
  }, [isProfile]);

  return (
    <div className="page">
      <AppHeader />
      <main className="container admin-container">
        {isProfile ? (
          <>
            <div className="admin-heading" style={{ marginBottom: 16 }}>
              <div>
                <span className="profile-kicker">Phòng Đào tạo · Tài khoản cá nhân</span>
                <h1 className="page-title">Hồ sơ &amp; Đổi mật khẩu</h1>
              </div>
            </div>
            <ProfileSettings />
          </>
        ) : (
          <div style={{ display: 'grid', gap: 18 }}>
            <header className="admin-heading">
              <div>
                <span className="profile-kicker">G4LMS · Phòng Đào tạo</span>
                <h1 className="page-title">Hướng dẫn sử dụng dành cho Quản trị viên</h1>
                <p className="muted">
                  Phạm vi quản trị hệ thống: quản lý thông báo, tài khoản &amp; hồ sơ hành chính, ủy quyền cán bộ Khoa, quản trị lớp học phần và ghi danh sinh viên (<code>UC-AM-01..03</code>).
                </p>
              </div>
            </header>

            {/* Thin Read-Only KPI Bar */}
            <section className="attendance-summary" aria-label="Thống kê nhanh">
              <div>
                <span>Tổng Sinh viên</span>
                <strong style={{ fontVariantNumeric: 'tabular-nums' }}>{stats?.students ?? '—'}</strong>
              </div>
              <div>
                <span>Giảng viên</span>
                <strong style={{ fontVariantNumeric: 'tabular-nums' }}>{stats?.teachers ?? '—'}</strong>
              </div>
              <div>
                <span>Lớp học phần / Khóa học</span>
                <strong style={{ fontVariantNumeric: 'tabular-nums' }}>{stats?.courses ?? '—'}</strong>
              </div>
              <div>
                <span>Lượt ghi danh</span>
                <strong style={{ fontVariantNumeric: 'tabular-nums' }}>{stats?.enrollments ?? '—'}</strong>
              </div>
            </section>

            {/* 2x2 Guide Grid by Taskboard Section */}
            <section>
              <h2 className="admin-card-title" style={{ marginBottom: 12 }}>Hướng dẫn theo từng mục trên thanh điều hướng</h2>
              <div className="form-grid-2" style={{ gap: 14 }}>
                <article className="dashboard-section" style={{ margin: 0 }}>
                  <h3 style={{ display: 'flex', alignItems: 'center', gap: 8, margin: '0 0 8px', fontSize: 15 }}>
                    <Bell size={16} color="var(--primary)" /> 1. Thông báo
                  </h3>
                  <p className="muted-s" style={{ marginBottom: 8 }}>
                    Đăng, chỉnh sửa hoặc gỡ thông báo học vụ chung toàn trường hoặc gửi riêng cho một lớp học phần cụ thể.
                  </p>
                  <ul className="muted-s" style={{ paddingLeft: 18, margin: 0, display: 'grid', gap: 4 }}>
                    <li>Chọn phạm vi <strong>Toàn trường</strong> hoặc <strong>Theo khóa học</strong>.</li>
                    <li>Lưu ở trạng thái <strong>Bản nháp</strong> hoặc <strong>Đăng ngay</strong>.</li>
                  </ul>
                </article>

                <article className="dashboard-section" style={{ margin: 0 }}>
                  <h3 style={{ display: 'flex', alignItems: 'center', gap: 8, margin: '0 0 8px', fontSize: 15 }}>
                    <Users size={16} color="var(--primary)" /> 2. Người dùng &amp; Ủy quyền cán bộ Khoa
                  </h3>
                  <p className="muted-s" style={{ marginBottom: 8 }}>
                    Quản trị vòng đời tài khoản (<code>UC-AM-01</code>) và cấp/thu hồi vai trò theo đơn vị Khoa (<code>UC-AM-02</code>).
                  </p>
                  <ul className="muted-s" style={{ paddingLeft: 18, margin: 0, display: 'grid', gap: 4 }}>
                    <li>Tab <strong>Danh sách người dùng</strong>: tạo mới, sửa thông tin, đặt lại mật khẩu tạm, kích hoạt/khóa tài khoản.</li>
                    <li>Tab <strong>Ủy quyền cán bộ Khoa</strong>: gán hoặc thu hồi quyền cán bộ Khoa gắn với đúng đơn vị Khoa quản lý.</li>
                  </ul>
                </article>

                <article className="dashboard-section" style={{ margin: 0 }}>
                  <h3 style={{ display: 'flex', alignItems: 'center', gap: 8, margin: '0 0 8px', fontSize: 15 }}>
                    <Layers size={16} color="var(--primary)" /> 3. Chương trình
                  </h3>
                  <p className="muted-s" style={{ marginBottom: 8 }}>
                    Tra cứu cấu trúc Khoa → Ngành → Năm / Học kỳ và quản lý mở lớp học phần phục vụ ghi danh.
                  </p>
                  <ul className="muted-s" style={{ paddingLeft: 18, margin: 0, display: 'grid', gap: 4 }}>
                    <li>Sử dụng bộ lọc 4 tiêu chí: <strong>Khoa · Ngành · Năm · Học kỳ</strong>.</li>
                    <li>Tạo, sửa hoặc xóa lớp học phần ngay trong từng khối Khoa tương ứng.</li>
                  </ul>
                </article>

                <article className="dashboard-section" style={{ margin: 0 }}>
                  <h3 style={{ display: 'flex', alignItems: 'center', gap: 8, margin: '0 0 8px', fontSize: 15 }}>
                    <UserCheck size={16} color="var(--primary)" /> 4. Ghi danh
                  </h3>
                  <p className="muted-s" style={{ marginBottom: 8 }}>
                    Quản lý danh sách sinh viên tham gia từng lớp học phần (<code>UC-AM-03</code>).
                  </p>
                  <ul className="muted-s" style={{ paddingLeft: 18, margin: 0, display: 'grid', gap: 4 }}>
                    <li>Chọn lớp học phần và sinh viên hợp lệ để ghi danh mới.</li>
                    <li>Hủy ghi danh kèm hộp thoại xác nhận khi cần điều chỉnh lớp.</li>
                  </ul>
                </article>
              </div>
            </section>

            {/* Quick 4-step Workflow */}
            <section className="dashboard-section">
              <h2 className="admin-card-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <CheckCircle2 size={16} color="var(--green)" /> Quy trình chuẩn nhanh (1 → 2 → 3 → 4)
              </h2>
              <div className="form-grid-2" style={{ gap: 10 }}>
                <div className="proposal-card"><strong>Bước 1 · Tạo tài khoản</strong><p className="muted-s" style={{ marginTop: 4 }}>Vào <b>Người dùng</b> → bấm <b>+ Tạo tài khoản</b> cấp email, vai trò và mật khẩu tạm.</p></div>
                <div className="proposal-card"><strong>Bước 2 · Ủy quyền cán bộ Khoa</strong><p className="muted-s" style={{ marginTop: 4 }}>Mở tab <b>Ủy quyền cán bộ Khoa</b> → chọn người dùng và bắt buộc gán đúng Khoa quản lý.</p></div>
                <div className="proposal-card"><strong>Bước 3 · Kiểm tra / mở lớp</strong><p className="muted-s" style={{ marginTop: 4 }}>Vào <b>Chương trình</b> → lọc theo Khoa/Ngành/Năm/Học kỳ và mở lớp học phần cần thiết.</p></div>
                <div className="proposal-card"><strong>Bước 4 · Ghi danh sinh viên</strong><p className="muted-s" style={{ marginTop: 4 }}>Vào <b>Ghi danh</b> → thêm sinh viên đang hoạt động vào lớp học phần đích.</p></div>
              </div>
            </section>

            {/* Common Notes & Troubleshooting */}
            <section className="dashboard-section">
              <h2 className="admin-card-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <AlertCircle size={16} color="var(--orange)" /> Lưu ý &amp; Xử lý lỗi thường gặp
              </h2>
              <ul className="muted-s" style={{ paddingLeft: 18, margin: 0, display: 'grid', gap: 6 }}>
                <li><strong>Trùng email / mã định danh:</strong> Hệ thống từ chối tạo mới và giữ nguyên dữ liệu cũ khi email hoặc mã sinh viên đã tồn tại (<code>UC-AM-01 3b</code>).</li>
                <li><strong>Tài khoản bị vô hiệu hóa:</strong> Không thể đăng nhập vào hệ thống (<code>UC-UM-01 2b</code>) và bị chặn khi ghi danh vào lớp học phần (<code>UC-AM-03 3b</code>).</li>
                <li><strong>Bắt buộc đổi mật khẩu lần đầu:</strong> Tài khoản mới tạo hoặc vừa đặt lại mật khẩu tạm sẽ tự chuyển tới màn hình đổi mật khẩu khi đăng nhập.</li>
                <li><strong>Ràng buộc phạm vi Khoa:</strong> Khi cấp vai trò <em>Cán bộ Khoa</em>, bắt buộc chọn đơn vị Khoa quản lý (<code>UC-AM-02 3a</code>).</li>
                <li><strong>Hồ sơ &amp; Đổi mật khẩu cá nhân:</strong> Bấm vào biểu tượng avatar ở góc trên phải màn hình → chọn <strong>Hồ sơ</strong> để cập nhật thông tin hoặc đổi mật khẩu của bạn.</li>
                <li><ShieldCheck size={13} style={{ verticalAlign: -2 }} /> <strong>Ranh giới nghiệp vụ:</strong> Theo đặc tả <code>FR01–FR02</code>, Cán bộ Khoa trực tiếp kiểm duyệt &amp; phát hành đồ thị chương trình; Admin không biên tập đồ thị chương trình hay nội dung bài giảng.</li>
              </ul>
            </section>

            <p className="muted-s" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <BookOpen size={13} /> Chọn trực tiếp các mục <strong>Thông báo</strong>, <strong>Người dùng</strong>, <strong>Chương trình</strong> hoặc <strong>Ghi danh</strong> trên thanh điều hướng phía trên để bắt đầu làm việc.
            </p>
          </div>
        )}
      </main>
    </div>
  );
}
