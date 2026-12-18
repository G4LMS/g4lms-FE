# G4LMS Frontend

## Tài khoản kiểm thử (Mock Data / Development)

Các tài khoản sau dùng chung mật khẩu development **`G4LMS-dev-2026!`**:

| Vai trò | Email |
| --- | --- |
| Student | `student@g4lms.edu.vn` |
| Teacher | `teacher@g4lms.edu.vn` |
| Faculty (Khoa) | `faculty@g4lms.edu.vn` |
| Admin (Phòng Đào tạo) | `admin@g4lms.edu.vn` |

Các tài khoản chỉ hoạt động khi ứng dụng chạy ở mock/development mode (`VITE_USE_MOCK_API=true` trong development). Không dùng các tài khoản này cho production.

Giao diện LMS dùng đồ thị tri thức. Sinh viên học theo tuần và theo phiên bản áp dụng cho lớp. Giảng viên biên soạn đồ thị theo chương, duyệt nội dung và phát hành theo học kỳ. Khoa có workspace chương trình đào tạo và Phòng Đào tạo có màn hình xét duyệt Master Graph. Cả bốn vai trò dùng chung màn hình đăng nhập và route nghiệp vụ trong chế độ development và khi kết nối Core LMS.

## 1. Công nghệ và kiến trúc

React 18, TypeScript 5.6, Vite 5, React Router 6, D3.js và Lucide. Frontend gọi Core LMS để xác thực, đọc dữ liệu học vụ, ghi nhận kết quả và theo dõi tác vụ AI. Core LMS điều phối Graph Generator và phát hành phiên bản. Các màn hình production gọi Core LMS qua [client HTTP](src/api/client.ts). [Client Graph Generator cũ](src/api/graphGenerator.ts) là mã tham chiếu, không được import vào luồng biên soạn hiện hành.

| Thư mục | Trách nhiệm |
| --- | --- |
| [src/App.tsx](src/App.tsx), src/pages | Route, trang và tab nghiệp vụ |
| src/features/auth, layout, profile | Phiên, guard vai trò và học phần, header và tài khoản |
| src/features/graph, teacher, courses | Lộ trình, trực quan hóa đồ thị, D1–D4, mục lục lớp và đánh giá đầu vào |
| [src/features/academic](src/features/academic) | Workspace, biểu mẫu và viewer Master Graph cho Khoa và Phòng Đào tạo |
| src/api, src/types | HTTP, lỗi, DTO và hợp đồng TypeScript |
| [src/styles/global.css](src/styles/global.css) | Design token và kiểu dùng chung |
| mockdata | Dữ liệu và tệp demo, triển khai mock, fixture kiểm thử |
| tests | Các ca kiểm thử hồi quy dùng fixture từ mockdata/test-fixtures |

## 2. Cài đặt và cấu hình

Dùng Node.js từ 22.18 để chạy kiểm thử TypeScript bằng Node. Chạy các lệnh trong thư mục **g4lms-FE**.

~~~powershell
npm ci
Copy-Item .env.example .env.local
$env:VITE_USE_MOCK_API = 'false'
npm run dev
~~~

| Biến | Giá trị mẫu | Mục đích |
| --- | --- | --- |
| VITE_API_URL | /api | Tiền tố Core LMS. Production cần reverse proxy phù hợp hoặc URL Core LMS lúc build |
| VITE_BACKEND_URL | http://localhost:8000 | Đích proxy Vite khi chạy dev. Thay bằng địa chỉ môi trường được cấp |
| VITE_USE_MOCK_API | false | Đặt `true` để dùng mock API trong development. Đặt `false` để gọi Core LMS qua client hiện hành |

Kiểm tra GET /health và OpenAPI của Core LMS trước khi đăng nhập bằng tài khoản tích hợp được cấp. `npm run build` tạo bản production. `npm run preview` phục vụ bản build cục bộ với xác thực Core LMS. Mock API chỉ hoạt động trong development.

### Chạy demo khi Core LMS chưa sẵn sàng

~~~powershell
$env:VITE_USE_MOCK_API = 'true'
npm run dev -- --host 127.0.0.1 --port 5175
~~~

