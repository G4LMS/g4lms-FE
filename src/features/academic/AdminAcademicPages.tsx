import { useState } from 'react';
import { useDialog } from '../common/DialogProvider';
import { AcademicForm, field } from './CatalogPages';
import { AcademicUnavailable, useAcademicWorkspace } from './Workspace';

type Section = 'faculties' | 'permissions' | 'student-records' | 'terms' | 'sections' | 'section-enrollments';
const titles: Record<Section, string> = {
  faculties: 'Danh mục Khoa',
  permissions: 'Vai trò Faculty và phạm vi quyền',
  'student-records': 'Hồ sơ hành chính sinh viên',
  terms: 'Quản lý học kỳ',
  sections: 'Quản lý lớp học phần',
  'section-enrollments': 'Ghi danh theo lớp học phần',
};

export function AdminAcademicPage({ section }: { section: Section }) {
  const { catalog, mutate } = useAcademicWorkspace();
  const dialog = useDialog();
  const [facActionError, setFacActionError] = useState('');
  const [recordId, setRecordId] = useState('');
  const [query, setQuery] = useState('');
  const [termId, setTermId] = useState('');
  const records = (catalog?.studentRecords ?? []).filter((item) =>
    `${item.code} ${item.name}`.toLocaleLowerCase('vi').includes(query.trim().toLocaleLowerCase('vi')));
  const record = records.find((item) => item.id === recordId);
  const staff = catalog?.facultyAccounts.find((item) => item.id === recordId);
  const facultyItem = catalog?.faculties.find((item) => item.id === recordId);
  const term = catalog?.terms.find((item) => item.id === recordId);
  const sectionItem = catalog?.sections.find((item) => item.id === recordId);
  const terms = catalog?.terms ?? [];
  const sections = (catalog?.sections ?? []).filter((item) => !termId || item.termId === termId);
  const enrollments = (catalog?.enrollments ?? []).filter((item) => sections.some((entry) => entry.id === item.sectionId));

  return (
    <main className="dashboard-section">
      <h1>{titles[section]}</h1>
      {!catalog && <AcademicUnavailable resource={titles[section]} />}
      {section === 'faculties' && <>
        <label className="field"><span>Khoa hiện có</span><select value={recordId} onChange={(event) => setRecordId(event.target.value)}>
          <option value="">Thêm Khoa mới</option>
          {(catalog?.faculties ?? []).map((item) => <option key={item.id} value={item.id}>{item.code} · {item.name}</option>)}
        </select></label>
        <AcademicForm key={recordId || 'new-fac'} action="Lưu danh mục Khoa"
          command={(fields) => ({ type: 'faculty', id: facultyItem?.id, code: field(fields, 'code'), name: field(fields, 'name') })}>
          <label className="field"><span>Mã Khoa</span><input name="code" required defaultValue={facultyItem?.code} placeholder="VD: CSE" /></label>
          <label className="field"><span>Tên Khoa</span><input name="name" required defaultValue={facultyItem?.name} placeholder="VD: Khoa Khoa học và Kỹ thuật Máy tính" /></label>
        </AcademicForm>
        {facActionError && <p className="form-error" role="alert" style={{ marginTop: 8 }}>{facActionError}</p>}
        {catalog && catalog.faculties.length > 0 && (
          <div className="academic-table" style={{ marginTop: 14 }}>
            <table className="admin-table">
              <thead><tr><th>Mã Khoa</th><th>Tên Khoa</th><th>Thao tác</th></tr></thead>
              <tbody>{catalog.faculties.map((f) => <tr key={f.id}>
                <td><code>{f.code}</code></td>
                <td>{f.name}</td>
                <td>
                  <button
                    type="button"
                    className="btn btn-reject sm"
                    onClick={async () => {
                      setFacActionError('');
                      if (!(await dialog.confirm(`Xóa Khoa "${f.name}"? Chỉ xóa được nếu Khoa chưa có ngành trực thuộc.`))) return;
                      try {
                        await mutate({ type: 'facultyDelete', id: f.id });
                        if (recordId === f.id) setRecordId('');
                      } catch (reason) {
                        setFacActionError(reason instanceof Error ? reason.message : 'Không thể xóa Khoa.');
                      }
                    }}
                  >
                    Xóa Khoa
                  </button>
                </td>
              </tr>)}</tbody>
            </table>
          </div>
        )}
      </>}
      {section === 'permissions' && <>
        <label className="field"><span>Tài khoản</span><select value={recordId} onChange={(event) => setRecordId(event.target.value)}>
          <option value="">Chọn tài khoản</option>
          {catalog?.facultyAccounts.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select></label>
        {staff && <p>Phạm vi hiện tại: {staff.scope}</p>}
        <AcademicForm key={recordId} action="Yêu cầu cập nhật quyền"
          command={(fields) => ({ type: 'scope', id: recordId, scope: field(fields, 'scope') })}>
          <label className="field"><span>Vai trò</span><select name="role"><option value="faculty">Cán bộ Khoa</option></select></label>
          <label className="field"><span>Phạm vi Khoa</span><select name="scope" required defaultValue={staff?.scope ?? ''}>
            <option value="">Chọn đơn vị</option>
            {(catalog?.faculties ?? []).map((item) => <option key={item.id} value={item.name}>{item.name}</option>)}
          </select></label>
        </AcademicForm>
      </>}
      {section === 'student-records' && <>
        <div className="academic-filters">
          <label className="field"><span>Tìm sinh viên</span><input value={query} onChange={(event) => setQuery(event.target.value)} /></label>
          <label className="field"><span>Hồ sơ</span><select value={record?.id ?? ''} onChange={(event) => setRecordId(event.target.value)}>
            <option value="">Chọn sinh viên</option>
            {records.map((item) => <option key={item.id} value={item.id}>{item.code} · {item.name}</option>)}
          </select></label>
        </div>
        <AcademicForm key={record?.id} action="Yêu cầu lưu hồ sơ" command={(fields) => ({
          type: 'record', id: record?.id, code: field(fields, 'code'), name: field(fields, 'name'),
          major: field(fields, 'major'), cohort: field(fields, 'cohort'),
        })}>
          <label className="field"><span>Mã sinh viên</span><input name="code" required defaultValue={record?.code} /></label>
          <label className="field"><span>Họ và tên</span><input name="name" required defaultValue={record?.name} /></label>
          <label className="field"><span>Ngành đào tạo</span><select name="major" required defaultValue={record?.major ?? ''}>
            <option value="">Chọn ngành</option>
            {catalog?.majors.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select></label>
          <label className="field"><span>Khóa tuyển sinh</span><input name="cohort" required defaultValue={record?.cohort} /></label>
        </AcademicForm>
      </>}
      {section === 'terms' && <>
        <label className="field"><span>Học kỳ hiện có</span><select value={recordId} onChange={(event) => setRecordId(event.target.value)}>
          <option value="">Học kỳ mới</option>
          {terms.map((item) => <option key={item.id} value={item.id}>{item.code} · {item.name}</option>)}
        </select></label>
        <AcademicForm key={recordId} action="Yêu cầu lưu học kỳ" command={(fields) => ({
          type: 'term', id: term?.id, code: field(fields, 'code'), name: field(fields, 'name'),
          startsOn: field(fields, 'start'), endsOn: field(fields, 'end'),
        })} verify={(fields) => String(fields.get('end')) < String(fields.get('start'))
          ? 'Ngày kết thúc phải từ ngày bắt đầu trở đi.' : undefined}>
          <label className="field"><span>Mã học kỳ</span><input name="code" required defaultValue={term?.code} /></label>
          <label className="field"><span>Tên học kỳ</span><input name="name" required defaultValue={term?.name} /></label>
          <label className="field"><span>Ngày bắt đầu</span><input name="start" type="date" required defaultValue={term?.startsOn} /></label>
          <label className="field"><span>Ngày kết thúc</span><input name="end" type="date" required defaultValue={term?.endsOn} /></label>
        </AcademicForm>
      </>}
      {section === 'sections' && <>
        <label className="field"><span>Lớp học phần hiện có</span><select value={recordId} onChange={(event) => setRecordId(event.target.value)}>
          <option value="">Lớp học phần mới</option>
          {sections.map((item) => <option key={item.id} value={item.id}>{item.code} · {item.name}</option>)}
        </select></label>
        <AcademicForm key={recordId} action="Yêu cầu lưu lớp học phần" command={(fields) => ({
          type: 'section', id: sectionItem?.id, code: field(fields, 'code'), name: field(fields, 'name'),
          termId: field(fields, 'term'), subjectId: field(fields, 'subject'),
        })}>
          <label className="field"><span>Mã lớp</span><input name="code" required defaultValue={sectionItem?.code} /></label>
          <label className="field"><span>Tên lớp</span><input name="name" required defaultValue={sectionItem?.name} /></label>
          <label className="field"><span>Học kỳ</span><select name="term" required defaultValue={sectionItem?.termId ?? ''}>
            <option value="">Chọn học kỳ</option>
            {terms.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select></label>
          <label className="field"><span>Học phần</span><select name="subject" required defaultValue={sectionItem?.subjectId ?? ''}>
            <option value="">Chọn học phần</option>
            {catalog?.subjects.map((item) => <option key={item.id} value={item.id}>{item.code} · {item.name}</option>)}
          </select></label>
        </AcademicForm>
      </>}
      {section === 'section-enrollments' && <>
        <AcademicForm action="Yêu cầu ghi danh" command={(fields) => ({
          type: 'enroll', studentId: field(fields, 'student'), sectionId: field(fields, 'section'),
        })}>
          <label className="field"><span>Sinh viên</span><select name="student" aria-label="Sinh viên" required defaultValue="">
            <option value="">Chọn sinh viên</option>
            {catalog?.studentRecords.map((item) => <option key={item.id} value={item.id}>{item.code} · {item.name}</option>)}
          </select></label>
          <label className="field"><span>Học kỳ</span><select aria-label="Học kỳ" value={termId} onChange={(event) => setTermId(event.target.value)}>
            <option value="">Tất cả học kỳ</option>
            {terms.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select></label>
          <label className="field"><span>Lớp học phần</span><select aria-label="Lớp học phần" key={termId} name="section" required defaultValue="">
            <option value="">Chọn lớp theo định danh lớp học phần</option>
            {sections.map((item) => <option key={item.id} value={item.id}>{item.code} · {item.name}</option>)}
          </select></label>
        </AcademicForm>
        {catalog && <section className="admin-card">
          <h2>Danh sách ghi danh theo lớp</h2>
          {enrollments.length ? <div className="academic-table"><table className="admin-table">
            <thead><tr><th>Sinh viên</th><th>Lớp học phần</th></tr></thead>
            <tbody>{enrollments.map((item) => {
              const student = catalog.studentRecords.find((entry) => entry.id === item.studentId);
              const enrolledSection = sections.find((entry) => entry.id === item.sectionId);
              return <tr key={`${item.studentId}:${item.sectionId}`}>
                <td>{student ? `${student.code} · ${student.name}` : item.studentId}</td>
                <td>{enrolledSection?.code ?? item.sectionId}</td>
              </tr>;
            })}</tbody>
          </table></div> : <p className="muted">Chưa có sinh viên ghi danh trong phạm vi đã chọn.</p>}
        </section>}
      </>}
    </main>
  );
}
