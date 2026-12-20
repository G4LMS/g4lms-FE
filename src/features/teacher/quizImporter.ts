// TODO(BE-CONTRACT): Client-side quiz parser for .csv/.xlsx/.xls/.docx/.pdf; replace or complement with BE AI/OCR parser when available.

export interface ImportedQuizQuestion {
  id: string;
  prompt: string;
  options: string[];
  correctIndex: number; // -1 if missing/unmatched
  explanation: string;
  bloomLevel: number;
  points: number;
  difficulty?: string;
  sourcePage?: number;
  errors: string[];
}

export interface QuizImportResult {
  questions: ImportedQuizQuestion[];
  warnings: string[];
  fileType: 'csv' | 'excel' | 'docx' | 'pdf' | 'text';
}

export function validateImportedQuestion(q: Omit<ImportedQuizQuestion, 'errors'>): string[] {
  const errors: string[] = [];
  if (!q.prompt.trim()) errors.push('Thiếu nội dung câu hỏi.');
  const validOpts = q.options.filter((o) => o.trim().length > 0);
  if (validOpts.length < 2) errors.push('Cần tối thiểu 2 phương án trả lời.');
  if (q.correctIndex < 0 || q.correctIndex >= q.options.length || !q.options[q.correctIndex]?.trim()) {
    errors.push('Chưa xác định đáp án đúng.');
  }
  const normalized = validOpts.map((o) => o.trim().toLowerCase());
  if (new Set(normalized).size !== normalized.length) {
    errors.push('Có phương án trả lời bị trùng nội dung.');
  }
  return errors;
}

function normalizeHeader(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd');
}

