# G4LMS Frontend

Giao diện web cho hệ thống **G4LMS (Graph-based Adaptive Learning Management System)** phục vụ 4 vai trò theo đặc tả Chương 3 (`FR01–FR07`, `NFR01–NFR12`):

- **Sinh viên (`student`)**: Lộ trình học cá nhân hóa, đồ thị tri thức học phần, bài học vi mô, bài kiểm tra cuối bài, gợi ý học bù (`2eX > nX`) và theo dõi tiến độ.
- **Giảng viên (`teacher`)**: Biên soạn đồ thị học phần (`D1–D4`), bài học vi mô, bài kiểm tra (nhập thủ công & import PDF/Excel/Word), cơ cấu điểm (tùy chọn) và phân tích học tập lớp.
- **Cán bộ Khoa (`faculty`)**: Quản lý ngành đào tạo, danh mục học phần, khung chương trình đào tạo theo khóa tuyển sinh (`1 khóa = 1 khung duy nhất`), Master Graph và biên tập/phát hành trực tiếp đồ thị chương trình (`K1–K4`).
- **Quản trị viên (`admin`)**: Trang chủ hướng dẫn, thông báo toàn trường, quản trị tài khoản & ủy quyền cán bộ Khoa, quản trị chương trình/lớp học phần và ghi danh sinh viên.

## Công nghệ

- React 18, TypeScript 5.6, Vite 5, React Router 6, D3.js 7, Lucide React
- Client-side Quiz Importer: `xlsx`, `mammoth`, `pdfjs-dist` (lazy-loaded)

## Cài đặt & Chạy

```bash
npm ci
cp .env.example .env.local
npm run dev
```

### Biến môi trường

| Biến | Giá trị mặc định | Mô tả |
|---|---|---|
| `VITE_API_BASE_URL` | `/api` | Tiền tố API Core LMS |
| `VITE_BACKEND_URL` | `http://localhost:8000` | Địa chỉ Backend dùng cho Vite dev proxy |

## Scripts

```bash
npm run dev        # Chạy dev server (http://localhost:5173)
npm run typecheck  # Kiểm tra TypeScript (tsc --noEmit)
npm run build      # Kiểm tra kiểu và đóng gói production (dist/)
npm run preview    # Xem trước bản production build
```
