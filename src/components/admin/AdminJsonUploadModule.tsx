import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  FileJson,
  Upload,
} from 'lucide-react';
import { adminApi, type AdminTestSeriesItem, type JsonImportResponse } from '../../lib/adminApi.ts';
import type { JsonImportHistoryItem } from '../../types/admin.ts';
import type { ExamCategory } from '../../types/database.ts';
import { AdminFolderPicker } from './AdminFolderPicker.tsx';

interface AdminJsonUploadModuleProps {
  categories: ExamCategory[];
  onCatalogChanged: () => void;
  onNotify: (msg: string) => void;
}

interface ParsedPreviewQuestion {
  row_number: number;
  question_text: string;
  options: [string, string, string, string];
  correct_index: number;
  topic: string;
  difficulty: string;
  section_name: string;
  explanation: string;
}

interface ParsedPreviewState {
  fileName: string;
  rawPayload: unknown;
  detectedExamName: string;
  detectedDuration: number | null;
  detectedMarks: number | null;
  detectedNegative: number | null;
  detectedLanguage: string;
  questions: ParsedPreviewQuestion[];
  errors: Array<{ row_number: number; message: string }>;
  parseError: string | null;
}

const SAMPLE_MOCK_TEST_JSON = {
  exam_name: 'UP TGT Physical Education Mock Test (Bilingual)',
  duration_minutes: 120,
  default_marks: 3,
  negative_marks: 1,
  language: 'English & Hindi',
  instructions:
    'UP TGT Pattern: Each question carries +3 marks. 1 mark (-1) will be deducted for each incorrect answer.',
  questions: [
    {
      question_en: 'Which bone is the longest and strongest bone in the human body?',
      question_hi: 'मानव शरीर की सबसे लंबी और सबसे मजबूत हड्डी कौन सी है?',
      options_en: ['Tibia', 'Femur', 'Humerus', 'Fibula'],
      options_hi: ['टिबिया', 'फीमर', 'ह्यूमरस', 'फिबुला'],
      correct_option: 'B',
      topic: 'Anatomy',
      difficulty: 'Easy',
      section_name: 'Anatomy & Physiology',
      explanation: 'The femur (thigh bone) is the longest and strongest bone in the human skeleton.',
    },
    {
      question_en: 'Cooper 12-minute run/walk test is primarily used to measure:',
      question_hi: 'कूपर 12-मिनट रन/वॉक टेस्ट मुख्य रूप से किसे मापने के लिए उपयोग किया जाता है?',
      options_en: ['Muscular power', 'Cardiorespiratory endurance', 'Agility', 'Reaction time'],
      options_hi: ['मांसपेशीय शक्ति', 'हृदय-श्वसन सहनशक्ति', 'चपलता', 'प्रतिक्रिया समय'],
      correct_index: 1,
      topic: 'Test & Measurement',
      difficulty: 'Medium',
      section_name: 'Test & Measurement',
      explanation: 'Dr. Kenneth Cooper designed the 12-minute run test to estimate VO2 max and aerobic fitness.',
    },
  ],
};

const SAMPLE_QUESTIONS_ARRAY_JSON = [
  {
    question_text: 'Who is known as the Father of Modern Olympic Games? / आधुनिक ओलंपिक खेलों के जनक किसे कहा जाता है?',
    options: [
      'Pierre de Coubertin / पियरे डी कूबर्टिन',
      'Demetrius Vikelas / डेमेट्रियस विकेलस',
      'Juan Antonio Samaranch / जुआन एंटोनियो समरंच',
      'Thomas Bach / थॉमस बाख',
    ],
    correct_index: 0,
    topic: 'History of Physical Education',
    difficulty: 'Easy',
    explanation: 'Baron Pierre de Coubertin founded the IOC in 1894 and revived the modern Olympic Games in 1896.',
  },
  {
    question_en: 'Newton’s Second Law of Motion states that acceleration is proportional to:',
    question_hi: 'न्यूटन के गति के दूसरे नियम के अनुसार त्वरण किसके समानुपाती होता है?',
    options_en: ['Net force applied', 'Body volume', 'Friction coefficient', 'Air density'],
    options_hi: ['लगाया गया शुद्ध बल', 'शरीर का आयतन', 'घर्षण गुणांक', 'वायु घनत्व'],
    correct_option: 'A',
    topic: 'Biomechanics',
    difficulty: 'Medium',
    explanation: 'F = ma; acceleration is directly proportional to net force and inversely proportional to mass.',
  },
];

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