Mở [màn hình đăng nhập](http://127.0.0.1:5175/login), chọn vai trò tương ứng và dùng thông tin bên dưới. Mật khẩu development dùng chung là `G4LMS-dev-2026!`.

| Vai trò | Email development | Route sau đăng nhập |
| --- | --- | --- |
| Học viên | `student@g4lms.edu.vn` | /home |
| Giảng viên | `teacher@g4lms.edu.vn` | /home |
| Cán bộ Khoa | `faculty@g4lms.edu.vn` | /faculty |
| Quản trị | `admin@g4lms.edu.vn` | /admin. Chọn Master Graph từ menu |

Đặt `VITE_USE_MOCK_API=false` trong `.env.local` hoặc trong shell trước khi khởi động lại Vite để kết nối Core LMS. Phiên development được lưu dưới `g4lms.mock.user` và không có Bearer token. Client từ chối gửi mật khẩu kiểm thử đến máy chủ. Các form học vụ trong mock cập nhật dữ liệu cục bộ theo phạm vi vai trò. Bản nháp Faculty gửi có thể được Admin xét duyệt trong cùng trình duyệt và origin. Kho mock học vụ lưu dưới `g4lms.mock.academic.v1`. Hợp đồng Core LMS cho nghiệp vụ học vụ mới vẫn chờ bàn giao.

## 3. Vai trò và quyền

| Vai trò | Phạm vi trên FE | Ranh giới phải xác nhận ở Core LMS |
| --- | --- | --- |
| Student | Mở lớp trong danh sách đã ghi danh, đọc đồ thị và học theo trạng thái lộ trình. Canvas Student ở chế độ đọc | Kiểm tra ghi danh, phiên bản lớp và tiên quyết ở từng API tài nguyên |
| Teacher | Mở lớp trong danh sách được cấp, soạn bài, duyệt, ghép chương và phát hành đồ thị học phần | Kiểm tra phân công và quyền ghi theo course, node, revision và bản phát hành |
| Faculty | Định danh FE faculty, workspace ngành/chương trình, Master Graph, cơ cấu điểm và tài khoản với GET/PATCH /me/profile | Core LMS cần xác nhận giá trị role đăng nhập, định danh Khoa và quyền ngành/chương trình. Thay đổi cấu trúc học vụ chỉ được nối khi có hợp đồng |
| Admin | Tài khoản, vai trò được hỗ trợ, học phần, ghi danh, thông báo và hồ sơ cá nhân | Quyền theo phạm vi, quản trị lớp/học kỳ và hồ sơ hành chính. FR10.3/UC-DT-03 cho phép xem bản nháp theo revision, trả lại hoặc phát hành. Nội dung graph cấp chương trình do Khoa chỉnh |

[Guard](src/App.tsx) kiểm tra phiên, cờ đổi mật khẩu và role. [CourseAccess](src/features/auth/CourseAccess.tsx) chỉ mount trang con khi danh sách môn thành công và chứa ID URL. Khi danh sách lỗi, UI báo chưa xác minh và cho thử lại. Guard FE là lớp điều hướng. Core LMS vẫn chịu trách nhiệm quyền tài nguyên. Mã role faculty được gửi qua trường role của request đăng nhập hiện có và cần môi trường tích hợp xác nhận. Admin chưa được cấp vai trò Faculty qua UI hiện tại.

**Hai cấp đồ thị.** Master Graph cấp chương trình tổ chức ngành, phiên bản CTĐT, bộ môn và học phần. Đồ thị học phần trong D3/D4 chứa khái niệm và quan hệ của một môn, có thể đề xuất liên kết sang môn khác. Endpoint bridge của Teacher trong client cũ không phải hợp đồng duyệt Master Graph cấp chương trình của Faculty/Admin.

## 4. Danh sách trang và routing

| Vai trò | Đường dẫn | Trang hoặc chức năng |
| --- | --- | --- |
| Chung | /login, /change-password, /, /dashboard | Đăng nhập, đổi mật khẩu, chuyển tới trang chính theo role. Router hiển thị trang không tìm thấy cho URL không tồn tại |
| Student và Teacher | /home, /messages | Dashboard dùng chung và hộp thư. Hộp thư sử dụng GET/POST/PATCH dưới /conversations |
| Student | /courses, /grades, /profile/student, /preferences | Danh sách môn, điểm tổng, hồ sơ và sở thích lưu trên thiết bị |
| Student | /courses/:courseId | Chuyển tới /content sau khi xác minh môn |
| Student | /courses/:courseId/content, /grades, /graph, /learn/:nodeId | Nội dung lớp và đánh giá đầu vào, điểm theo lớp, lộ trình theo tuần/bản đồ, bài vi mô |
| Student | /courses/:courseId/assignments, /quizzes, /quizzes/:quizId, /announcements, /attendance | Bài tập, danh sách và lượt quiz, thông báo, điểm danh. Có liên kết từ Nội dung tới danh sách hoạt động |
| Teacher | /teacher/courses, /profile/teacher | Danh sách lớp được cấp, hồ sơ |
| Teacher | /teacher/courses/:courseId | Chuyển tới /content sau khi xác minh môn |
| Teacher | /teacher/courses/:courseId/content, /students, /grades, /nodes/:nodeId | Workspace concept và tài nguyên lớp, roster, điểm và deep link sửa concept. Canvas có thể đi tới /content?nodeId=… để dùng chung workspace |
| Teacher | /teacher/courses/:courseId/graph, /graph?view=authoring | Bản đồ và wizard D1–D4. Hiệu chỉnh đồ thị học phần theo trạng thái bản nháp |
| Teacher | /teacher/courses/:courseId/files, /adaptive, /assignments, /quizzes, /announcements, /attendance, /analytics | Tệp, cấu hình đầu vào, đánh giá, quản lý lớp và phân phối điểm. Có đường vào từ tab học phần |
| Faculty | /faculty, /faculty/profile, /faculty/majors, /faculty/programs, /faculty/programs/:programId | Workspace Khoa, tài khoản, ngành và phiên bản chương trình theo khóa |
| Faculty | /faculty/subjects, /faculty/subjects/:subjectId, /faculty/grade-schemes | Nhóm học phần theo bộ môn, chi tiết và đồ thị học phần đã phát hành, cơ cấu điểm |
| Faculty | /faculty/master-graph, /faculty/drafts, /faculty/master-graph/versions/:versionId | Master Graph, quan hệ, bản nháp, phiên bản và yêu cầu gửi duyệt |
| Admin | /admin, /admin?tab=courses, /admin?tab=announcements, /admin?tab=profile | Dashboard và các tab quản trị có địa chỉ trực tiếp |
| Admin | /admin/users, /admin/enrollments | Người dùng và ghi danh theo học phần hiện hành |
| Admin | /admin/master-graph, /admin/master-graph/drafts, /admin/master-graph/versions/:versionId | Bộ lọc, lịch sử, hàng đợi và viewer đúng revision ở chế độ chỉ đọc. Có biểu mẫu trả lại và xác nhận phát hành |
| Admin | /admin/permissions, /admin/student-records, /admin/terms, /admin/sections, /admin/section-enrollments | Vai trò và phạm vi, hồ sơ, kỳ, lớp và ghi danh theo lớp |

Các hậu tố trong cùng hàng dùng chung tiền tố /courses/:courseId hoặc /teacher/courses/:courseId. Dashboard.tsx là file cũ chưa mount vì Home đang làm điểm vào dashboard. MessagesPage đã được gắn vào router. HeatPanel, TeacherReviewQueue, NodeDetailPanel và MockVideoModal hiện không có nơi sử dụng trong UI chính. Hai đường vào trình sửa concept dùng chung một workspace. Nghiệm thu từng chức năng theo hành vi thực tế.

## 5. Functional Requirement và Use Case

Nguồn ưu tiên là Chương 2, Bảng 2.4 và Screen Flow Hình 4.8 của Report_DACN_025.pdf, kết hợp BAN_GIAO_FE_VA_REPORT_LO_TRINH.md cho tuần học, chương, bản phát hành và API mới. Tên mã trong tài liệu UI/UX cũ có chỗ lệch: đầu vào dùng UC-EV-01/02, biên soạn dùng UC-CC-01/02, phân tích lớp dùng UC-AN-02.

| FR / UC | Hiện thực và tình trạng |
| --- | --- |
| FR01, FR02.1–02.2 / UC-KG-01/02 | PARTIAL. D1 lịch đề cương, D2 bài/chương và xác nhận tuần, D3 quan hệ, duyệt đồ thị và ghép chương. Chờ kiểm việc thực thi AI, OCC và phát hành thật |
| FR03.1–03.2 / UC-CC-01/02 | PARTIAL. ConceptAuthoringWorkspace có form nội dung, nguồn, lịch sử, câu hỏi, đáp án và ngưỡng đạt. Chờ xác minh snapshot và bản phát hành thực |
| FR04.1–04.3 / UC-EV-01/02, UC-AN-01 | PARTIAL. Teacher đọc/lưu cấu hình đầu vào độc lập với adaptive. Student làm khảo sát/chẩn đoán khi bật. Khi tắt, sinh viên vào lộ trình cơ sở. Cần xác nhận hồ sơ và DTO chẩn đoán |
| FR05.1–05.4 / UC-AL-02/03 | PARTIAL. Học và thi theo phiên bản/lượt, UI hiện kết quả do server trả. Chờ hợp đồng hoàn tất nội dung S1, snapshot và thử nộp lặp |
| FR06, FR07.2 / UC-AL-04 | NOT REQUIRED ở GĐ1. Học bù thích ứng, lộ trình cá nhân và bản đồ cá nhân thuộc GĐ2 |
| FR07.1, FR07.3 / UC-AL-01 | PARTIAL. FE dùng thứ tự steps, trạng thái, tuần và hạn từ BE. Bản đồ nhóm theo chương. Chờ lịch lớp có tuần trống, ôn tập và kiểm tra |
| FR08, FR10.1 liên môn / UC-KG-03/04 | PARTIAL. D4 gửi kỳ hiệu lực, revision, Master version và khóa idempotency. D3 có panel cạnh liên môn, chu trình, đổi đề cương, tách/gộp/bỏ chương. Chờ payload triển khai và dữ liệu thử |
| FR09.1–09.3, FR10.1–10.2 / UC-DT-01/02 | PARTIAL. Danh mục, D3, quan hệ và bản nháp thao tác được với fixture theo Khoa. Chờ hợp đồng Core LMS |
| FR10.3 / UC-DT-03 | PARTIAL. Admin có viewer chỉ đọc đúng revision và mô phỏng trả lại/phát hành theo trạng thái bản nháp |
| FR11.1 | PARTIAL. Form cơ cấu điểm Faculty kiểm tra tên và tổng tỷ trọng 100% rồi cập nhật kho mock. Teacher hiển thị tổng kết từ gradebook |
| FR11.2 | PARTIAL. Có công bố quiz/bài tập. Chờ liên kết hoạt động với cơ cấu điểm thật |
| FR12.1–12.4 / UC-UM-01..03 | PARTIAL. Có phiên, đổi mật khẩu, tài khoản, học phần và ghi danh. Các form mới về phạm vi, hồ sơ, kỳ và lớp thao tác được với fixture. Chờ hợp đồng đọc/ghi Core LMS |
| UC-AN-01/02 | PARTIAL. Có tiến độ, roster và phân phối tổng kết từ gradebook. Thiếu khái niệm khó theo lớp, thời lượng và kiểm chứng quyền tài nguyên |

Chứng chỉ, kế hoạch hằng ngày, dashboard/báo cáo riêng cấp Khoa, xuất dữ liệu và audit log toàn hệ thống chưa có yêu cầu chi tiết được chốt trong tài liệu đối chiếu. Truy vết nguồn và bản phát hành vẫn thuộc NFR08. GraphRAG không thuộc phạm vi này.

## 6. API Contract và tình trạng tích hợp

Tiền tố mặc định **/api**. [src/api/client.ts](src/api/client.ts) là danh mục đầy đủ các URL và method client đang gọi. Kiểu trong [src/types/index.ts](src/types/index.ts) và [src/types/semesterAuthoring.ts](src/types/semesterAuthoring.ts) mô tả dữ liệu FE sử dụng, cần đối chiếu với OpenAPI của môi trường trước nghiệm thu. Request dùng Bearer và cookie refresh, xử lý 401 trước khi chuyển về login. POST/PUT/PATCH thông thường gửi JSON, upload gửi FormData trường file, 204 không có body. OCC dùng expectedRevision và khi publish thêm expectedMasterVersion. Tác vụ AI/phát hành thích hợp dùng Idempotency-Key.

| Nhóm | Hợp đồng client và ràng buộc |
| --- | --- |
| Auth và hồ sơ | POST /auth/login nhận identity, password, role. Các thao tác còn lại dùng POST /auth/refresh, /auth/logout, /auth/change-password. GET/PATCH /me/profile đọc/lưu hồ sơ cá nhân. Giá trị role ngoài các vai trò có đích về login |
| Home và thông báo | GET /dashboard, /home/slides, /home/login-stats, /home/announcements. GET /notifications và POST /notifications/read-all cho App Shell LMS |
| Hộp thư | GET/POST /conversations. Tạo cuộc trò chuyện gửi recipientId, message. GET /conversations/contacts. GET/POST /conversations/:id/messages. Gửi tin nhắn với trường body. PATCH /conversations/:id/read |
| Học phần và phạm vi | GET /student/courses, GET/POST /teacher/courses, PATCH/DELETE /teacher/courses/:id. GET /courses/:id/sections đã có trong client nhưng chưa chứng minh định danh ghi danh mới. Guard đối chiếu ID từ danh sách theo role |
| Student | GET /student/grades, /student/courses/:id/grades, /learning-path, /attendance, /assignments, /announcements và /quizzes theo lớp. POST bài tập tới /student/courses/:id/assignments/:assignmentId/submissions. Client learning-profile và recommendations chưa nối thành màn hình cá nhân hóa |
| Bài học và quiz | GET /courses/:id/knowledge-graph, GET /student/nodes/:nodeId. POST /student/courses/:id/quizzes/:quizId/attempts tạo lượt. POST /attempts/:attemptId/submit bên dưới quiz gửi answers và nodeId khi có. Snapshot, hết hạn, điểm và passed do server trả. Không suy điểm từ confidence |
| Đánh giá đầu vào | GET /courses/:id/onboarding-config, PUT /teacher/courses/:id/onboarding-config, GET/POST /student/courses/:id/onboarding. Adaptive dùng endpoint riêng /teacher/courses/:id/adaptive-settings |
| Công cụ lớp Teacher | Dưới /teacher/courses/:id có students, gradebook, topics, documents, assignments, announcements, quizzes và attendance. PATCH gradebook/:studentId chỉnh điểm thành phần. GET /courses/:id/documents/:fileId/download tải tệp. Client dùng API quiz và bài tập để công bố và chấm bài |
| Admin | GET /admin/stats. GET/POST /admin/users, PATCH/DELETE /admin/users/:id và POST reset-password. GET/POST/PATCH/DELETE nhóm /admin/courses, /admin/announcements. /admin/enrollments GET trả students, courses, enrollments. POST gửi studentId và courseId. DELETE theo enrollmentId |
| D1 | POST /courses/:id/syllabus, POST /outline-jobs với syllabusId, GET/PUT /outline/draft và POST /outline/approval dưới môn. outline.sessions dùng label, title, topics theo ID chương |
| D2 | Nhóm /courses/:id/chapters/:chapterId gồm documents, reopen, lesson-jobs, lessons, batch-review, lesson-approval và source-readiness. Dùng defaultWeek, weekStatus, candidateWeeks và canonicalId. Sửa lịch bản nháp gửi changes.week. PUT /master-lesson-weeks gửi expectedRevision và weeks theo canonicalId |
| D3 | POST /courses/:id/chapters/:chapterId/relation-jobs với contextWeekIds, compareChapterIds, baseSnapshotId và useExplicitContext nếu có. Review relations đang dùng route weeks trong client. POST /chapters/:chapterId/publish với expectedRevision, reviewNote và acknowledgedRemovedEdgeIds |
| D4 và job | POST /courses/:id/publish với kỳ hiệu lực effectiveTermNo, revision, Master version, draftId. GET /publications/:publicationId và POST /publish/recover dưới môn. GET /jobs/:jobId, POST cancel/resume và danh sách job đang hoạt động |
| Mở rộng biên soạn | /cross-course-comparisons và /review, /publications/:publicationId/cross-course-links, /chapters/:chapterId/merge-cycle và generate/approval, /syllabus-revision và generate/approval, /source-documents/:docId cho PDF. Đề cương gửi sourceSha256, loMapping, outline, chapterChanges. Cần xác minh schema phản hồi thực tế trước nghiệm thu |
| Faculty và Master Graph chương trình | Dashboard gọi GET /me/profile khi đã xác thực. Các kiểu trong [model học vụ](src/features/academic/model.ts) phục vụ giao diện. Chờ endpoint và payload phạm vi Khoa, ngành, CTĐT, bộ môn, học phần, cơ cấu điểm, revision, quyền xét duyệt và phát hành |
| Teacher UC-AN-02 | GET /teacher/courses/:id/gradebook cấp giá trị tổng kết cho phân phối điểm. Chờ hợp đồng heatmap theo lớp và liên kết hoạt động với cơ cấu điểm chính thức |

Lỗi cần đối chiếu payload gồm invalid_lesson_week, lesson_week_confirmation_required, RELEASE_TERM_MUST_ADVANCE, PUBLISH_VALIDATION_FAILED, chapter_requires_review, chapter_disposition_required, chapter_source_disposition_incomplete, lỗi cạnh bị mất, chu trình và OCC. Khi chưa có đủ trạng thái ở client, hiển thị lỗi và giữ dữ liệu hiện tại.

## 7. Design System và UI/UX

Token chính nằm trong CSS. --primary/#047ea6, --primary-dark/#046283 và --primary-soft/#e3f3f9 dùng cho hành động và nhấn trạng thái. --ink, --text, --muted, --line, --bg quản lý chữ/viền/nền. Thành công, lỗi và cảnh báo dùng chữ, biểu tượng và token màu. Tái sử dụng AppHeader, menu tài khoản, btn-primary, btn-outline, dashboard-section, admin-card, field, pill-badge và useAsync. Khoa dùng AppHeader chung, sidebar co thành thanh điều hướng khi màn hình hẹp.

Canvas dùng D3 force simulation, pan/zoom, tìm kiếm và mở rộng tổ tiên, phân trang 12 nút con, nút ảo More và trạng thái xem/sửa theo ngữ cảnh. Màu, bán kính và loại cạnh lấy từ [graphHierarchy.ts](src/features/graph/graphHierarchy.ts). Cạnh mềm có nét đứt. Tách trạng thái hoàn thành, mức thông thạo và tuần dự kiến. D1 xác nhận lịch, D2 xác nhận tuần độc lập với duyệt bài/cạnh, D3 ghép chương và D4 phát hành. Job có trạng thái, dừng hoặc tiếp tục khi Core LMS cho phép. Dùng loading, empty, error, validation và retry theo trạng thái thật, không dùng 0 thay cho thống kê chưa tải.

## 8. Audit Mock Data (2026-12-18)

Audit đối chiếu `mockdata/`, route trong `src/App.tsx`, Login/Auth, `src/api/client.ts`, DTO/TypeScript types, các page hiện hành, Functional Requirement/Use Case, API Contract và README. Không sửa nghiệp vụ, page, UI hay test trong đợt audit này.

**Cách tính:** 60 nhóm chức năng theo bảng dưới (Student 15, Teacher 19, Faculty 12, Admin 14). `COMPLETE` chỉ khi fixture/liên kết và thao tác chính của nhóm đã được kiểm chứng trong mock browser. `PARTIAL` là có dữ liệu hoặc UI nhưng còn thiếu trường, thao tác, liên kết hoặc kiểm thử; `INCONSISTENT` là có mâu thuẫn đã tái hiện/đối chiếu giữa vai trò; `UNVERIFIED` chưa chạy được thao tác cần thiết. `MISSING` tính theo toàn bộ nhóm chức năng, không theo tiểu-thao tác; không có nhóm nào bị xếp `MISSING`, nhưng thiếu sót thao tác bên trong nhóm được nêu riêng dưới đây. `NOT REQUIRED` không tính vào mẫu số nếu ngoài FR/UC. Tỷ lệ hoàn thiện = `COMPLETE / tổng nhóm`, không tính `PARTIAL` là hoàn thành.

| Vai trò | Tổng chức năng | Mock đầy đủ | Mock một phần | Còn thiếu | Không nhất quán | Chưa xác minh | Tỷ lệ hoàn thiện |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Student | 15 | 0 | 10 | 0 | 3 | 2 | 0% |
| Teacher | 19 | 0 | 16 | 0 | 1 | 2 | 0% |
| Faculty | 12 | 1 | 9 | 0 | 1 | 1 | 8,3% |
| Admin | 14 | 2 | 10 | 0 | 1 | 1 | 14,3% |
| **Tổng** | **60** | **3** | **45** | **0** | **6** | **6** | **5%** |

### Kiểm kê chức năng theo vai trò

| Vai trò | Nhóm chức năng và phân loại |
| --- | --- |
| Student | **INCONSISTENT:** hồ sơ/ngành/khóa/chương trình; học phần/lớp ghi danh; tiến độ/bảng điểm. **PARTIAL:** dashboard/lịch/hoạt động; chi tiết học phần/đồ thị; lộ trình tuần/bản đồ chương; trạng thái bài học/tiên quyết/khóa; micro-content; đánh giá đầu vào; bài tập/nộp bài; quiz/câu hỏi/lượt làm/kết quả; điểm danh; thông báo. **UNVERIFIED:** gửi/đọc tin nhắn; cập nhật hồ sơ/cài đặt. |
| Teacher | **INCONSISTENT:** gradebook/kết quả điểm so với Student. **PARTIAL:** hồ sơ; học phần/lớp phân công; dashboard; roster; đề cương/học liệu; D1 khung chương/lịch; D2 bài học/concept/tuần; D3 quan hệ; D4 ghép/duyệt/phát hành graph; trạng thái job AI; draft/phiên bản; micro-content; ngân hàng câu hỏi/đánh giá đầu vào; bài tập/quiz/kết quả; điểm danh; thống kê lớp. **UNVERIFIED:** thông báo; nhắn tin/cài đặt hồ sơ. |
| Faculty | **INCONSISTENT:** cơ cấu điểm thiết lập ở Faculty không được Teacher gradebook sử dụng. **COMPLETE:** luồng tạo/gửi bản nháp → Admin nhận/trả phản hồi/phát hành đã chạy trong cùng origin mock. **PARTIAL:** hồ sơ/phạm vi Khoa; dashboard; danh mục Khoa/ngành/CTĐT/khóa; phiên bản chương trình; bộ môn/học phần; graph học phần phát hành; Master Graph/quan hệ/bản nháp; kiểm tra chu trình/tỷ trọng; trạng thái phiên bản phát hành. **UNVERIFIED:** thông báo/tin nhắn/cài đặt. |
| Admin | **INCONSISTENT:** ghi danh lớp không cập nhật danh sách khóa học Student. **COMPLETE:** hàng đợi nhận bản nháp; thao tác trả yêu cầu/phát hành và trạng thái trả về Faculty đã kiểm thử. **PARTIAL:** hồ sơ; dashboard; tài khoản/vai trò/phạm vi/trạng thái; hồ sơ hành chính Student; danh mục Khoa/ngành/CTĐT; học phần; học kỳ; lớp học phần; phân công giảng viên; Master Graph chỉ đọc. **UNVERIFIED:** thông báo quản trị. |

### Tài khoản, route và dữ liệu dùng chung

- Bốn tài khoản development trong `mockdata/accounts.ts` đăng nhập từ LoginPage chính thức: `student@g4lms.edu.vn`, `teacher@g4lms.edu.vn`, `faculty@g4lms.edu.vn`, `admin@g4lms.edu.vn`. Kiểm tra role/profile, điều hướng workspace, tải lại trang, đăng xuất/đăng nhập, sai mật khẩu, sai role và route ngoài phạm vi. Không có route Preview; `/preview/admin` không được dùng để thay thế đăng nhập.
- Guard chặn truy cập khác role/phạm vi trong development. Mock session dùng storage riêng; đăng nhập development không cấp Bearer token. Trong production, mock authentication bị tắt và mật khẩu demo bị từ chối trước request login; tuy nhiên email/mật khẩu development vẫn có mặt trong bundle production. **Không coi việc tắt runtime mock là đã loại fixture/credential khỏi artifact.**
- `src/api/client.ts` chuyển sang mock service theo cờ development; mock là thay nguồn dữ liệu, không tạo route hay UI riêng. Faculty/Admin dùng chung kho `g4lms.mock.academic.v1` nên luồng gửi/trả/phát hành hiển thị qua hai vai trò trong cùng browser/origin. Đây là local fixture workflow, không phải xác nhận Backend.

### Danh sách file trong `mockdata/`

| Nhóm | File |
| --- | --- |
| Auth, API/service, fixture | `accounts.ts`, `service.ts`, `academicFixtures.ts`, `academicService.ts`, `fixtures.ts`, `portalFixtures.ts`, `quizFixtures.ts`, `conceptDetails.ts`, `prototypeGraph.json`, `viteFixturePlugin.ts`, `MockVideoModal.tsx` |
| Browser runner | `browser-smoke.cjs` |
| Dữ liệu Master Graph | `G4LMS_DSA_MMT_Master_Graphs/DSA_CO2003_Master_v12_Gemini_3.1_Flash_Lite_Flash_Preview.json`, `G4LMS_DSA_MMT_Master_Graphs/DSA_CO2003_Master_v13_GPT_Luna_6_DeepSeek_V4_Flash.json`, `G4LMS_DSA_MMT_Master_Graphs/MMT_CO3093_Master_v8_Gemini_3.1_Flash_Lite_Flash_Preview.json` |
| Test fixtures (không phải test runner) | `test-fixtures/chapterDisposition.mjs`, `test-fixtures/studentLearningPath.mjs` |
| Học liệu PDF | `public/materials/CO2003_Ch1_Slides.pdf`, `CO2003_Ch2_Slides.pdf`, `CO2003_Ch3_Slides.pdf`, `CO2003_Ch4_Slides.pdf`, `CO2003_Ch5_Slides.pdf`, `CO2003_Syllabus.pdf`; `CO3093_Ch1_Slides.pdf`, `CO3093_Ch2_Slides.pdf`, `CO3093_Ch3_Slides.pdf`, `CO3093_Ch4_Slides.pdf`, `CO3093_Ch5_Slides.pdf`, `CO3093_Ch6_Slides.pdf`, `CO3093_Ch8_Slides.pdf`, `CO3093_Roadmap.pdf`, `CO3093_Syllabus.pdf` |
| Ảnh bằng chứng có sẵn | `browser-evidence/01-student-home.png`, `02-teacher-authoring.png`, `03-faculty-login.png`, `04-faculty-dashboard.png`, `05-faculty-master-graph.png`, `06-admin-master-graph.png` |

### Page, API client và fixture

`src/App.tsx` giữ route và guard nghiệp vụ; `src/api/client.ts` là điểm gọi chung và chuyển các nhóm request sang `mockApi` trong `service.ts` khi mock development bật.

| Page/route đang dùng | API mock và fixture liên quan |
| --- | --- |
| LoginPage `/login`, đổi mật khẩu `/change-password` | Auth service, `accounts.ts`; hồ sơ development và role |
| Student `/home`, `/courses`, `/courses/:courseId/*`, `/grades`, `/profile/student`, `/preferences`, `/messages` | Dashboard/course/graph/quiz/assignment/attendance/grade/message methods trong `service.ts`; `fixtures.ts`, `portalFixtures.ts`, `quizFixtures.ts`, `conceptDetails.ts`, `prototypeGraph.json`, `public/materials/*` |
| Teacher `/teacher/courses/*`, `/profile/teacher`, `/messages` | Course/roster/gradebook/authoring/job/quiz/assignment/attendance/file/message methods trong `service.ts`; `fixtures.ts`, `portalFixtures.ts`, `quizFixtures.ts`, PDF materials |
| Faculty `/faculty/*` (overview, majors, programs, subjects, grade schemes, Master Graph, drafts, versions, profile) | `academicService.ts` + `academicFixtures.ts`; shared `g4lms.mock.academic.v1`; profile/auth qua `service.ts` |
| Admin `/admin/*` (dashboard, users, enrollments, Master Graph/drafts/versions, permissions, student records, terms, sections) | Admin/LMS methods trong `service.ts`, `academicService.ts` + `academicFixtures.ts`; shared `g4lms.mock.academic.v1` cho nghiệp vụ học vụ |

`accounts.ts` được dùng bởi LoginPage qua auth client; `viteFixturePlugin.ts` phục vụ fixture file trong development; graph JSON, PDFs và test-fixtures là tài sản/fixture được service hoặc runner tham chiếu, không phải toàn bộ đều được mọi route sử dụng. Đây là ánh xạ cấp route/service, không xác nhận mọi fixture có foreign key hoặc đã được từng page đọc/ghi.

Một số dữ liệu mẫu vẫn đặt trực tiếp trong component: lựa chọn Khoa mặc định ở `src/pages/AdminDashboardPage.tsx` và `src/pages/TeacherCoursesPage.tsx`, cùng placeholder tên ở Admin form. Những giá trị này là UI defaults/placeholders, không phải bản ghi dùng chung trong mock store.

### Liên kết liên vai trò và thao tác

| Ca kiểm thử/đối chiếu | Kết quả |
| --- | --- |
| Faculty gửi bản nháp → Admin nhận → trả kèm phản hồi → Faculty thấy phản hồi → Admin phát hành → Faculty thấy trạng thái | **PASS · mock development, cùng browser/origin.** Không chứng minh đồng bộ Backend hoặc nhiều thiết bị |
| Admin tạo lớp/ghi danh → Student mở danh sách học phần | **INCONSISTENT.** Ghi danh ở AcademicCatalog không cập nhật `studentCoursesStore`; lớp mới không xuất hiện trong Student |
| Teacher sửa điểm student `2252001` từ 7.2 lên 9.9 → Student xem điểm | **INCONSISTENT.** Student vẫn hiển thị điểm giữa kỳ 8.4; Teacher gradebook và Student grades dùng kho fixture tách biệt |
| Student identity với chương trình và lớp | **INCONSISTENT.** Academic fixture dùng `usr-student-demo`, roster/gradebook dùng `2252001`; hồ sơ CS/cohort 2022 không khớp chương trình CS/cohort 2025; danh sách học phần có MT2013 nhưng danh mục chương trình tương ứng thiếu; kiểm tra ghi danh không ràng buộc ngành/chương trình |
| Faculty scoring scheme → Teacher gradebook | **INCONSISTENT.** Hai kho/cấu hình chưa nối; Teacher không nhận trọng số do Faculty đặt |
| Course graph phát hành → lớp ghi danh/Student | **PARTIAL.** Có graph tĩnh và graph authoring; chưa chứng minh Student luôn nhận đúng graph revision đã phát hành cho lớp/học kỳ |
| Student mở node hợp lệ và node bị khóa; nộp quiz | **PASS một phần.** Nội dung hợp lệ/tiên quyết khóa hiển thị; quiz fixture submit được và hiển thị điểm 3,333/10, trạng thái chưa đạt |
| Chặn tạo chu trình; tỷ trọng 20/60 và 40/60 | **PASS trong form mock đã thử.** Chu trình và tổng không bằng 100% bị từ chối; 40/60 được lưu. Không chứng minh toàn bộ validator hoặc hợp đồng Backend |
| Nộp bài tập Student | **PARTIAL/UNVERIFIED.** Các bài hiện có đã quá hạn hoặc đã chấm; UI khóa bài quá hạn nên không có bài mở để kiểm chứng nộp mới |
| Teacher cập nhật nội dung → Student thấy bản đã công bố | **UNVERIFIED.** Chưa chạy trọn luồng publish/version từ Teacher đến Student |
| Tin nhắn, attendance mutation, notification read, CRUD/xóa và phân trang | **UNVERIFIED theo từng thao tác.** Có fixture/UI một phần; không coi việc vào được route là bằng chứng mutation |

**Thao tác còn thiếu/giới hạn đã xác định:** Không tìm thấy thao tác/API mock Student đánh dấu hoàn tất lesson và lưu tiến độ S1; bài assignment khả dụng để nộp không có trong fixture theo ngày hiện tại. Một số kho (ví dụ quiz attempts/attempt map, portal records và nhiều danh sách tĩnh) chỉ sống trong memory; các kho được lưu `localStorage` chỉ dùng chung trong cùng browser/origin. `saveStorage` trong service bắt lỗi storage và bỏ qua, vì vậy mutation có thể trả kết quả thành công nhưng không bền sau reload khi storage lỗi. Không có cơ chế tổng quát để tiêm trạng thái loading/API error/empty; các fixture job AI chỉ mô phỏng trạng thái UI, không chứng minh AI thật đã chạy. Mock mutations không phải dữ liệu Backend và không nên được dùng để kết luận Backend đã hỗ trợ endpoint.

### Kết quả kiểm thử thực tế

| Kiểm thử | Kết quả |
| --- | --- |
| Browser: login chính thức cho bốn role, profile/role/workspace, reload, logout, sai role và sai phạm vi | **PASS · mock development** cho các ca đã chạy; không phải kiểm thử toàn bộ thao tác của mọi page |
| Browser: Faculty ↔ Admin draft, feedback, publish | **PASS · mock development**, cùng origin |
| Browser: Student quiz, node hợp lệ/khóa; validation chu trình/tỷ trọng | **PASS · mock development** theo ca đã nêu |
| Browser: Admin enrollment → Student; Teacher grade update → Student | **FAIL/INCONSISTENT** theo kết quả trên |
| Production build browser: mock session không mở route bảo vệ; demo password không được gửi; mật khẩu khác đi qua HTTP client | **PASS cho runtime auth gate**; **FAIL về loại bỏ fixture credential khỏi bundle** |
| `npm run typecheck` | **PASS** |
| `npm run build` | **PASS**; Vite cảnh báo bundle JavaScript chính khoảng 1.029 kB |
| `npm test` | **0 tests discovered**; lệnh thoát mã 0 không phải PASS test. `tests/academic-model.test.mjs` không có trong checkout hiện tại; không tạo/xóa test trong audit |
| ESLint | **UNAVAILABLE**; `package.json` không có lint script và repo không có config/dependency ESLint |
| Core LMS thật (`http://localhost:8000/health`) | **UNVERIFIED/BLOCKED**; endpoint không truy cập được. Không nghiệm thu mutation, auth, quyền, AI hay release trên Backend |
| `/preview/admin` | **PASS · không có route Preview**; trả trang không tìm thấy |

### Phân biệt mock và Backend; ưu tiên xử lý

Mock coverage nêu trên **không phải tỷ lệ tích hợp Backend**. Các route mock chạy local; API contract Faculty/Master Graph cấp chương trình còn chờ xác nhận và `src/features/academic/model.ts` là local view model. Endpoint có trong API client/OpenAPI không đồng nghĩa đã nghiệm thu với Backend. Trong audit này: **0/60 nhóm được xác minh end-to-end trên Core LMS thật**.

| Ưu tiên | Thiếu sót/đề xuất |
| --- | --- |
| P0 | Hợp nhất nguồn dữ liệu/ID cho Student, enrollment, section, roster, gradebook; dùng chung program/cohort/term và ràng buộc ngành/phạm vi để sửa các mâu thuẫn đã tái hiện |
| P0 | Nối Faculty scoring scheme với Teacher gradebook; ràng buộc course graph phát hành với đúng program version, lớp và kỳ; giữ luồng draft/return/publish đã chạy trong mock |
| P1 | Bổ sung thao tác Student hoàn tất lesson và lưu tiến độ; thêm assignment có hạn nộp còn hiệu lực bằng clock/fixture xác định |
| P1 | Làm rõ lưu trữ: persist các mutation cần kiểm thử qua reload; không nuốt lỗi storage hoặc trả success khi dữ liệu không lưu; mô tả rõ dữ liệu chỉ memory/localStorage |
| P1 | Loại tài khoản/mật khẩu development khỏi bundle production, không chỉ chặn runtime mock auth |
| P1 | Bổ sung test tự động thực sự cho auth/route guard, liên kết dữ liệu bốn role, mutation/rollback và production fixture exclusion; hiện `npm test` không phát hiện test |
| P2 | Bổ sung fixture có kiểm soát cho empty/loading/API error/forbidden/not-found/duplicate/invalid form, graph/job versions và gửi tin nhắn; kiểm thử các thao tác CRUD chỉ khi page nghiệp vụ hiện có hỗ trợ |
| P2 | Xác nhận API Contract, tài khoản role/scope và môi trường Core LMS trước khi báo cáo bất kỳ tích hợp Backend nào; không tuyên bố job AI mock là AI thật |

## 9. Phụ thuộc Backend và thứ tự tiếp tục

| Mức | Còn thiếu, ảnh hưởng và việc cần xác nhận |
| --- | --- |
| P0 | Core LMS tại môi trường cấu hình chưa phản hồi HTTP. Cần địa chỉ tích hợp, OpenAPI và tài khoản bốn vai trò với các cặp cùng/ngoài phạm vi |
| P0 | Faculty cần mã role server chấp nhận, đơn vị và quyền. Cần hợp đồng ngành → CTĐT → bộ môn → học phần, cơ cấu điểm và bản phát hành học phần. Với graph chương trình cần đọc đúng snapshot, tạo/sửa quan hệ, gửi duyệt, trả bản kèm phản hồi và phát hành đúng revision theo UC-DT-03. Chờ endpoint trước khi gửi thao tác |
| P0 | Core LMS xác thực lớp ghi danh và phân công ở mọi API. Kiểm tra node theo phiên bản, lỗi 403/404, không rò dữ liệu lớp khác. Hợp đồng ghi danh cần làm rõ lớp học phần và học kỳ thay vì chỉ chọn mã môn |
| P1 | Student: lịch tuần đầy đủ và định danh chương gốc, ghi hoàn tất nội dung S1 (đặc biệt bài không quiz), snapshot S2, kết quả/lời giải theo lượt, resume/nộp lặp và dữ liệu hồ sơ kết quả |
| P1 | Teacher: phản hồi D1/D2 khi xác nhận hoặc kế thừa tuần, payload cạnh mất và xung đột tiên quyết liên tuần, chọn học kỳ chính thức, các DTO chu trình/liên môn/đề cương, PDF nguồn, sync/polling thật và kết quả sau OCC |
| P1 | Admin cần đối tượng phạm vi quyền, quyền đọc/ghi hồ sơ hành chính, kỳ/lớp và ghi danh theo ID lớp. Teacher cần dữ liệu khái niệm khó theo lớp cho UC-AN-02 và liên kết bài tập/quiz với thành phần điểm chính thức |
| P2 | Đánh giá NFR01–09 trên deployment với dữ liệu thử: P95 qua 100 lượt mở bài, xử lý đồng thời 1/5/10 tác vụ, resume checkpoint, HTTPS, bất biến phiên bản, Neo4j fallback, truy vết và idempotency. NFR10/11 thuộc GĐ2 |

Report cần thống nhất FR07.1 và UC-AL-01 theo tuần, sửa mô tả D1/D2 về xác nhận lịch và phân biệt topo nội tuần với kiểm tra xung đột toàn môn. Bổ sung mô tả S1–S3, kỳ hiệu lực và ID phiên bản. Vai trò Khoa và UC-DT-03 còn chờ tích hợp. Không dùng mốc số liệu cũ làm kết quả nghiệm thu mới.

## 10. Tiến độ và quy ước phát triển

- Đợt đồng bộ theo report bổ sung lộ trình tuần, học bài theo phiên bản, D1–D4 và tài liệu thiếu hợp đồng Core LMS.
- Đợt audit xác định hai page mồ côi, đứt điều hướng, thiếu vai trò Khoa và thiếu quy trình Master Graph chương trình.
- Đợt hiện tại đưa bốn vai trò qua cùng form đăng nhập và guard. Mock nằm ở lớp API/service, dùng chung workspace nghiệp vụ. Phạm vi Git và mã nguồn giới hạn trong g4lms-FE.
- **README.md tại gốc là tài liệu kỹ thuật duy nhất của Frontend. Nghiêm cấm tạo thêm file Markdown nội bộ.** Báo cáo, audit, kế hoạch, ghi chú kỹ thuật, bàn giao, lịch sử và kết quả kiểm thử cập nhật trực tiếp tại đây, một thông tin có một nơi lưu. Giữ nguyên giấy phép, tài liệu dependency/bên thứ ba và hướng dẫn Agent bắt buộc đã có.
- **Toàn bộ mockdata phải nằm trong `mockdata/`.** Quy định áp dụng cho dữ liệu và tệp demo, phản hồi API giả lập, thành phần chỉ phục vụ mô phỏng và fixture kiểm thử. Mã ứng dụng và bài kiểm thử chỉ tham chiếu các mô-đun trong thư mục đó. Các trường hợp API lỗi hoặc trống hiển thị trạng thái tương ứng.
- README hợp nhất các tài liệu cũ: docs/UI_UX.md, docs/api/README.md, G4LMS_PAGE_AUDIT.md, IMPLEMENTATION_AUDIT.md, API_INTEGRATION_STATUS.md, BACKEND_INTEGRATION_ISSUES.md, TEST_RESULTS.md và REPORT_ALIGNMENT.md.
