# Đề xuất Hợp đồng API Đồ thị Chương trình & Học vụ (`FR09.1–FR10.3`, `FR11.1`, `UC-DT-01..03`)

> **Trạng thái hiện tại:** Các API dưới đây **chưa có trong bàn giao Backend hiện tại**. Frontend (`g4lms-FE`) đang định nghĩa interface `AcademicProgramRepository` (`// TODO(BE-CONTRACT)`) trong `src/features/academic/model.ts` và chạy qua `mockAcademicRepository` (`mockdata/academicService.ts`, lưu trữ cục bộ bằng `localStorage` key `g4lms.mock.academic.v2`) khi `VITE_USE_MOCK_API=true`.

---

## 1. Bảng Endpoint đề xuất

| Nhóm | Method | Path đề xuất | Vai trò | Mục đích |
|---|---|---|---|---|
| Danh mục ngành | `GET` | `/api/academic/majors` | `faculty`, `admin` | Lấy danh sách ngành (tự lọc theo `facultyScope` nếu là `faculty`) |
| Danh mục ngành | `POST` / `PATCH` | `/api/academic/majors` / `/api/academic/majors/{majorId}` | `faculty` | Tạo hoặc cập nhật ngành trong phạm vi Khoa (`FR09.2`) |
| Khung CTĐT | `GET` | `/api/academic/programs?majorId=&cohort=` | `faculty`, `admin` | Lọc khung chương trình theo Ngành & Khóa tuyển sinh (`FR09.1`) |
| Khung CTĐT | `POST` / `PATCH` | `/api/academic/programs` / `/api/academic/programs/{programId}` | `faculty` | Tạo hoặc sửa phiên bản CTĐT (chặn trùng `majorId + cohort + version`) |
| Tổ chức bộ môn | `PUT` | `/api/academic/programs/{programId}/departments/assign` | `faculty` | Gắn/chuyển học phần vào bộ môn trong đúng phiên bản CTĐT (`FR09.3`) |
| Cơ cấu điểm | `PUT` | `/api/academic/programs/{programId}/subjects/{subjectId}/grade-scheme` | `faculty` | Cập nhật tỷ trọng thành phần điểm, validate tổng `= 100%` (`FR11.1`) |
| Bản đồ chương trình | `GET` | `/api/academic/program-versions?programId=&status=` | `faculty`, `admin` | Danh sách phiên bản (Admin chỉ thấy `submitted`, `returned`, `published`) |
| Bản đồ chương trình | `POST` | `/api/academic/programs/{programId}/drafts` | `faculty` | Tạo bản nháp mới kế thừa từ bản `published` gần nhất |
| Bản đồ chương trình | `PUT` | `/api/academic/program-versions/{versionId}/relations` | `faculty` | Lưu quan hệ `TQ`/`HT`/`SH`/`KN` và `prerequisiteRules` (`AND`/`OR`) kèm `expectedRevision` |
| Chuyển duyệt | `POST` | `/api/academic/program-versions/{versionId}/submit` | `faculty` | Kiểm tra DAG (`TQ`, `HT`) & chuyển trạng thái sang `submitted`, sinh `fingerprint` (`UC-DT-02`) |
| So sánh khác biệt | `GET` | `/api/academic/program-versions/{versionId}/diff` | `admin` | Trả về diff (`added`, `changed`, `removed`) so với bản `published` gần nhất (`UC-DT-03`) |
| Trả lại | `POST` | `/api/academic/program-versions/{versionId}/return` | `admin` | Chuyển trạng thái về `returned` kèm `feedback` bắt buộc |
| Phát hành | `POST` | `/api/academic/program-versions/{versionId}/publish` | `admin` | Khóa bất biến bản `published`, yêu cầu khớp `expectedRevision` và `fingerprint` |
| Phân quyền Khoa | `PATCH` | `/api/admin/users/{userId}` | `admin` | Bổ sung `role: "faculty"` (hoặc enum BE chốt) và `facultyScope` |

---