function resolveOptionsClient(item: Record<string, unknown>): string[] {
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

function resolveCorrectIdxClient(item: Record<string, unknown>): number | null {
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
    if (clean === 'D' || clean === '3' || clean === 'OPTION D' || clean === '4') return 3;
  }
  return null;
}

function parseJsonPreview(rawText: string, fileName: string): ParsedPreviewState {
  try {
    const parsed = JSON.parse(rawText) as unknown;
    if (!parsed || typeof parsed !== 'object') {
      return {
        fileName,
        rawPayload: null,
        detectedExamName: '',
        detectedDuration: null,
        detectedMarks: null,
        detectedNegative: null,
        detectedLanguage: 'English & Hindi',
        questions: [],
        errors: [],
        parseError: 'JSON must be a test object or an array of question objects.',
      };
    }

    const root = Array.isArray(parsed)
      ? ({ questions: parsed } as Record<string, unknown>)
      : (parsed as Record<string, unknown>);
    const meta =
      root.exam && typeof root.exam === 'object' && !Array.isArray(root.exam)
        ? (root.exam as Record<string, unknown>)
        : root;

    const detectedExamName =
      typeof meta.exam_name === 'string'
        ? meta.exam_name.trim()
        : typeof meta.title === 'string'
          ? meta.title.trim()
          : '';
    const detectedDuration =
      Number(meta.duration_minutes) > 0 ? Number(meta.duration_minutes) : null;
    const detectedMarks =
      Number(meta.default_marks ?? meta.marks) > 0 ? Number(meta.default_marks ?? meta.marks) : null;
    const detectedNegative =
      meta.negative_marks !== undefined && Number(meta.negative_marks) >= 0
        ? Number(meta.negative_marks)
        : null;
    const detectedLanguage =
      typeof meta.language === 'string' && meta.language.trim() ? meta.language.trim() : 'English & Hindi';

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
      return {
        fileName,
        rawPayload: parsed,
        detectedExamName,
        detectedDuration,
        detectedMarks,
        detectedNegative,
        detectedLanguage,
        questions: [],
        errors: [],
        parseError: 'No questions array found in this JSON file.',
      };
    }

    const questions: ParsedPreviewQuestion[] = [];
    const errors: Array<{ row_number: number; message: string }> = [];

    rawQuestions.forEach((entry, idx) => {
      const rowNum = idx + 1;
      if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
        errors.push({ row_number: rowNum, message: 'Question entry must be an object.' });
        return;
      }
      const item = entry as Record<string, unknown>;
      const questionText = resolveTextField(
        item.question_text ?? item.question ?? item.prompt,
        item.question_en ?? item.text_en,
        item.question_hi ?? item.text_hi
      );
      if (questionText.length < 4) {
        errors.push({ row_number: rowNum, message: 'Missing question text.' });
        return;
      }
      const opts = resolveOptionsClient(item).map((o) => o.trim());
      if (opts.length !== 4 || opts.some((o) => !o)) {
        errors.push({ row_number: rowNum, message: 'Requires 4 non-empty options.' });
        return;
      }
      const correctIdx = resolveCorrectIdxClient(item);
      if (correctIdx === null || correctIdx < 0 || correctIdx > 3) {
        errors.push({ row_number: rowNum, message: 'Missing valid correct_index (0-3) or correct_option (A-D).' });
        return;
      }

      questions.push({
        row_number: rowNum,
        question_text: questionText,
        options: opts as [string, string, string, string],
        correct_index: correctIdx,
        topic:
          typeof item.topic === 'string' && item.topic.trim()
            ? item.topic.trim()
            : typeof item.subject === 'string' && item.subject.trim()
              ? item.subject.trim()
              : 'Physical Education',
        difficulty: typeof item.difficulty === 'string' && item.difficulty.trim() ? item.difficulty.trim() : 'Medium',
        section_name:
          typeof item.section_name === 'string' && item.section_name.trim()
            ? item.section_name.trim()
            : `Section ${Math.floor(idx / 25) + 1}`,
        explanation: resolveTextField(item.explanation ?? item.solution, item.explanation_en, item.explanation_hi),
      });
    });

    return {
      fileName,
      rawPayload: parsed,
      detectedExamName,
      detectedDuration,
      detectedMarks,
      detectedNegative,
      detectedLanguage,
      questions,
      errors,
      parseError: null,
    };
  } catch (err) {
    return {
      fileName,
      rawPayload: null,
      detectedExamName: '',
      detectedDuration: null,
      detectedMarks: null,
      detectedNegative: null,
      detectedLanguage: 'English & Hindi',
      questions: [],
      errors: [],
      parseError: err instanceof Error ? err.message : 'Invalid JSON syntax.',
    };
  }
}

