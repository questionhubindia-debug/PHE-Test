import crypto from 'node:crypto';
import ExcelJS from 'exceljs';
import type { ImportJobRow } from '../types/admin.ts';
import type { QuestionDifficulty } from '../types/database.ts';

const MAX_SPREADSHEET_BYTES = 5 * 1024 * 1024; // 5 MB
const MAX_IMPORT_ROWS = 500;

export interface ParsedSpreadsheet {
  headers: string[];
  rows: Array<Record<string, string>>;
  suggested_mapping: ColumnMapping;
}

export interface ColumnMapping {
  question_text: string;
  option_a: string;
  option_b: string;
  option_c: string;
  option_d: string;
  correct_option: string;
  subject: string;
  topic: string;
  difficulty: string;
  marks: string;
  negative_marks: string;
  explanation: string;
}

export const SAMPLE_CSV_TEMPLATE = [
  'question_text,option_a,option_b,option_c,option_d,correct_option,subject,topic,difficulty,marks,negative_marks,explanation',
  '"Which plane divides the human body into equal left and right halves?","Frontal plane","Transverse plane","Sagittal plane","Oblique plane","C","Anatomy & Physiology","Planes & Axes","Easy",1,0.25,"The sagittal (median) plane passes vertically from front to back, dividing the body into left and right portions."',
  '"Which energy system dominates during an all-out 100-meter sprint lasting ~10 seconds?","Aerobic glycolysis","ATP-PC (Phosphagen) system","Beta-oxidation","Cori cycle","B","Exercise Physiology","Energy Systems","Medium",1,0.25,"The ATP-PC system provides immediate, high-power anaerobic energy for maximal bursts up to ~10 seconds."',
].join('\n');

// RFC-4180 CSV parser supporting quoted commas and embedded newlines
export function parseCsvString(csvText: string): { headers: string[]; rows: Array<Record<string, string>> } {
  const clean = csvText.replace(/^\uFEFF/, '');
  const matrix: string[][] = [];
  let currentRow: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < clean.length; i += 1) {
    const ch = clean[i];
    const next = clean[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      currentRow.push(field.trim());
      field = '';
    } else if (ch === '\r' && next === '\n') {
      currentRow.push(field.trim());
      if (currentRow.some((c) => c !== '')) matrix.push(currentRow);
      currentRow = [];
      field = '';
      i += 1;
    } else if (ch === '\n' || ch === '\r') {
      currentRow.push(field.trim());
      if (currentRow.some((c) => c !== '')) matrix.push(currentRow);
      currentRow = [];
      field = '';
    } else {
      field += ch;
    }
  }

  currentRow.push(field.trim());
  if (currentRow.some((c) => c !== '')) matrix.push(currentRow);

  if (matrix.length === 0) {
    return { headers: [], rows: [] };
  }

  const headers = matrix[0].map((h, idx) => h || `column_${idx + 1}`);
  const rows: Array<Record<string, string>> = [];

  for (let r = 1; r < Math.min(matrix.length, MAX_IMPORT_ROWS + 1); r += 1) {
    const rowObj: Record<string, string> = {};
    for (let c = 0; c < headers.length; c += 1) {
      rowObj[headers[c]] = matrix[r][c] ?? '';
    }
    rows.push(rowObj);
  }

  return { headers, rows };
}

