import { AlertTriangle, CheckCircle2, Lock, Pencil, Plus, Save, Sparkles, Trash2 } from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import { USE_MOCK_API } from '../../api/client';
import { useDialog } from '../common/DialogProvider';
import { getCourseGradeScheme, saveCourseGradeScheme } from '../../../mockdata/academicService';
import { validateGradeScheme, type GradeComponent } from '../academic/model';

type Category = NonNullable<GradeComponent['category']>;

const CATEGORY_LABELS: Record<Category, string> = {
  attendance: 'Chuyên cần',
  assignment: 'Bài tập',
  quiz: 'Quiz / Kiểm tra ngắn',
  midterm: 'Giữa kỳ',
  final: 'Cuối kỳ',
  project: 'Đồ án / Bài tập lớn',
  other: 'Khác',
};

interface Props {
  courseId: string;
  courseName: string;
  isAuthorized: boolean;
}

export function TeacherGradeSchemePanel({ courseId, courseName, isAuthorized }: Props) {
  const dialog = useDialog();
  const [rows, setRows] = useState<GradeComponent[]>(() => {
    if (!USE_MOCK_API) return [];
    return getCourseGradeScheme(courseId)?.components ?? [];
  });
  const [modal, setModal] = useState<{ open: boolean; editIndex: number | null }>({ open: false, editIndex: null });
  const [compName, setCompName] = useState('');
  const [compCategory, setCompCategory] = useState<Category>('assignment');
  const [compWeight, setCompWeight] = useState('20');
  const [formError, setFormError] = useState('');
  const [saveError, setSaveError] = useState('');
  const [saveMessage, setSaveMessage] = useState('');

  const linkedActivitiesMap = useMemo(() => {
    const counts = new Map<string, number>();
    if (!USE_MOCK_API) return counts;
    try {
      const assignMap = JSON.parse(localStorage.getItem(`g4lms.mock.assignmentGrade.${courseId}`) ?? '{}') as Record<string, string>;
      const quizMap = JSON.parse(localStorage.getItem(`g4lms.mock.quizGrade.${courseId}`) ?? '{}') as Record<string, string>;
      [...Object.values(assignMap), ...Object.values(quizMap)].forEach((label) => {
        const baseName = label.replace(/\s*\(\d+(?:\.\d+)?%\)$/, '').trim();
        counts.set(baseName, (counts.get(baseName) ?? 0) + 1);
      });
    } catch {
      // ignore invalid JSON
    }
    return counts;
  }, [courseId]);

  if (!isAuthorized) {
    return (
      <section className="dashboard-section">
        <div className="proposal-card" role="alert" style={{ borderColor: 'var(--red-border)', background: 'var(--red-soft)' }}>
          <strong style={{ color: 'var(--red)', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <Lock size={15} /> Không có quyền chỉnh sửa cơ cấu điểm
          </strong>
          <p className="muted-s">Bạn chỉ có thể thiết lập cơ cấu điểm cho môn học / lớp học phần mình được phân công phụ trách.</p>
        </div>
      </section>
    );
  }

  const totalWeight = rows.reduce((sum, r) => sum + r.weight, 0);
  const roundedTotal = Number(totalWeight.toFixed(2));
  const isBalanced = Math.abs(roundedTotal - 100) <= 0.001;

  const openAdd = () => {
    setModal({ open: true, editIndex: null });
    setCompName('');
    setCompCategory('assignment');
    setCompWeight(String(Math.max(5, Math.min(100, Math.round(100 - totalWeight) || 20))));
    setFormError('');
  };

  const openEdit = (idx: number) => {
    const item = rows[idx];
    setModal({ open: true, editIndex: idx });
    setCompName(item.name);
    setCompCategory(item.category ?? 'other');
    setCompWeight(String(item.weight));
    setFormError('');
  };

  const submitModal = (e: FormEvent) => {
    e.preventDefault();
    const cleanName = compName.trim();
    const numWeight = Number(compWeight);
    if (!cleanName) {
      setFormError('Vui lòng nhập tên thành phần điểm.');
      return;
    }
    if (!Number.isFinite(numWeight) || numWeight <= 0 || numWeight > 100) {
      setFormError('Trọng số phải lớn hơn 0 và tối đa 100%.');
      return;
    }
    const duplicate = rows.some(
      (r, idx) => idx !== modal.editIndex && r.name.trim().toLocaleLowerCase('vi') === cleanName.toLocaleLowerCase('vi'),
    );
    if (duplicate) {
      setFormError('Tên thành phần điểm này đã tồn tại trong môn học.');
      return;
    }
    const nextItem: GradeComponent = {
      id: modal.editIndex != null ? rows[modal.editIndex].id : `gc-${Date.now()}`,
      name: cleanName,
      category: compCategory,
      weight: numWeight,
    };
    setRows((prev) =>
      modal.editIndex != null ? prev.map((item, idx) => (idx === modal.editIndex ? nextItem : item)) : [...prev, nextItem],
    );
    setModal({ open: false, editIndex: null });
    setSaveError('');
    setSaveMessage('');
  };

  const handleDelete = async (idx: number) => {
    const item = rows[idx];
    const linkedCount = linkedActivitiesMap.get(item.name.trim()) ?? 0;
    const msg = linkedCount > 0
      ? `Thành phần "${item.name}" đang có ${linkedCount} bài tập/quiz gắn vào. Xóa thành phần này?`
      : `Xóa thành phần điểm "${item.name}" (${item.weight}%)?`;
    if (!(await dialog.confirm(msg))) return;
    setRows((prev) => prev.filter((_, i) => i !== idx));
    setSaveError('');
    setSaveMessage('');
  };

  const applyTemplate = (preset: GradeComponent[]) => {
    setRows(preset);
    setSaveError('');
    setSaveMessage('Đã áp dụng mẫu gợi ý. Bấm "Lưu cơ cấu điểm" để xác nhận.');
  };

  const handleSave = () => {
    setSaveError('');
    setSaveMessage('');
    const issue = validateGradeScheme(rows);
    if (issue) {
      setSaveError(issue);
      return;
    }
    if (!USE_MOCK_API) {
      // TODO(BE-CONTRACT): Open assessment_rules write endpoint for teacher role in Core LMS.
      setSaveError('Core LMS chưa mở endpoint lưu cơ cấu điểm (assessment_rules) cho vai trò Giảng viên ở chế độ HTTP.');
      return;
    }
    saveCourseGradeScheme(courseId, rows);
    setSaveMessage(`Đã lưu cơ cấu điểm cho môn ${courseName}. Danh sách thành phần điểm sẽ tự động hiện trong form tạo Bài tập & Quiz.`);
  };

  return (
    <section className="dashboard-section" style={{ display: 'grid', gap: 16 }}>
      <div className="admin-heading" style={{ marginBottom: 0 }}>
        <div>
          <h2 style={{ fontSize: 18, marginBottom: 4 }}>Cơ cấu điểm học phần · {courseName}</h2>
          <p className="muted-s">Thiết lập các thành phần điểm và trọng số (tổng phải bằng 100%) để gắn cho Bài tập và Quiz.</p>
        </div>
        <button type="button" className="btn btn-primary" onClick={openAdd}>
          <Plus size={14} /> Thêm thành phần điểm
        </button>
      </div>

      {/* Total Weight Progress Bar */}
      <div className="proposal-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <strong style={{ fontVariantNumeric: 'tabular-nums' }}>Tổng trọng số: {roundedTotal}% / 100%</strong>
          {isBalanced ? (
            <span className="pill-badge green"><CheckCircle2 size={12} /> Đủ 100%</span>
          ) : roundedTotal < 100 ? (
            <span className="pill-badge amber"><AlertTriangle size={12} /> Còn thiếu {Number((100 - roundedTotal).toFixed(2))}%</span>
          ) : (
            <span className="pill-badge red"><AlertTriangle size={12} /> Vượt quá {Number((roundedTotal - 100).toFixed(2))}%</span>
          )}
        </div>
        <div className="weight-progress-bar">
          <div
            className="weight-progress-fill"
            style={{
              width: `${Math.min(100, Math.max(0, roundedTotal))}%`,
              background: isBalanced ? 'var(--green)' : roundedTotal > 100 ? 'var(--red)' : 'var(--orange)',
            }}
          />
        </div>
      </div>

      {saveError && <p className="form-error" role="alert">{saveError}</p>}
      {saveMessage && <p className="admin-success" role="status">{saveMessage}</p>}

      {rows.length === 0 ? (
        <div className="proposal-card" style={{ textAlign: 'center', padding: '28px 16px' }}>
          <strong>Chưa thiết lập cơ cấu điểm cho học phần này</strong>
          <p className="muted-s">Thêm thành phần thủ công hoặc chọn nhanh một mẫu phổ biến bên dưới.</p>
          <div style={{ display: 'flex', justifyContent: 'center', gap: 8, flexWrap: 'wrap', marginTop: 6 }}>
            <button type="button" className="btn btn-primary sm" onClick={openAdd}>+ Thiết lập cơ cấu điểm</button>
            <button
              type="button"
              className="btn btn-outline sm"
              onClick={() => applyTemplate([
                { id: 'tpl-1', name: 'Quá trình', category: 'assignment', weight: 20 },
                { id: 'tpl-2', name: 'Bài tập lớn', category: 'project', weight: 30 },
                { id: 'tpl-3', name: 'Cuối kỳ', category: 'final', weight: 50 },
              ])}
            >
              <Sparkles size={13} /> Mẫu 20% – 30% – 50%
            </button>
            <button
              type="button"
              className="btn btn-outline sm"
              onClick={() => applyTemplate([
                { id: 'tpl-a', name: 'Chuyên cần', category: 'attendance', weight: 10 },
                { id: 'tpl-b', name: 'Quiz / Bài tập', category: 'quiz', weight: 20 },
                { id: 'tpl-c', name: 'Giữa kỳ', category: 'midterm', weight: 20 },
                { id: 'tpl-d', name: 'Cuối kỳ', category: 'final', weight: 50 },
              ])}
            >
              <Sparkles size={13} /> Mẫu 10% – 20% – 20% – 50%
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className="academic-table">
            <table className="admin-table">
              <thead><tr><th>Tên thành phần</th><th>Loại / Nhóm</th><th>Trọng số (%)</th><th>Bài tập / Quiz gắn</th><th>Thao tác</th></tr></thead>
              <tbody>
                {rows.map((row, idx) => (
                  <tr key={row.id ?? row.name}>
                    <td><strong>{row.name}</strong></td>
                    <td><span className="pill-badge">{CATEGORY_LABELS[row.category ?? 'other']}</span></td>
                    <td style={{ fontVariantNumeric: 'tabular-nums', fontWeight: 600 }}>{row.weight}%</td>
                    <td style={{ fontVariantNumeric: 'tabular-nums' }}>{linkedActivitiesMap.get(row.name.trim()) ?? 0}</td>
                    <td style={{ display: 'flex', gap: 6 }}>
                      <button type="button" className="btn btn-outline sm" onClick={() => openEdit(idx)}><Pencil size={12} /> Sửa</button>
                      <button type="button" className="btn btn-reject sm" onClick={() => void handleDelete(idx)}><Trash2 size={12} /> Xóa</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button type="button" className="btn btn-primary" onClick={handleSave}>
              <Save size={14} /> Lưu cơ cấu điểm
            </button>
          </div>
        </>
      )}

      {/* Modal Add / Edit Component */}
      {modal.open && (
        <div className="dialog-backdrop" role="presentation" onClick={() => setModal({ open: false, editIndex: null })}>
          <form className="dialog-card admin-modal-card" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()} onSubmit={submitModal}>
            <h2 className="dialog-title">{modal.editIndex != null ? 'Chỉnh sửa thành phần điểm' : 'Thêm thành phần điểm'}</h2>
            <label className="field">
              <span>Tên thành phần *</span>
              <input required value={compName} onChange={(e) => setCompName(e.target.value)} placeholder="VD: Bài tập lớn / Giữa kỳ" />
            </label>
            <div className="form-grid-2">
              <label className="field">
                <span>Loại / Nhóm</span>
                <select value={compCategory} onChange={(e) => setCompCategory(e.target.value as Category)}>
                  {Object.entries(CATEGORY_LABELS).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
                </select>
              </label>
              <label className="field">
                <span>Trọng số (%) *</span>
                <input type="number" min={0.5} max={100} step={0.5} required value={compWeight} onChange={(e) => setCompWeight(e.target.value)} />
              </label>
            </div>
            {formError && <p className="form-error" role="alert">{formError}</p>}
            <div className="dialog-actions">
              <button type="button" className="btn btn-outline" onClick={() => setModal({ open: false, editIndex: null })}>Hủy</button>
              <button type="submit" className="btn btn-primary">
                {modal.editIndex != null ? 'Lưu thay đổi' : 'Thêm thành phần'}
              </button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
}