function parseCsvRows(text: string): string[][] {
  const clean = text.replace(/^\uFEFF/, '');
  const firstLine = clean.split(/\r?\n/)[0] ?? '';
  const delimiter = (firstLine.match(/;/g)?.length ?? 0) > (firstLine.match(/,/g)?.length ?? 0) ? ';' : ',';
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (inQuotes) {
      if (ch === '"' && clean[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(cell.trim());
      cell = '';
    } else if (ch === '\n') {
      row.push(cell.trim());
      if (row.some((c) => c.length > 0)) rows.push(row);
      row = [];
      cell = '';
    } else if (ch !== '\r') {
      cell += ch;
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell.trim());
    if (row.some((c) => c.length > 0)) rows.push(row);
  }
  return rows;
}

function resolveCorrectIndex(rawAnswer: string, options: string[]): number {
  const ans = rawAnswer.trim();
  if (!ans) return -1;
  const upper = ans.toUpperCase();
  if (/^[A-F]$/.test(upper)) {
    const idx = upper.charCodeAt(0) - 65;
    return idx < options.length ? idx : -1;
  }
  if (/^[1-6]$/.test(upper)) {
    const idx = Number(upper) - 1;
    return idx < options.length ? idx : -1;
  }
  const byText = options.findIndex((opt) => opt.trim().toLowerCase() === ans.toLowerCase());
  return byText;
}

function rowsToQuestions(rows: string[][]): { questions: ImportedQuizQuestion[]; warnings: string[] } {
  if (rows.length < 2) {
    return { questions: [], warnings: ['Bảng dữ liệu cần có ít nhất 1 dòng tiêu đề và 1 dòng câu hỏi.'] };
  }
  const headers = rows[0].map(normalizeHeader);
  const findCol = (patterns: RegExp[]) => headers.findIndex((h) => patterns.some((p) => p.test(h)));

  const promptCol = findCol([/^(cau hoi|noi dung|question|stem)/]);
  const optCols = [
    findCol([/^(a|dap an a|lua chon a|option a)$/]),
    findCol([/^(b|dap an b|lua chon b|option b)$/]),
    findCol([/^(c|dap an c|lua chon c|option c)$/]),
    findCol([/^(d|dap an d|lua chon d|option d)$/]),
    findCol([/^(e|dap an e|lua chon e|option e)$/]),
    findCol([/^(f|dap an f|lua chon f|option f)$/]),
  ].filter((idx) => idx >= 0);
  const answerCol = findCol([/^(dap an dung|dap an|answer|correct|key)/]);
  const expCol = findCol([/^(giai thich|loi giai|explanation)/]);
  const bloomCol = findCol([/^(bloom|muc bloom)/]);
  const pointsCol = findCol([/^(diem|points|score)/]);
  const diffCol = findCol([/^(do kho|difficulty)/]);

  const warnings: string[] = [];
  if (promptCol < 0) warnings.push('Không tìm thấy cột "Câu hỏi" / "Question". Đang thử đọc cột đầu tiên.');
  if (optCols.length < 2) warnings.push('Không tìm thấy đủ các cột phương án A, B, C, D.');

  const effectivePromptCol = promptCol >= 0 ? promptCol : 0;
  const effectiveOptCols = optCols.length >= 2 ? optCols : [1, 2, 3, 4].filter((i) => i < headers.length);

  const questions: ImportedQuizQuestion[] = rows.slice(1).map((r, idx) => {
    const prompt = (r[effectivePromptCol] ?? '').trim();
    const options = effectiveOptCols.map((c) => (r[c] ?? '').trim()).filter((val, i) => i < 2 || val.length > 0);
    const rawAns = answerCol >= 0 ? (r[answerCol] ?? '') : '';
    const correctIndex = resolveCorrectIndex(rawAns, options);
    const explanation = expCol >= 0 ? (r[expCol] ?? '').trim() : '';
    const bloomNum = bloomCol >= 0 ? Number(r[bloomCol]) : 2;
    const bloomLevel = Number.isFinite(bloomNum) && bloomNum >= 1 && bloomNum <= 6 ? Math.round(bloomNum) : 2;
    const ptsNum = pointsCol >= 0 ? Number(r[pointsCol]) : 1;
    const points = Number.isFinite(ptsNum) && ptsNum > 0 ? ptsNum : 1;
    const difficulty = diffCol >= 0 ? (r[diffCol] ?? '').trim() : undefined;

    const base = {
      id: `imp-${Date.now()}-${idx + 1}`,
      prompt,
      options: options.length >= 2 ? options : ['', ''],
      correctIndex,
      explanation,
      bloomLevel,
      points,
      difficulty,
    };
    return { ...base, errors: validateImportedQuestion(base) };
  });

  return { questions, warnings };
}

export function parseTextQuiz(rawText: string, pageByLine?: number[]): { questions: ImportedQuizQuestion[]; warnings: string[] } {
  const lines = rawText.split(/\r?\n/);
  const questions: ImportedQuizQuestion[] = [];
  const warnings: string[] = [];

  let current: {
    prompt: string;
    options: string[];
    correctIndex: number;
    explanation: string;
    bloomLevel: number;
    points: number;
    sourcePage?: number;
  } | null = null;

  const flush = () => {
    if (!current) return;
    const base = {
      id: `imp-${Date.now()}-${questions.length + 1}`,
      prompt: current.prompt.trim(),
      options: current.options.length >= 2 ? current.options : ['', ''],
      correctIndex: current.correctIndex,
      explanation: current.explanation.trim(),
      bloomLevel: current.bloomLevel,
      points: current.points,
      sourcePage: current.sourcePage,
    };
    questions.push({ ...base, errors: validateImportedQuestion(base) });
    current = null;
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;

    const qMatch = line.match(/^(?:Câu|Question)\s*\d+\s*[:.)\-]\s*(.+)$/i) || line.match(/^\d+\s*[.)]\s+(.+)$/);
    if (qMatch) {
      flush();
      current = {
        prompt: qMatch[1].trim(),
        options: [],
        correctIndex: -1,
        explanation: '',
        bloomLevel: 2,
        points: 1,
        sourcePage: pageByLine?.[i],
      };
      continue;
    }

    if (!current) continue;

    const optMatch = line.match(/^(\*)?\s*([A-Fa-f])\s*[.)]\s*(.+)$/);
    if (optMatch) {
      const isStarred = Boolean(optMatch[1]);
      const optIdx = current.options.length;
      current.options.push(optMatch[3].trim());
      if (isStarred) current.correctIndex = optIdx;
      continue;
    }

    const ansMatch = line.match(/^(?:Đáp án đúng|Đáp án|Answer|Key)\s*[:\-]\s*(.+)$/i);
    if (ansMatch) {
      current.correctIndex = resolveCorrectIndex(ansMatch[1], current.options);
      continue;
    }

    const expMatch = line.match(/^(?:Giải thích|Lời giải|Explanation)\s*[:\-]\s*(.+)$/i);
    if (expMatch) {
      current.explanation = expMatch[1].trim();
      continue;
    }

    const bloomMatch = line.match(/^(?:Bloom|Mức Bloom)\s*[:\-]\s*(\d)/i);
    if (bloomMatch) {
      const b = Number(bloomMatch[1]);
      if (b >= 1 && b <= 6) current.bloomLevel = b;
      continue;
    }

    const ptsMatch = line.match(/^(?:Điểm|Points)\s*[:\-]\s*([\d.]+)/i);
    if (ptsMatch) {
      const p = Number(ptsMatch[1]);
      if (p > 0) current.points = p;
      continue;
    }

    if (current.options.length === 0) {
      current.prompt = `${current.prompt} ${line}`.trim();
    } else if (current.explanation) {
      current.explanation = `${current.explanation} ${line}`.trim();
    }
  }
  flush();

  if (questions.length === 0) {
    warnings.push('Không nhận diện được câu hỏi theo mẫu "Câu 1: ... A. ... B. ... Đáp án: ...".');
  }
  return { questions, warnings };
}

