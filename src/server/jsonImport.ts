import type { QuestionDifficulty, QuestionType } from '../types/database.ts';

export interface NormalizedJsonQuestion {
  row_number: number;
  question_text: string;
  question_type: QuestionType;
  image_url: string | null;
  topic: string;
  difficulty: QuestionDifficulty;
  options: [string, string, string, string];
  correct_index: number;
  explanation: string;
  marks: number;
  negative_marks: number;
  section_name: string;
  is_active: boolean;
}

export interface NormalizedJsonImport {
  mode: 'new_test' | 'append_test' | 'bank_only';
  target_exam_id: string | null;
  exam: {
    exam_name: string;
    category_id: string;
    duration_minutes: number;
    instructions: string;
    is_published: boolean;
    default_marks: number;
    negative_marks: number;
    language: string;
  } | null;
  questions: NormalizedJsonQuestion[];
  errors: Array<{ row_number: number; message: string }>;
}

function joinBilingual(enRaw: unknown, hiRaw: unknown): string {
  const en = typeof enRaw === 'string' ? enRaw.trim() : '';
  const hi = typeof hiRaw === 'string' ? hiRaw.trim() : '';
  if (en && hi) return `${en} / ${hi}`;
  return en || hi;
}

function resolveTextField(raw: unknown, enFallback?: unknown, hiFallback?: unknown): string {
  if (typeof raw === 'string' && raw.trim()) return raw.trim();
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    const obj = raw as Record<string, unknown>;
    return joinBilingual(obj.en ?? obj.english, obj.hi ?? obj.hindi);
  }
  return joinBilingual(enFallback, hiFallback);
}

function resolveOptions(item: Record<string, unknown>): string[] {
  const enArr = Array.isArray(item.options_en) ? item.options_en : null;
  const hiArr = Array.isArray(item.options_hi) ? item.options_hi : null;
  if (enArr && enArr.length === 4) {
    return [0, 1, 2, 3].map((i) => joinBilingual(enArr[i], hiArr?.[i]));
  }

  if (Array.isArray(item.options)) {
    return item.options.slice(0, 4).map((o) => resolveTextField(o));
  }

  if (item.options && typeof item.options === 'object' && !Array.isArray(item.options)) {
    const opts = item.options as Record<string, unknown>;
    return [
      resolveTextField(opts.a ?? opts.A ?? opts['1']),
      resolveTextField(opts.b ?? opts.B ?? opts['2']),
      resolveTextField(opts.c ?? opts.C ?? opts['3']),
      resolveTextField(opts.d ?? opts.D ?? opts['4']),
    ];
  }

  return [
    resolveTextField(item.option_a ?? item.optionA, item.option_a_en, item.option_a_hi),
    resolveTextField(item.option_b ?? item.optionB, item.option_b_en, item.option_b_hi),
    resolveTextField(item.option_c ?? item.optionC, item.option_c_en, item.option_c_hi),
    resolveTextField(item.option_d ?? item.optionD, item.option_d_en, item.option_d_hi),
  ];
}

function resolveCorrectIndex(item: Record<string, unknown>): number | null {
  if (typeof item.correct_index === 'number' && Number.isInteger(item.correct_index)) {
    if (item.correct_index >= 0 && item.correct_index <= 3) return item.correct_index;
    if (item.correct_index >= 1 && item.correct_index <= 4) return item.correct_index - 1;
  }
  if (typeof item.correctIndex === 'number' && Number.isInteger(item.correctIndex)) {
    if (item.correctIndex >= 0 && item.correctIndex <= 3) return item.correctIndex;
    if (item.correctIndex >= 1 && item.correctIndex <= 4) return item.correctIndex - 1;
  }

  const rawAns = item.correct_option ?? item.correctOption ?? item.correct_answer ?? item.answer;
  if (typeof rawAns === 'number' && Number.isInteger(rawAns)) {
    if (rawAns >= 0 && rawAns <= 3) return rawAns;
    if (rawAns >= 1 && rawAns <= 4) return rawAns - 1;
  }
  if (typeof rawAns === 'string') {
    const clean = rawAns.trim().toUpperCase();
    if (clean === 'A' || clean === '0' || clean === 'OPTION A') return 0;
    if (clean === 'B' || clean === '1' || clean === 'OPTION B') return 1;
    if (clean === 'C' || clean === '2' || clean === 'OPTION C') return 2;
    if (clean === 'D' || clean === '3' || clean === 'OPTION D') return 3;
    if (clean === '4') return 3;
  }
  return null;
}