## 2. Quy ước Schema JSON (Tầng 1 Ontology)

### 2.1. Quan hệ liên môn (`Relation`) & Quy tắc `AND` / `OR` (`ConditionGroup`)

- `prerequisite` -> **`TQ`** (Tiên quyết: bắt buộc học và đạt ở học kỳ trước)
- `prior` -> **`HT`** (Học trước: bắt buộc học xong ở học kỳ trước)
- `corequisite` -> **`SH`** (Song hành: học cùng kỳ hoặc đã thỏa `HT`)
- `supporting` -> **`KN`** (Khuyến nghị: chỉ cảnh báo, không chặn đăng ký)

```json
{
  "revision": "CS26-r2",
  "status": "submitted",
  "fingerprint": "fp-CS26-r2-6e-2r",
  "submittedBy": "TS. Nguyễn Văn Khoa",
  "submittedAt": "16/12/2026 09:30",
  "relations": [
    { "id": "tq-2003-3135", "from": "algorithms", "to": "co3135", "kind": "prerequisite" },
    { "id": "tq-1027-3135", "from": "co1027", "to": "co3135", "kind": "prerequisite" }
  ],
  "prerequisiteRules": {
    "co3135": {
      "operator": "AND",
      "conditions": [
        { "subjectId": "algorithms", "kind": "prerequisite" },
        { "subjectId": "co1027", "kind": "prerequisite" }
      ]
    }
  }
}
```

### 2.2. Mã lỗi nghiệp vụ & Optimistic Concurrency Control (OCC)

| HTTP Status | Mã lỗi (`code`) | Chi tiết (`details`) | Mô tả |
|---|---|---|---|
| `409` | `STALE_REVISION` / `FINGERPRINT_MISMATCH` | `{ expectedRevision, currentRevision, currentFingerprint }` | Phiên bản đã thay đổi hoặc đã bị thao tác trước khi Admin phát hành |
| `422` | `PROGRAM_CYCLE_DETECTED` | `{ cyclePath: string[], cycleEdgeIds: string[] }` | Chu trình trên các cạnh thứ tự bắt buộc (`TQ`, `HT`) |
| `422` | `DUPLICATE_PROGRAM_VERSION` | `{ majorId, cohort, version }` | Trùng mã phiên bản trong cùng ngành & khóa tuyển sinh |
| `422` | `INVALID_GRADE_SCHEME` | `{ sum: number }` | Tổng tỷ trọng thành phần điểm khác `100` hoặc có giá trị `<= 0` |
| `403` | `FACULTY_SCOPE_FORBIDDEN` | `{ requiredScope, userScope }` | Cán bộ Khoa thao tác ngoài đơn vị được giao |

---

## 3. Các điểm cần Backend xác nhận thêm

1. **Tên enum vai trò Cán bộ Khoa:** Hiện FE dùng `'faculty'` tập trung tại `ROLES.FACULTY` (`src/features/auth/roleRoutes.ts`). Cần BE xác nhận giữ `'faculty'` hay đổi sang `'faculty_officer'`, và schema trường `facultyScope` trên `/api/admin/users` & `/api/me`.
2. **Schema tuần trống / ôn tập / kiểm tra trên `learning-path`:** Hiện `GET /api/student/courses/{courseId}/learning-path` trả mảng `steps`. Nếu BE bổ sung tuần không có bài mới (tuần ôn tập / thi giữa kỳ / trống), cần chốt enum `weekType` hoặc mảng `calendarWeeks[]` để FE hiển thị đồng bộ.
3. **Cảnh báo xung đột tiên quyết giữa các tuần ở Giảng viên:** Hiện FE hiển thị cảnh báo nếu BE trả trong `assessment` / `warnings` ở D3. Cần chốt cấu trúc trường chuẩn khi `source.week > target.week` cho cạnh `PREREQUISITE`.
4. **Endpoint Master Graph (`FR09.1–FR10.3`, `FR11.1`, `UC-DT-01..03`):** Xác nhận lộ trình triển khai các endpoint mục 1 trên nhánh `feat/semester-graph-authoring` hoặc nhánh kế tiếp.
5. **Trường định danh chương gốc trên đồ thị Sinh viên (`GET /api/courses/{courseId}/knowledge-graph`):** Xác nhận thuộc tính ổn định (ví dụ `properties.chapterId` hoặc `properties.chapterCode`) trên node `Concept` để nhóm và lọc chính xác theo `Chương` trong Bản đồ quan hệ ngay cả khi `chapter_id` thay đổi qua các kỳ.