export async function parseSpreadsheetFile(input: {
  fileName: string;
  base64Content?: string;
  csvText?: string;
}): Promise<ParsedSpreadsheet> {
  const lowerName = input.fileName.toLowerCase();
  let headers: string[] = [];
  let rows: Array<Record<string, string>> = [];

  if (lowerName.endsWith('.xlsx')) {
    if (!input.base64Content) {
      throw new Error('Missing XLSX file content.');
    }
    const cleanB64 = input.base64Content.replace(/^data:[^;]+;base64,/i, '').trim();
    const buf = Buffer.from(cleanB64, 'base64');
    if (buf.length === 0 || buf.length > MAX_SPREADSHEET_BYTES) {
      throw new Error('XLSX file must be between 1 byte and 5 MB.');
    }
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer);
    const sheet = workbook.worksheets[0];
    if (!sheet) {
      throw new Error('Uploaded Excel workbook contains no sheets.');
    }

    const headerRow = sheet.getRow(1);
    const headerVals: string[] = [];
    headerRow.eachCell({ includeEmpty: true }, (cell, colNumber) => {
      headerVals[colNumber - 1] = String(cell.text ?? cell.value ?? '').trim() || `column_${colNumber}`;
    });
    headers = headerVals.filter(Boolean);

    const rowLimit = Math.min(sheet.rowCount, MAX_IMPORT_ROWS + 1);
    for (let r = 2; r <= rowLimit; r += 1) {
      const sheetRow = sheet.getRow(r);
      const record: Record<string, string> = {};
      let hasAnyValue = false;
      headers.forEach((h, idx) => {
        const val = String(sheetRow.getCell(idx + 1).text ?? sheetRow.getCell(idx + 1).value ?? '').trim();
        if (val) hasAnyValue = true;
        record[h] = val;
      });
      if (hasAnyValue) rows.push(record);
    }
  } else {
    const text = input.csvText
      ? input.csvText
      : input.base64Content
        ? Buffer.from(input.base64Content.replace(/^data:[^;]+;base64,/i, '').trim(), 'base64').toString('utf8')
        : '';
    if (!text.trim()) {
      throw new Error('CSV file is empty.');
    }
    if (Buffer.byteLength(text, 'utf8') > MAX_SPREADSHEET_BYTES) {
      throw new Error('CSV file exceeds 5 MB limit.');
    }
    const parsed = parseCsvString(text);
    headers = parsed.headers;
    rows = parsed.rows;
  }

  return {
    headers,
    rows,
    suggested_mapping: suggestColumnMapping(headers),
  };
}

function findMatchingHeader(headers: string[], candidates: string[]): string {
  const normalized = headers.map((h) => ({ raw: h, norm: h.toLowerCase().replace(/[^a-z0-9]/g, '') }));
  for (const cand of candidates) {
    const exact = normalized.find((h) => h.norm === cand);
    if (exact) return exact.raw;
  }
  for (const cand of candidates) {
    const partial = normalized.find((h) => h.norm.includes(cand));
    if (partial) return partial.raw;
  }
  return '';
}

export function suggestColumnMapping(headers: string[]): ColumnMapping {
  return {
    question_text: findMatchingHeader(headers, ['questiontext', 'question', 'prompt', 'stem']),
    option_a: findMatchingHeader(headers, ['optiona', 'opta', 'choicea', 'option1', 'a']),
    option_b: findMatchingHeader(headers, ['optionb', 'optb', 'choiceb', 'option2', 'b']),
    option_c: findMatchingHeader(headers, ['optionc', 'optc', 'choicec', 'option3', 'c']),
    option_d: findMatchingHeader(headers, ['optiond', 'optd', 'choiced', 'option4', 'd']),
    correct_option: findMatchingHeader(headers, ['correctoption', 'correctanswer', 'answerkey', 'correct', 'answer', 'key']),
    subject: findMatchingHeader(headers, ['subject', 'category', 'domain']),
    topic: findMatchingHeader(headers, ['topic', 'unit', 'chapter', 'subtopic']),
    difficulty: findMatchingHeader(headers, ['difficulty', 'level']),
    marks: findMatchingHeader(headers, ['marks', 'points', 'score']),
    negative_marks: findMatchingHeader(headers, ['negativemarks', 'negative', 'penalty']),
    explanation: findMatchingHeader(headers, ['explanation', 'rationale', 'solution', 'notes']),
  };
}

