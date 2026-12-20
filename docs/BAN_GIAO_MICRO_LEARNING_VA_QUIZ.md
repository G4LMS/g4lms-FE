# Bàn giao Micro-learning UI, Quiz sau bài học & Import PDF/Excel/Word (`g4lms-FE`)

## 1. Trạng thái hiện thực

| Tính năng | Trạng thái | Ghi chú |
|---|---|---|
| **Micro-learning UI (Sinh viên)** (`StudentNodeLearnPage.tsx`, `SafeVideoPlayer.tsx`) | Hoàn thành | Sticky reading progress, header ngữ cảnh (tuần, thời lượng, Bloom), chặn bài khóa kèm jump tới tiên quyết, tab Video/Đọc bài/Quiz linh hoạt, `SafeVideoPlayer` (YouTube/Vimeo/MP4 + transcript), code block có nút chép, hoàn thành bài không Quiz (`FR05.3`) |
| **Quiz sau bài học (Sinh viên)** (`StudentQuizPage.tsx`) | Hoàn thành | Pre-quiz info (ngưỡng đạt, số lượt), thanh tiến độ trả lời, nút đánh dấu xem lại (`Flag`), timer server-synced, modal cảnh báo câu bỏ trống, màn hình kết quả Đạt/Chưa đạt + review từng câu + làm lại khi còn lượt |
| **Tạo & Quản lý Quiz thủ công (Giảng viên)** (`ConceptAuthoringWorkspace.tsx`) | Giữ nguyên & hoàn thiện | Song song 2 tab ngang hàng (`Nhập thủ công` \| `Import từ file PDF/Excel/Word`), dùng chung `quizQuestions` & form xuất bản |
| **Import Quiz đa định dạng trên FE** (`quizImporter.ts`, `QuizImportPanel.tsx`) | Hoàn thành (client-side) | Hỗ trợ `.csv`, `.xlsx`, `.xls`, `.docx`, `.pdf` (có text), nút tải file mẫu, dữ liệu mẫu nhanh, preview & sửa lỗi inline, gộp hoặc thay thế câu hỏi |

---

## 2. Danh sách file & thư viện mới cài

### Thư viện npm mới cài (lazy-load qua dynamic `import()`)
- `xlsx`: đọc tệp `.xlsx`, `.xls`
- `mammoth`: trích văn bản từ `.docx`
- `pdfjs-dist`: trích văn bản từng trang kèm `sourcePage` từ `.pdf`

### File tạo mới / chỉnh sửa trong `g4lms-FE`
- `src/features/common/SafeVideoPlayer.tsx` *(tạo mới)*
- `src/pages/StudentNodeLearnPage.tsx` *(nâng cấp)*
- `src/pages/StudentQuizPage.tsx` *(nâng cấp)*
- `src/features/teacher/quizImporter.ts` *(tạo mới)*
- `src/features/teacher/QuizImportPanel.tsx` *(tạo mới)*
- `src/features/teacher/ConceptAuthoringWorkspace.tsx` *(tích hợp 2 luồng Thủ công | Import)*
- `src/types/index.ts` *(mở rộng `ContentItem.role`)*
- `src/styles/global.css` *(bổ sung CSS reading progress, video 16:9, code block, quiz dropzone)*
- `mockdata/microLearningFixtures.ts` *(tạo mới — dữ liệu mẫu Micro-learning & CSV/TXT import)*

### Định dạng file mẫu Importer hỗ trợ
- **CSV / Excel:** Cột `Câu hỏi` (`Question`), `A`, `B`, `C`, `D` (`E`, `F`), `Đáp án đúng` (`A..F` hoặc `1..6`), tùy chọn: `Giải thích`, `Bloom` (`1..6`), `Điểm`.
- **Word (`.docx`) / PDF có text / TXT:** `Câu 1: ...`, phương án `A. ...` (hoặc `*A. ...`), `Đáp án: B`, `Giải thích: ...`, `Bloom: 2`, `Điểm: 1`.

---

## 3. Giới hạn hiện tại trên Frontend
- File **`.doc` nhị phân cũ**: trình duyệt không giải mã được trực tiếp — hệ thống hiển thị thông báo hướng dẫn mở bằng Word và lưu lại sang `.docx`.
- **PDF dạng ảnh quét (scan)**: chưa có OCR client-side — hệ thống kiểm tra độ dài lớp text (`< 20` ký tự) và báo lỗi thân thiện đề nghị dùng PDF có text, chuyển sang `.docx`/`.xlsx`, hoặc chờ BE AI/OCR parser.

---

## 4. Hợp đồng API cần phối hợp BE (`// TODO(BE-CONTRACT)`)
1. **`FR05.3` Đánh dấu hoàn thành bài không có Quiz:** Hiện chế độ HTTP hiển thị ghi nhận chờ endpoint `POST /api/student/courses/{courseId}/nodes/{nodeId}/complete` (chế độ mock lưu trong `g4lms.mock.lessonCompleted.{courseId}`).
2. **Import đề thi phía server (tùy chọn cho PDF scan / `.doc`):** Endpoint `POST /api/teacher/quizzes/import` (`multipart/form-data`) trả về danh sách câu hỏi chuẩn hóa + `sourcePage`.
3. **Đồng bộ `ContentItem.role` & `transcript`:** Bổ sung hỗ trợ `role: 'video' | 'reference'` và trường `transcript` trên API `GET/POST /api/nodes/{nodeId}/contents`.

---

## 5. Checklist kiểm thử thủ công cho QA
1. **Micro-learning (SV):**
   - Mở bài có Video + Đọc + Ví dụ + Quiz → kiểm tra thanh tiến độ đọc cuộn, phát video, sao chép code block, bấm CTA **"Hoàn thành xem/đọc & Làm Quiz cuối bài"**.
   - Mở bài không có Quiz → bấm **"Đánh dấu hoàn thành bài học"** (mock mode xác nhận cập nhật trạng thái).
   - Mở bài đang khóa → xác nhận hiện danh sách tiên quyết còn thiếu và nút nhảy tới bài nền.
   - Bật `VITE_USE_MOCK_API=false` và ngắt API → xác nhận **không** rơi ngầm về mock, hiển thị lỗi + nút Thử lại.
2. **Quiz (SV):**
   - Bấm làm bài, thử **Đánh dấu xem lại**, bỏ trống 1 câu và bấm Nộp → xác nhận hiện Modal cảnh báo số câu chưa làm.
   - Nộp bài → kiểm tra badge Đạt/Chưa đạt (có icon + chữ), lời giải thích từng câu, và nút **Làm lại Quiz** khi chưa đạt & còn lượt.
3. **Quiz Thủ công & Import (GV):**
   - Ở tab **Nhập thủ công**: tạo 2 câu tay, sửa/đảo thứ tự, Lưu & Xuất bản → kiểm tra SV làm được ngay.
   - Chuyển sang tab **Import từ file PDF / Excel / Word**: bấm **Dùng dữ liệu mẫu CSV (DSA)** → thấy 1 câu báo lỗi thiếu đáp án → chọn đáp án đúng trên preview → bấm **Gộp thêm vào Quiz hiện tại** → xác nhận 2 câu nhập tay cũ vẫn còn nguyên cùng các câu vừa import.
   - Thử upload file `.csv`, `.xlsx`, `.docx`, `.pdf` (có text) và thử file `.doc` để xác nhận thông báo hướng dẫn an toàn.