export async function parseQuizFile(file: File): Promise<QuizImportResult> {
  const name = file.name.toLowerCase();
  if (name.endsWith('.doc') && !name.endsWith('.docx')) {
    throw new Error('Định dạng .doc nhị phân cũ chưa hỗ trợ trực tiếp trên trình duyệt. Vui lòng mở bằng Word và lưu lại dưới dạng .docx.');
  }

  if (name.endsWith('.csv') || name.endsWith('.txt')) {
    const text = await file.text();
    if (name.endsWith('.txt')) {
      const res = parseTextQuiz(text);
      return { ...res, fileType: 'text' };
    }
    const rows = parseCsvRows(text);
    const res = rowsToQuestions(rows);
    return { ...res, fileType: 'csv' };
  }

  if (name.endsWith('.xlsx') || name.endsWith('.xls')) {
    const XLSX = await import('xlsx');
    const buf = await file.arrayBuffer();
    const wb = XLSX.read(buf, { type: 'array' });
    const firstSheet = wb.SheetNames[0];
    if (!firstSheet) throw new Error('File Excel không có sheet nào.');
    const rows = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[firstSheet], { header: 1 })
      .map((r) => (Array.isArray(r) ? r.map((c) => String(c ?? '').trim()) : []))
      .filter((r) => r.some((c) => c.length > 0));
    const res = rowsToQuestions(rows);
    return { ...res, fileType: 'excel' };
  }

  if (name.endsWith('.docx')) {
    const mammoth = await import('mammoth');
    const buf = await file.arrayBuffer();
    const extracted = await mammoth.extractRawText({ arrayBuffer: buf });
    const res = parseTextQuiz(extracted.value ?? '');
    return { ...res, fileType: 'docx' };
  }

  if (name.endsWith('.pdf')) {
    const pdfjs = await import('pdfjs-dist');
    const workerSrcMod = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
    pdfjs.GlobalWorkerOptions.workerSrc = workerSrcMod.default;
    const buf = await file.arrayBuffer();
    const doc = await pdfjs.getDocument({ data: new Uint8Array(buf) }).promise;
    const lines: string[] = [];
    const pageByLine: number[] = [];

    for (let pageNo = 1; pageNo <= doc.numPages; pageNo++) {
      const page = await doc.getPage(pageNo);
      const textContent = await page.getTextContent();
      const pageText = textContent.items
        .map((item) => ('str' in item ? item.str : ''))
        .join(' ');
      const pageLines = pageText
        .replace(/\s+(?=(?:Câu|Question)\s*\d+\s*[:.)])/gi, '\n')
        .replace(/\s+(?=[A-Da-d]\s*[.)])/g, '\n')
        .replace(/\s+(?=(?:Đáp án|Answer|Giải thích|Explanation|Bloom)\s*[:\-])/gi, '\n')
        .split(/\r?\n/);
      for (const l of pageLines) {
        lines.push(l);
        pageByLine.push(pageNo);
      }
    }

    const joined = lines.join('\n').trim();
    if (joined.length < 20) {
      throw new Error(
        'PDF dạng ảnh quét chưa hỗ trợ OCR trực tiếp trên trình duyệt — vui lòng dùng PDF có lớp text, chuyển sang .docx/.xlsx, hoặc chờ BE AI extractor.',
      );
    }
    const res = parseTextQuiz(joined, pageByLine);
    return { ...res, fileType: 'pdf' };
  }

  throw new Error('Định dạng file chưa hỗ trợ. Hãy chọn .pdf, .xlsx, .xls, .csv, .docx hoặc .txt.');
}

export function parseCsvStringToQuiz(csvText: string): QuizImportResult {
  const rows = parseCsvRows(csvText);
  return { ...rowsToQuestions(rows), fileType: 'csv' };
}

export function downloadQuizCsvTemplate(sampleCsv: string) {
  const blob = new Blob([`\uFEFF${sampleCsv}`], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'g4lms-quiz-template.csv';
  a.click();
  URL.revokeObjectURL(url);
}

export function exportQuestionsToCsv(questions: ImportedQuizQuestion[]) {
  const header = 'Câu hỏi,A,B,C,D,Đáp án đúng,Giải thích,Bloom,Điểm\n';
  const rows = questions.map((q) => {
    const esc = (s: string) => `"${(s ?? '').replace(/"/g, '""')}"`;
    const ans = q.correctIndex >= 0 ? String.fromCharCode(65 + q.correctIndex) : '';
    return [
      esc(q.prompt),
      esc(q.options[0] ?? ''),
      esc(q.options[1] ?? ''),
      esc(q.options[2] ?? ''),
      esc(q.options[3] ?? ''),
      ans,
      esc(q.explanation),
      q.bloomLevel,
      q.points,
    ].join(',');
  });
  const blob = new Blob([`\uFEFF${header}${rows.join('\n')}`], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'g4lms-quiz-export.csv';
  a.click();
  URL.revokeObjectURL(url);
}