---

## 4. Mở rộng cho Danh mục động, Wizard K1–K4, Live Linking & Liên thông liên vai trò

> **Trạng thái hiện tại:** Các thao tác dưới đây đang chạy qua `mockAcademicRepository` (`g4lms.mock.academic.v3` trong `localStorage`) để liên thông **Admin ↔ Cán bộ Khoa ↔ Giảng viên ↔ Sinh viên** trên cùng một nguồn dữ liệu.

| Nhóm | Method | Path đề xuất | Vai trò | Mục đích |
|---|---|---|---|---|
| Danh mục Khoa | `GET` / `POST` / `PATCH` | `/api/academic/faculties` | `admin` | Tạo/sửa danh mục Khoa làm phạm vi phân quyền |
| Course Catalog động | `GET` / `POST` / `PATCH` | `/api/academic/courses` | `faculty`, `admin` | CRUD học phần gốc (`courseCode`, `credits`, `courseType`, `knowledgeBlock`, `assignedTeacherIds`, `archived`) |
| Import / Export Catalog | `POST` / `GET` | `/api/academic/courses/import`, `/export` | `faculty` | Nhập/xuất CSV/JSON học phần, gắn trực tiếp vào khung CTĐT |
| Nhân bản CTĐT | `POST` | `/api/academic/programs/{programId}/clone` | `faculty` | Nhân bản khung CTĐT sang khóa/phiên bản mới (copy môn, bộ môn, cạnh, `AND`/`OR`) |
| Bộ môn & Học kỳ dự kiến | `POST` / `DELETE` / `PUT` | `/api/academic/programs/{programId}/departments` | `faculty` | Thêm/xóa bộ môn rỗng, gán `plannedSemesters[subjectId]` |
| K1 — Trích xuất PDF CTĐT | `POST` | `/api/academic/program-versions/{versionId}/syllabus-extract` | `faculty` | Trích xuất danh sách môn, tín chỉ, học kỳ, PLO kèm `sourcePage` (tùy chọn, không bắt buộc có PDF) |
| K2 — AI đề xuất quan hệ | `POST` | `/api/academic/program-versions/{versionId}/relation-proposals` | `faculty` | Sinh đề xuất `TQ`/`HT`/`SH`/`KN` từ PDF hoặc từ mô tả/LO/học kỳ hiện có; kiểm tra xung đột học kỳ |
| K3 — Cầu nối liên môn | `GET` / `POST` | `/api/academic/program-versions/{versionId}/bridges` | `faculty` | Đề xuất & duyệt/từ chối cầu nối `RELATED_TO` giữa các đồ thị môn Tầng 2 đã phát hành |
| Live Linking Tầng 2 | `Event` / `GET` | `/api/academic/courses/{courseId}/published-graph-meta` | `faculty`, `admin` | Tự động cập nhật `graphStatus`, `publishedCourseGraph` (`releaseNo`, `effectiveTermNo`, `conceptCount`, `loCount`), `needsBridgeReview` khi Giảng viên phát hành môn |
| Cơ cấu điểm `FR11.2` | `GET` | `/api/courses/{courseId}/grade-scheme` | `teacher` | Đọc thành phần điểm Khoa cấu hình (`FR11.1`) để Giảng viên gắn vào bài tập/kiểm tra |
| Workflow Inbox | `GET` / `PATCH` | `/api/academic/notifications` | `admin`, `faculty`, `teacher` | Thông báo liên vai trò (`submitted`, `returned`, `published`, môn có đồ thị mới) |