function downloadJsonTemplate(filename: string, data: unknown) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function AdminJsonUploadModule({
  categories,
  onCatalogChanged,
  onNotify,
}: AdminJsonUploadModuleProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = useState(false);
  const [rawJsonText, setRawJsonText] = useState('');
  const [fileName, setFileName] = useState('questions.json');
  const [showSchemaGuide, setShowSchemaGuide] = useState(false);

  const categoryById = useMemo(
    () => new Map(categories.map((c) => [c.category_id, c])),
    [categories]
  );

  const formatCategoryLabel = useCallback(
    (cat: ExamCategory) => {
      const parts: string[] = [];
      const visited = new Set<string>();
      let cur: ExamCategory | undefined = cat;
      while (cur && !visited.has(cur.category_id)) {
        visited.add(cur.category_id);
        parts.unshift(cur.category_name);
        cur = cur.parent_category_id ? categoryById.get(cur.parent_category_id) : undefined;
      }
      return parts.join(' › ');
    },
    [categoryById]
  );

  const preferredCategoryId = useMemo(() => {
    const topicWise = categories.find((c) => c.category_name.toLowerCase().includes('topic wise'));
    const fullMock = categories.find((c) => c.category_name.toLowerCase().includes('full mock'));
    const firstSub = categories.find((c) => Boolean(c.parent_category_id));
    const upTgt = categories.find((c) => c.category_name.toLowerCase().includes('up tgt'));
    return (
      topicWise?.category_id ??
      fullMock?.category_id ??
      firstSub?.category_id ??
      upTgt?.category_id ??
      categories[0]?.category_id ??
      ''
    );
  }, [categories]);

  const [mode, setMode] = useState<'new_test' | 'append_test' | 'bank_only'>('new_test');
  const [examName, setExamName] = useState('');
  const [categoryId, setCategoryId] = useState(preferredCategoryId);
  const [durationMinutes, setDurationMinutes] = useState(120);
  const [defaultMarks, setDefaultMarks] = useState(3);
  const [negativeMarks, setNegativeMarks] = useState(1);
  const [language, setLanguage] = useState('English & Hindi');
  const [targetExamId, setTargetExamId] = useState('');
  const [publishNow, setPublishNow] = useState(true);
  const [isPaid, setIsPaid] = useState(false);
  const [priceInr, setPriceInr] = useState(21);
  const [mrpInr, setMrpInr] = useState(99);

  const [existingTests, setExistingTests] = useState<AdminTestSeriesItem[]>([]);
  const [history, setHistory] = useState<JsonImportHistoryItem[]>([]);
  const [uploading, setUploading] = useState(false);
  const [lastResult, setLastResult] = useState<JsonImportResponse | null>(null);

  const loadMeta = useCallback(async () => {
    try {
      const [testsRes, histRes] = await Promise.all([
        adminApi.listTestSeries(),
        adminApi.getJsonImportHistory(),
      ]);
      setExistingTests(testsRes.tests);
      setHistory(histRes.imports);
      if (!targetExamId && testsRes.tests[0]) {
        setTargetExamId(testsRes.tests[0].exam_id);
      }
    } catch {
      // Non-fatal while page initializes
    }
  }, [targetExamId]);

  useEffect(() => {
    void loadMeta();
  }, [loadMeta]);

  useEffect(() => {
    if (!categoryId && preferredCategoryId) {
      setCategoryId(preferredCategoryId);
    }
  }, [preferredCategoryId, categoryId]);

  const preview = useMemo(() => {
    if (!rawJsonText.trim()) return null;
    return parseJsonPreview(rawJsonText, fileName);
  }, [rawJsonText, fileName]);

  const applyLoadedJson = useCallback((text: string, name: string) => {
    setRawJsonText(text);
    setFileName(name);
    setLastResult(null);
    const parsed = parseJsonPreview(text, name);
    if (parsed.detectedExamName) {
      setExamName(parsed.detectedExamName);
      setMode('new_test');
    } else if (!parsed.parseError && parsed.questions.length > 0 && Array.isArray(parsed.rawPayload)) {
      // Keep current mode or suggest filename-based title
      setExamName((prev) => prev || name.replace(/\.json$/i, '').replace(/[_-]+/g, ' '));
    }
    if (parsed.detectedDuration) setDurationMinutes(parsed.detectedDuration);
    if (parsed.detectedMarks) setDefaultMarks(parsed.detectedMarks);
    if (parsed.detectedNegative !== null) setNegativeMarks(parsed.detectedNegative);
    if (parsed.detectedLanguage) setLanguage(parsed.detectedLanguage);
  }, []);

  async function handleFileSelected(file: File | undefined) {
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.json') && file.type !== 'application/json') {
      onNotify('Please select a valid .json file.');
      return;
    }
    const text = await file.text();
    applyLoadedJson(text, file.name);
  }

  function handleFileInput(e: ChangeEvent<HTMLInputElement>) {
    void handleFileSelected(e.target.files?.[0]);
    e.target.value = '';
  }

  function handleDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setDragging(false);
    void handleFileSelected(e.dataTransfer.files?.[0]);
  }

  async function handleCommitImport() {
    if (!preview || preview.parseError || preview.questions.length === 0) {
      onNotify('Provide valid JSON with at least 1 question before importing.');
      return;
    }
    if (mode === 'new_test' && examName.trim().length < 3) {
      onNotify('Enter a mock test title (at least 3 characters).');
      return;
    }
    if (mode === 'append_test' && !targetExamId) {
      onNotify('Select an existing mock test to append questions to.');
      return;
    }

    setUploading(true);
    try {
      const rootPayload = Array.isArray(preview.rawPayload)
        ? { questions: preview.rawPayload }
        : ({ ...(preview.rawPayload as Record<string, unknown>) });

      const requestPayload: Record<string, unknown> = {
        ...rootPayload,
        file_name: fileName,
        mode,
        publish_now: publishNow,
        default_marks: Number(defaultMarks) > 0 ? Number(defaultMarks) : 3,
        negative_marks: Number(negativeMarks) >= 0 ? Number(negativeMarks) : 1,
        language,
      };

      if (mode === 'new_test') {
        requestPayload.exam_name = examName.trim();
        requestPayload.category_id = categoryId || preferredCategoryId;
        requestPayload.duration_minutes = Math.max(5, Math.min(300, Number(durationMinutes) || 120));
        requestPayload.is_paid = isPaid;
        requestPayload.price_inr = isPaid ? Math.max(1, Math.round(Number(priceInr) || 21)) : 0;
        requestPayload.mrp_inr = isPaid ? Math.max(1, Math.round(Number(mrpInr) || 99)) : 0;
      } else if (mode === 'append_test') {
        requestPayload.target_exam_id = targetExamId;
      }

      const res = await adminApi.importJsonPaper(requestPayload);
      setLastResult(res);
      onNotify(
        res.exam
          ? `Imported ${res.imported_count} questions into "${res.exam.exam_name}"`
          : `Imported ${res.imported_count} questions into Question Bank`
      );
      await loadMeta();
      onCatalogChanged();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'JSON import failed.');
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="min-w-0 space-y-4 sm:space-y-6">
      {/* Top Upload Card */}
      <div className="min-w-0 rounded-xl border border-[#E5E7EB] bg-white p-4 sm:p-6">
        <div className="flex flex-col justify-between gap-3.5 border-b border-[#EAECEF] pb-4 sm:flex-row sm:items-center sm:gap-4 sm:pb-5">
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-[#1A1D3D] sm:text-lg">Upload Questions via JSON</h2>
            <p className="mt-1 text-xs text-[#5F6368]">
              Upload a full mock test or an array of MCQs (English or bilingual EN / HI). Validated and saved directly to Supabase.
            </p>
          </div>
          <div className="grid w-full grid-cols-1 gap-2 sm:flex sm:w-auto sm:flex-wrap sm:items-center sm:shrink-0">
            <button
              type="button"
              onClick={() => downloadJsonTemplate('pe-mock-test-template.json', SAMPLE_MOCK_TEST_JSON)}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-white px-3.5 py-2 text-xs font-semibold text-[#1A1D3D] hover:bg-[#FDF2FA] hover:border-[#F3D1EC] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5 text-[#8A1C7C]" />
              Mock Test Template
            </button>
            <button
              type="button"
              onClick={() => downloadJsonTemplate('pe-questions-array-template.json', SAMPLE_QUESTIONS_ARRAY_JSON)}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-white px-3.5 py-2 text-xs font-semibold text-[#1A1D3D] hover:bg-[#FDF2FA] hover:border-[#F3D1EC] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5 text-[#8A1C7C]" />
              Questions Array Template
            </button>
          </div>
        </div>

        {/* File Dropzone + Paste Area */}
        <div className="mt-4 grid gap-4 sm:mt-5 sm:gap-5 lg:grid-cols-12">
          <div className="min-w-0 lg:col-span-5 space-y-3">
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') fileInputRef.current?.click();
              }}
              className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed p-5 text-center transition sm:p-7 ${
                dragging
                  ? 'border-[#8A1C7C] bg-[#FDF2FA]'
                  : 'border-[#D1D5DB] bg-[#F7F8FC] hover:border-[#8A1C7C]'
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                onChange={handleFileInput}
                className="hidden"
              />
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#FDF2FA] text-[#8A1C7C]">
                <FileJson className="h-5 w-5" />
              </div>
              <div className="mt-3 max-w-full truncate text-sm font-semibold text-[#1A1D3D]">
                {rawJsonText ? fileName : 'Drop your .json file here'}
              </div>
              <p className="mt-1 text-xs text-[#5F6368]">
                or click to browse from your device
              </p>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  applyLoadedJson(JSON.stringify(SAMPLE_MOCK_TEST_JSON, null, 2), 'sample-bilingual-mock.json');
                }}
                className="mt-3 text-xs font-semibold text-[#8A1C7C] hover:underline cursor-pointer"
              >
                Load sample 2-question JSON to test
              </button>
            </div>

            <div>
              <button
                type="button"
                onClick={() => setShowSchemaGuide((prev) => !prev)}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#5F6368] hover:text-[#111318] cursor-pointer"
              >
                {showSchemaGuide ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                Supported JSON formats &amp; fields
              </button>
              {showSchemaGuide && (
                <div className="mt-2 rounded-lg border border-[#E5E7EB] bg-[#F8F9FA] p-3 text-xs text-[#4B5563] space-y-1.5 leading-relaxed">
                  <div>
                    <strong>Test wrapper:</strong> <code>exam_name</code>, <code>duration_minutes</code>, <code>default_marks</code>, <code>negative_marks</code>, <code>questions: [...]</code>
                  </div>
                  <div>
                    <strong>Question text:</strong> <code>question_text</code> or bilingual <code>question_en</code> + <code>question_hi</code>
                  </div>
                  <div>
                    <strong>Options (4):</strong> <code>options: [...]</code> or <code>options_en</code> + <code>options_hi</code> or <code>option_a..d</code>
                  </div>
                  <div>
                    <strong>Answer key:</strong> <code>correct_index</code> (0-3) or <code>correct_option</code> (&quot;A&quot;-&quot;D&quot;)
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="lg:col-span-7 flex flex-col">
            <div className="mb-1.5 flex items-center justify-between">
              <label htmlFor="raw-json-input" className="text-xs font-medium text-[#4B5563]">
                JSON Content (edit or paste directly)
              </label>
              {rawJsonText && (
                <button
                  type="button"
                  onClick={() => {
                    setRawJsonText('');
                    setLastResult(null);
                  }}
                  className="text-xs font-medium text-[#5F6368] hover:text-[#B91C1C] cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>
            <textarea
              id="raw-json-input"
              rows={9}
              value={rawJsonText}
              onChange={(e) => {
                setRawJsonText(e.target.value);
                setLastResult(null);
              }}
              placeholder='Paste JSON here, e.g. { "exam_name": "KVS PE Mock 1", "duration_minutes": 120, "questions": [ ... ] }'
              className="w-full flex-1 rounded-xl border border-[#E5E7EB] bg-[#F7F8FC] p-3 font-mono text-xs text-[#1A1D3D] outline-none focus:border-[#8A1C7C] focus:bg-white"
            />
          </div>
        </div>

        {/* Configuration Bar */}
        <div className="mt-5 border-t border-[#EAECEF] pt-5 space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
            <div className="flex w-full items-center gap-1 overflow-x-auto no-scrollbar rounded-lg border border-[#E5E7EB] bg-[#F8F9FA] p-1 sm:inline-flex sm:w-auto">
              {(
                [
                  { id: 'new_test', label: 'Create New Mock Test' },
                  { id: 'append_test', label: 'Add to Existing Test' },
                  { id: 'bank_only', label: 'Question Bank Only' },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setMode(m.id)}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition whitespace-nowrap shrink-0 cursor-pointer ${
                    mode === m.id
                      ? 'bg-white text-[#111318] shadow-xs'
                      : 'text-[#5F6368] hover:text-[#111318]'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            <label className="inline-flex items-center gap-2 text-xs font-medium text-[#111318] cursor-pointer">
              <input
                type="checkbox"
                checked={publishNow}
                onChange={(e) => setPublishNow(e.target.checked)}
              />
              <span>
                {mode === 'bank_only' ? 'Approve questions immediately' : 'Publish test immediately to students'}
              </span>
            </label>
          </div>

          {mode === 'new_test' && (
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-12">
              <label className="col-span-2 block text-xs font-medium text-[#4B5563] lg:col-span-3">
                Mock Test Title
                <input
                  type="text"
                  value={examName}
                  onChange={(e) => setExamName(e.target.value)}
                  placeholder="e.g., DSSSB TGT PE Full Mock 02"
                  className="mt-1 w-full rounded-lg border border-[#E5E7EB] bg-white px-3 py-2 text-xs text-[#1A1D3D] outline-none focus:border-[#8A1C7C]"
                />
              </label>
              <div className="col-span-2 block text-xs font-medium text-[#4B5563] lg:col-span-4">
                <span>Folder / Category</span>
                <AdminFolderPicker
                  categories={categories}
                  value={categoryId}
                  onChange={setCategoryId}
                  compact
                  className="mt-1"
                  ariaLabel="Target exam folder for JSON upload"
                />
              </div>
              <label className="block text-xs font-medium text-[#4B5563] lg:col-span-2">
                Duration (min)
                <input
                  type="number"
                  min={5}
                  max={300}
                  value={durationMinutes}
                  onChange={(e) => setDurationMinutes(Number(e.target.value))}
                  className="mt-1 w-full rounded-lg border border-[#E5E7EB] bg-white px-3 py-2 text-xs text-[#111318] tabular-nums"
                />
              </label>
              <label className="block text-xs font-medium text-[#4B5563] lg:col-span-1">
                Marks / Q
                <input
                  type="number"
                  step="0.25"
                  min="0.25"
                  value={defaultMarks}
                  onChange={(e) => setDefaultMarks(Number(e.target.value))}
                  className="mt-1 w-full rounded-lg border border-[#E5E7EB] bg-white px-3 py-2 text-xs text-[#111318] tabular-nums"
                />
              </label>
              <label className="col-span-2 block text-xs font-medium text-[#4B5563] sm:col-span-1 lg:col-span-2">
                Negative Marks
                <input
                  type="number"
                  step="0.25"
                  min="0"
                  value={negativeMarks}
                  onChange={(e) => setNegativeMarks(Number(e.target.value))}
                  className="mt-1 w-full rounded-lg border border-[#E5E7EB] bg-white px-3 py-2 text-xs text-[#111318] tabular-nums"
                />
              </label>

              <div className="col-span-2 lg:col-span-12 flex flex-col gap-3 rounded-lg border border-[#F3D1EC] bg-[#FDF2FA]/50 px-3.5 py-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:gap-4">
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#8A1C7C] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isPaid}
                    onChange={(e) => setIsPaid(e.target.checked)}
                  />
                  Mark as Paid Mock Test
                </label>
                {isPaid && (
                  <div className="grid grid-cols-2 gap-2.5 sm:flex sm:items-center sm:gap-4">
                    <label className="flex flex-col gap-1 text-xs font-medium text-[#374151] sm:flex-row sm:items-center sm:gap-1.5">
                      <span>Selling Price (₹)</span>
                      <input
                        type="number"
                        min={1}
                        max={100000}
                        value={priceInr}
                        onChange={(e) => setPriceInr(Number(e.target.value))}
                        className="w-full rounded-md border border-[#D1D5DB] bg-white px-2 py-1 text-xs tabular-nums sm:w-20"
                      />
                    </label>
                    <label className="flex flex-col gap-1 text-xs font-medium text-[#374151] sm:flex-row sm:items-center sm:gap-1.5">
                      <span>MRP (₹)</span>
                      <input
                        type="number"
                        min={1}
                        max={200000}
                        value={mrpInr}
                        onChange={(e) => setMrpInr(Number(e.target.value))}
                        className="w-full rounded-md border border-[#D1D5DB] bg-white px-2 py-1 text-xs tabular-nums sm:w-20"
                      />
                    </label>
                  </div>
                )}
              </div>
            </div>
          )}

          {mode === 'append_test' && (
            <div className="grid gap-3 sm:grid-cols-3">
              <label className="block text-xs font-medium text-[#4B5563] sm:col-span-2">
                Select Existing Mock Test
                <select
                  value={targetExamId}
                  onChange={(e) => setTargetExamId(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#E5E7EB] bg-white px-3 py-2 text-xs text-[#111318]"
                >
                  {existingTests.length === 0 ? (
                    <option value="">No existing tests found</option>
                  ) : (
                    existingTests.map((t) => (
                      <option key={t.exam_id} value={t.exam_id}>
                        {t.exam_name} ({t.question_count} Qs · {t.meta.status})
                      </option>
                    ))
                  )}
                </select>
              </label>
              <label className="block text-xs font-medium text-[#4B5563]">
                Language Label
                <input
                  type="text"
                  value={language}
                  onChange={(e) => setLanguage(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#E5E7EB] bg-white px-3 py-2 text-xs text-[#111318]"
                />
              </label>
            </div>
          )}
        </div>

        {/* Validation Preview & Action Row */}
        {preview && (
          <div className="mt-5 border-t border-[#EAECEF] pt-5 space-y-4">
            {preview.parseError ? (
              <div className="flex items-start gap-2.5 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-xs text-[#B91C1C]">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <div>
                  <strong>Parse Error:</strong> {preview.parseError}
                </div>
              </div>
            ) : (
              <>
                <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#4B5563] tabular-nums">
                    <span>
                      Valid: <strong className="text-[#15803D]">{preview.questions.length}</strong>
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      Skipped:{' '}
                      <strong className={preview.errors.length > 0 ? 'text-[#B45309]' : 'text-[#111318]'}>
                        {preview.errors.length}
                      </strong>
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>Total marks: {(preview.questions.length * defaultMarks).toFixed(2)}</span>
                  </div>

                  <button
                    type="button"
                    disabled={uploading || preview.questions.length === 0}
                    onClick={() => void handleCommitImport()}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#8A1C7C] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#6E1463] disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer sm:w-auto"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    {uploading
                      ? 'Importing…'
                      : mode === 'new_test'
                        ? `Import & Create Test (${preview.questions.length} Qs)`
                        : mode === 'append_test'
                          ? `Append ${preview.questions.length} Qs to Test`
                          : `Import ${preview.questions.length} Qs to Bank`}
                  </button>
                </div>

                {preview.errors.length > 0 && (
                  <div className="rounded-lg border border-[#FDE68A] bg-[#FFFBEB] px-3.5 py-2.5 text-xs text-[#92400E] [overflow-wrap:anywhere]">
                    <strong>Validation warnings ({preview.errors.length}):</strong>{' '}
                    {preview.errors
                      .slice(0, 4)
                      .map((e) => `Item #${e.row_number}: ${e.message}`)
                      .join(' · ')}
                  </div>
                )}

                {preview.questions.length > 0 && (
                  <>
                    {/* Mobile preview cards */}
                    <div className="divide-y divide-[#EAECEF] rounded-lg border border-[#E5E7EB] sm:hidden">
                      {preview.questions.slice(0, 8).map((q) => (
                        <div key={q.row_number} className="p-3 space-y-1.5">
                          <div className="flex items-center justify-between gap-2 text-[11px]">
                            <span className="font-mono font-semibold text-[#5F6368]">#{q.row_number} · {q.topic}</span>
                            <span className="rounded bg-[#ECFDF3] px-1.5 py-0.5 font-semibold text-[#15803D]">
                              Ans: {String.fromCharCode(65 + q.correct_index)}
                            </span>
                          </div>
                          <div className="line-clamp-2 text-xs font-medium text-[#111318]">
                            {q.question_text}
                          </div>
                          <div className="text-[11px] text-[#5F6368]">{q.section_name}</div>
                        </div>
                      ))}
                      {preview.questions.length > 8 && (
                        <div className="bg-[#F8F9FA] px-3 py-2 text-[11px] text-[#5F6368] tabular-nums">
                          Showing first 8 of {preview.questions.length} parsed questions.
                        </div>
                      )}
                    </div>

                    {/* Desktop preview table */}
                    <div className="hidden overflow-x-auto rounded-lg border border-[#E5E7EB] sm:block">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-[#F8F9FA] text-[11px] font-semibold uppercase tracking-wide text-[#5F6368] border-b border-[#E5E7EB]">
                          <tr>
                            <th className="px-3 py-2">#</th>
                            <th className="px-3 py-2">Question Preview</th>
                            <th className="px-3 py-2">Topic</th>
                            <th className="px-3 py-2">Answer</th>
                            <th className="px-3 py-2">Section</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#EAECEF]">
                          {preview.questions.slice(0, 8).map((q) => (
                            <tr key={q.row_number} className="hover:bg-[#F8F9FA]">
                              <td className="px-3 py-2 font-mono tabular-nums text-[#5F6368]">
                                {q.row_number}
                              </td>
                              <td className="px-3 py-2 max-w-md truncate font-medium text-[#111318]">
                                {q.question_text}
                              </td>
                              <td className="px-3 py-2 text-[#4B5563]">{q.topic}</td>
                              <td className="px-3 py-2 font-semibold text-[#15803D]">
                                {String.fromCharCode(65 + q.correct_index)}
                              </td>
                              <td className="px-3 py-2 text-[#5F6368]">{q.section_name}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                      {preview.questions.length > 8 && (
                        <div className="border-t border-[#EAECEF] bg-[#F8F9FA] px-3 py-2 text-[11px] text-[#5F6368] tabular-nums">
                          Showing first 8 of {preview.questions.length} parsed questions.
                        </div>
                      )}
                    </div>
                  </>
                )}
              </>
            )}
          </div>
        )}

        {lastResult && (
          <div className="mt-4 flex items-center gap-2.5 rounded-lg border border-[#BBF7D0] bg-[#ECFDF3] px-4 py-3 text-xs font-medium text-[#15803D]">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>
              Successfully imported <strong>{lastResult.imported_count}</strong> questions
              {lastResult.exam ? ` into "${lastResult.exam.exam_name}"` : ' into the Question Bank'}
              {lastResult.skipped_count > 0 ? ` (${lastResult.skipped_count} invalid entries skipped).` : '.'}
            </span>
          </div>
        )}
      </div>

      {/* Recent JSON Upload History */}
      <div className="min-w-0 rounded-xl border border-[#E5E7EB] bg-white p-4 sm:p-6">
        <h3 className="text-sm font-semibold text-[#1A1D3D] sm:text-base">Recent JSON Uploads</h3>
        <p className="mt-0.5 text-xs text-[#5F6368]">
          Audit log of recent bulk JSON imports into your Supabase database.
        </p>

        {/* Mobile upload history cards */}
        <div className="mt-3 divide-y divide-[#EAECEF] sm:hidden">
          {history.length === 0 ? (
            <div className="py-6 text-center text-xs text-[#5F6368]">
              No JSON files uploaded yet.
            </div>
          ) : (
            history.map((item) => (
              <div key={item.import_id} className="flex items-start justify-between gap-2.5 py-2.5">
                <div className="min-w-0 flex-1">
                  <div className="truncate text-xs font-semibold text-[#111318]">{item.file_name}</div>
                  <div className="truncate text-[11px] text-[#4B5563]">
                    {item.exam_name || (item.mode === 'bank_only' ? 'Question Bank' : 'Mock Test')}
                  </div>
                  <div className="mt-0.5 text-[10.5px] tabular-nums text-[#5F6368]">
                    {new Date(item.created_at).toLocaleString()}
                  </div>
                </div>
                <div className="shrink-0 text-right">
                  <div className="font-mono text-xs font-semibold tabular-nums text-[#111318]">
                    {item.imported_count} Qs
                  </div>
                  <span className="mt-0.5 inline-block text-[10.5px] font-semibold text-[#15803D]">
                    {item.published ? 'Published' : 'Draft'}
                  </span>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Desktop upload history table */}
        <div className="mt-4 hidden overflow-x-auto sm:block">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#E5E7EB] text-[11px] font-semibold uppercase tracking-wide text-[#5F6368]">
              <tr>
                <th className="py-2.5 pr-4">File</th>
                <th className="py-2.5 pr-4">Target</th>
                <th className="py-2.5 pr-4 text-right">Imported</th>
                <th className="py-2.5 pr-4">Status</th>
                <th className="py-2.5 text-right">Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EAECEF]">
              {history.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-6 text-center text-[#5F6368]">
                    No JSON files uploaded yet.
                  </td>
                </tr>
              ) : (
                history.map((item) => (
                  <tr key={item.import_id} className="hover:bg-[#F8F9FA]">
                    <td className="py-2.5 pr-4 font-semibold text-[#111318]">{item.file_name}</td>
                    <td className="py-2.5 pr-4 text-[#4B5563]">
                      {item.exam_name || (item.mode === 'bank_only' ? 'Question Bank' : 'Mock Test')}
                    </td>
                    <td className="py-2.5 pr-4 text-right font-mono tabular-nums text-[#111318]">
                      {item.imported_count}
                    </td>
                    <td className="py-2.5 pr-4 text-[#15803D] font-semibold">
                      {item.published ? 'Published' : 'Draft'}
                    </td>
                    <td className="py-2.5 text-right tabular-nums text-[#5F6368]">
                      {new Date(item.created_at).toLocaleString()}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