function normalizeDifficulty(raw: unknown): QuestionDifficulty {
  const s = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  if (s === 'easy') return 'Easy';
  if (s === 'hard') return 'Hard';
  return 'Medium';
}

export function normalizeJsonImportPayload(
  body: unknown,
  defaultCategoryId: string,
  fallbackMarks = 3,
  fallbackNegative = 1
): NormalizedJsonImport {
  if (!body || typeof body !== 'object') {
    throw new Error('JSON payload must be an object or array of questions.');
  }

  const root = Array.isArray(body)
    ? ({ questions: body } as Record<string, unknown>)
    : (body as Record<string, unknown>);

  const rawExamMeta =
    root.exam && typeof root.exam === 'object' && !Array.isArray(root.exam)
      ? (root.exam as Record<string, unknown>)
      : root;

  const explicitMode = root.mode;
  const targetExamId =
    typeof root.target_exam_id === 'string' && root.target_exam_id.trim()
      ? root.target_exam_id.trim()
      : null;

  const examNameCandidate =
    typeof rawExamMeta.exam_name === 'string'
      ? rawExamMeta.exam_name.trim()
      : typeof rawExamMeta.title === 'string'
        ? rawExamMeta.title.trim()
        : '';

  let mode: 'new_test' | 'append_test' | 'bank_only';
  if (explicitMode === 'bank_only' || explicitMode === 'append_test' || explicitMode === 'new_test') {
    mode = explicitMode;
  } else if (targetExamId) {
    mode = 'append_test';
  } else if (examNameCandidate) {
    mode = 'new_test';
  } else {
    mode = 'bank_only';
  }

  const defaultMarks =
    Number(rawExamMeta.default_marks ?? rawExamMeta.marks ?? fallbackMarks) > 0
      ? Number(rawExamMeta.default_marks ?? rawExamMeta.marks ?? fallbackMarks)
      : fallbackMarks;
  const defaultNegative =
    Number(rawExamMeta.negative_marks ?? fallbackNegative) >= 0
      ? Number(rawExamMeta.negative_marks ?? fallbackNegative)
      : fallbackNegative;
  const publishNow = Boolean(
    root.publish_now ?? rawExamMeta.is_published ?? rawExamMeta.published ?? true
  );

  let rawQuestions: unknown[] = [];
  if (Array.isArray(root.questions)) {
    rawQuestions = root.questions;
  } else if (Array.isArray(root.sections)) {
    for (const sec of root.sections) {
      if (sec && typeof sec === 'object' && Array.isArray((sec as Record<string, unknown>).questions)) {
        const secName =
          typeof (sec as Record<string, unknown>).section_name === 'string'
            ? String((sec as Record<string, unknown>).section_name)
            : typeof (sec as Record<string, unknown>).name === 'string'
              ? String((sec as Record<string, unknown>).name)
              : 'Section I';
        for (const q of (sec as Record<string, unknown>).questions as unknown[]) {
          if (q && typeof q === 'object') {
            rawQuestions.push({ section_name: secName, ...(q as Record<string, unknown>) });
          }
        }
      }
    }
  }

  if (rawQuestions.length === 0) {
    throw new Error('No questions found. Provide a "questions" array in the JSON file.');
  }

  const normalized: NormalizedJsonQuestion[] = [];
  const errors: Array<{ row_number: number; message: string }> = [];

  rawQuestions.forEach((rawItem, idx) => {
    const rowNum = idx + 1;
    if (!rawItem || typeof rawItem !== 'object' || Array.isArray(rawItem)) {
      errors.push({ row_number: rowNum, message: 'Question entry must be an object.' });
      return;
    }
    const item = rawItem as Record<string, unknown>;
    const questionText = resolveTextField(
      item.question_text ?? item.question ?? item.prompt,
      item.question_en ?? item.text_en,
      item.question_hi ?? item.text_hi
    );
    if (questionText.length < 4) {
      errors.push({ row_number: rowNum, message: 'Question text is missing or too short.' });
      return;
    }

    const opts = resolveOptions(item).map((o) => o.trim());
    if (opts.length !== 4 || opts.some((o) => !o)) {
      errors.push({ row_number: rowNum, message: 'Exactly 4 non-empty options are required.' });
      return;
    }

    const correctIdx = resolveCorrectIndex(item);
    if (correctIdx === null || correctIdx < 0 || correctIdx > 3) {
      errors.push({
        row_number: rowNum,
        message: 'Valid correct_index (0-3) or correct_option (A-D) is required.',
      });
      return;
    }

    const imageUrl =
      typeof item.image_url === 'string' && item.image_url.trim() ? item.image_url.trim() : null;
    const questionType: QuestionType =
      item.question_type === 'image-based' || imageUrl ? 'image-based' : 'MCQ';

    const marks = Number(item.marks ?? defaultMarks);
    const negMarks = Number(item.negative_marks ?? defaultNegative);
    const topic =
      typeof item.topic === 'string' && item.topic.trim()
        ? item.topic.trim()
        : typeof item.subject === 'string' && item.subject.trim()
          ? item.subject.trim()
          : 'Physical Education';
    const sectionName =
      typeof item.section_name === 'string' && item.section_name.trim()
        ? item.section_name.trim()
        : typeof item.section === 'string' && item.section.trim()
          ? item.section.trim()
          : `Section ${Math.floor(idx / 25) + 1}`;
    const explanation = resolveTextField(
      item.explanation ?? item.solution,
      item.explanation_en,
      item.explanation_hi
    );

    normalized.push({
      row_number: rowNum,
      question_text: questionText,
      question_type: questionType,
      image_url: imageUrl,
      topic,
      difficulty: normalizeDifficulty(item.difficulty),
      options: opts as [string, string, string, string],
      correct_index: correctIdx,
      explanation: explanation || 'Reference answer key verified.',
      marks: Number.isFinite(marks) && marks > 0 ? marks : defaultMarks,
      negative_marks: Number.isFinite(negMarks) && negMarks >= 0 ? negMarks : defaultNegative,
      section_name: sectionName,
      is_active: item.is_active !== false && publishNow,
    });
  });

  if (mode === 'new_test' && examNameCandidate.length < 3) {
    throw new Error('Test title (exam_name) must be at least 3 characters when creating a new mock test.');
  }
  if (mode === 'append_test' && !targetExamId) {
    throw new Error('Select an existing mock test when appending questions.');
  }

  return {
    mode,
    target_exam_id: mode === 'append_test' ? targetExamId : null,
    exam:
      mode === 'new_test'
        ? {
            exam_name: examNameCandidate,
            category_id:
              typeof rawExamMeta.category_id === 'string' && rawExamMeta.category_id.trim()
                ? rawExamMeta.category_id.trim()
                : defaultCategoryId,
            duration_minutes: Math.max(
              5,
              Math.min(300, Math.round(Number(rawExamMeta.duration_minutes ?? 120) || 120))
            ),
            instructions:
              typeof rawExamMeta.instructions === 'string' && rawExamMeta.instructions.trim()
                ? rawExamMeta.instructions.trim()
                : `Each question carries ${defaultMarks} mark(s). Negative marking: ${defaultNegative} per wrong answer.`,
            is_published: publishNow,
            default_marks: defaultMarks,
            negative_marks: defaultNegative,
            language:
              typeof rawExamMeta.language === 'string' && rawExamMeta.language.trim()
                ? rawExamMeta.language.trim()
                : 'English & Hindi',
          }
        : null,
    questions: normalized,
    errors,
  };
}