function normalizeForDuplicate(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

function parseCorrectOptionIndex(raw: string, options: [string, string, string, string]): number | null {
  const val = raw.trim().toUpperCase();
  if (!val) return null;
  if (val === 'A' || val === '1' || val === 'OPTION A' || val === 'OPT A') return 0;
  if (val === 'B' || val === '2' || val === 'OPTION B' || val === 'OPT B') return 1;
  if (val === 'C' || val === '3' || val === 'OPTION C' || val === 'OPT C') return 2;
  if (val === 'D' || val === '4' || val === 'OPTION D' || val === 'OPT D') return 3;
  // Also allow matching the option text directly
  const exactIdx = options.findIndex((opt) => opt.trim().toUpperCase() === val);
  return exactIdx >= 0 ? exactIdx : null;
}

function normalizeDifficulty(raw: string): QuestionDifficulty {
  const lower = raw.trim().toLowerCase();
  if (lower === 'easy') return 'Easy';
  if (lower === 'hard') return 'Hard';
  return 'Medium';
}

export function validateMappedSpreadsheetRows(input: {
  jobId: string;
  rows: Array<Record<string, string>>;
  mapping: ColumnMapping;
  existingQuestionTexts: string[];
  defaultSubject: string;
  defaultTopic: string;
}): ImportJobRow[] {
  const existingSet = new Set(input.existingQuestionTexts.map(normalizeForDuplicate));
  const seenInBatch = new Set<string>();

  return input.rows.slice(0, MAX_IMPORT_ROWS).map((record, idx) => {
    const get = (col: string) => (col ? String(record[col] ?? '').trim() : '');
    const question_text = get(input.mapping.question_text);
    const options: [string, string, string, string] = [
      get(input.mapping.option_a),
      get(input.mapping.option_b),
      get(input.mapping.option_c),
      get(input.mapping.option_d),
    ];
    const correctRaw = get(input.mapping.correct_option);
    const correct_index = parseCorrectOptionIndex(correctRaw, options);
    const subject = get(input.mapping.subject) || input.defaultSubject || 'Physical Education';
    const topic = get(input.mapping.topic) || input.defaultTopic || subject;
    const difficulty = normalizeDifficulty(get(input.mapping.difficulty));

    const marksRaw = get(input.mapping.marks);
    const marksParsed = marksRaw ? Number(marksRaw) : 1;
    const negRaw = get(input.mapping.negative_marks);
    const negParsed = negRaw ? Number(negRaw) : 0.25;
    const explanation = get(input.mapping.explanation);

    const validation_errors: string[] = [];
    const warnings: string[] = [];

    if (question_text.length < 6) {
      validation_errors.push('Question text is required (min 6 characters).');
    }
    if (options.some((o) => !o)) {
      validation_errors.push('All 4 options (A, B, C, D) must be provided.');
    } else if (new Set(options.map((o) => o.toLowerCase())).size < 4) {
      validation_errors.push('Duplicate option text found within the 4 options.');
    }
    if (correct_index === null) {
      validation_errors.push(`Invalid or missing correct_option ("${correctRaw || 'empty'}"). Use A, B, C, or D.`);
    }
    if (!Number.isFinite(marksParsed) || marksParsed <= 0) {
      validation_errors.push('Marks must be a positive number.');
    }
    if (!Number.isFinite(negParsed) || negParsed < 0) {
      validation_errors.push('Negative marks must be 0 or greater.');
    }
    if (!explanation) {
      warnings.push('Missing explanation — flagged for review.');
    }

    const normText = normalizeForDuplicate(question_text);
    const isDuplicate = Boolean(normText) && (existingSet.has(normText) || seenInBatch.has(normText));
    if (normText) seenInBatch.add(normText);

    let review_status: ImportJobRow['review_status'] = 'pending';
    if (validation_errors.length > 0) {
      review_status = 'error';
    } else if (isDuplicate) {
      review_status = 'duplicate';
      warnings.push('Duplicate of an existing question in the Question Bank or earlier row.');
    }

    return {
      row_id: crypto.randomUUID(),
      job_id: input.jobId,
      row_number: idx + 2, // 1-indexed spreadsheet row (row 1 is header)
      question_text,
      options,
      correct_index,
      subject,
      topic,
      difficulty,
      marks: Number.isFinite(marksParsed) && marksParsed > 0 ? marksParsed : 1,
      negative_marks: Number.isFinite(negParsed) && negParsed >= 0 ? negParsed : 0.25,
      explanation,
      validation_errors,
      warnings,
      confidence: null,
      review_status,
      approved_question_id: null,
    };
  });
}
