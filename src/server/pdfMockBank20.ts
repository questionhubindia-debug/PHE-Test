import fs from 'node:fs';
import path from 'node:path';
import type {
  Exam,
  ExamQuestionMap,
  ExamSection,
  Question,
  QuestionAnswerKey,
  QuestionDifficulty,
  QuestionOption,
  QuestionType,
} from '../types/database.ts';

interface RawPdfQuestion {
  num: number;
  question_text: string;
  topic: string;
  difficulty: QuestionDifficulty;
  options: [string, string, string, string];
  correctIndex: 0 | 1 | 2 | 3;
  explanation: string;
}

interface RawPdfTest {
  testNumber: number;
  categoryId: string;
  examName: string;
  instructions: string;
  durationMinutes: number;
  createdAt?: string;
  questions: RawPdfQuestion[];
}

const PDF_MOCK_DATA_FILES = [
  'pdfMockTests20.json',
  'upTgtHealthSets.json',
  'upTgtPsychHistorySets.json',
] as const;

function loadRawPdfTests(): RawPdfTest[] {
  const baseDirs = [
    path.resolve(process.cwd(), 'src', 'server', 'data'),
    path.resolve(path.dirname(new URL(import.meta.url).pathname), 'data'),
  ];
  const dataDir = baseDirs.find((dir) => fs.existsSync(dir));
  if (!dataDir) return [];

  const byTestNumber = new Map<number, RawPdfTest>();
  for (const fileName of PDF_MOCK_DATA_FILES) {
    const filePath = path.join(dataDir, fileName);
    if (!fs.existsSync(filePath)) continue;
    const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8')) as RawPdfTest[];
    if (Array.isArray(parsed)) {
      for (const item of parsed) {
        if (item && typeof item.testNumber === 'number') {
          byTestNumber.set(item.testNumber, item);
        }
      }
    }
  }
  return Array.from(byTestNumber.values()).sort((a, b) => a.testNumber - b.testNumber);
}

const RAW_PDF_TESTS: RawPdfTest[] = loadRawPdfTests();

function pad4(n: number): string {
  return String(n).padStart(4, '0');
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function pdfTestExamId(testNumber: number): string {
  return `33333333-3333-4333-8333-33333333${pad4(testNumber)}`;
}

function pdfSectionId(testNumber: number, secOrder: number): string {
  return `44444444-4444-4444-8444-4444${pad4(testNumber)}${pad4(secOrder)}`;
}

function pdfQuestionId(testNumber: number, qNum: number): string {
  return `55555555-5555-4555-8555-5555${pad4(testNumber)}${pad4(qNum)}`;
}

function pdfOptionId(testNumber: number, qNum: number, optOrder: number): string {
  return `66666666-6666-4666-8666-6666${pad4(testNumber)}0${pad2(qNum)}${optOrder}`;
}

export const PDF_MOCK_20_EXAM_IDS: string[] = RAW_PDF_TESTS.map((t) => pdfTestExamId(t.testNumber));

export function buildPdfMockTests20Data(baseTimestamp = '2026-12-06T02:59:00.000Z'): {
  exams: Exam[];
  sections: ExamSection[];
  questions: Question[];
  options: QuestionOption[];
  answerKeys: QuestionAnswerKey[];
  mappings: ExamQuestionMap[];
} {
  const baseMs = Date.parse(baseTimestamp);
  const exams: Exam[] = [];
  const sections: ExamSection[] = [];
  const questions: Question[] = [];
  const options: QuestionOption[] = [];
  const answerKeys: QuestionAnswerKey[] = [];
  const mappings: ExamQuestionMap[] = [];

  RAW_PDF_TESTS.forEach((rawTest, testIdx) => {
    const examId = pdfTestExamId(rawTest.testNumber);
    const displayNumber = testIdx + 1;
    const examTitle = `UP TGT Mock Test ${displayNumber}`;
    const createdAt = new Date(baseMs - testIdx * 60_000).toISOString();
    const totalQuestions = rawTest.questions.length;
    const splitPoint = Math.min(25, Math.ceil(totalQuestions / 2));

    exams.push({
      exam_id: examId,
      category_id: '22222222-2222-4222-8222-222222222210',
      exam_name: examTitle,
      duration_minutes: rawTest.durationMinutes,
      total_marks: totalQuestions * 3,
      instructions: `${rawTest.examName} — ${rawTest.instructions} Total ${totalQuestions} bilingual MCQs (English & Hindi). +3 marks for each correct answer, -1 negative marking for incorrect responses.`,
      is_published: true,
      created_at: createdAt,
    });

    const sec1Id = pdfSectionId(rawTest.testNumber, 1);
    const sec2Id = pdfSectionId(rawTest.testNumber, 2);

    sections.push(
      {
        section_id: sec1Id,
        exam_id: examId,
        section_name: `Section I (Q1–${splitPoint})`,
        section_order: 1,
      },
      {
        section_id: sec2Id,
        exam_id: examId,
        section_name: `Section II (Q${splitPoint + 1}–${totalQuestions})`,
        section_order: 2,
      }
    );

    for (const q of rawTest.questions) {
      const questionId = pdfQuestionId(rawTest.testNumber, q.num);
      const sectionId = q.num <= splitPoint ? sec1Id : sec2Id;
      const questionType: QuestionType = 'MCQ';

      questions.push({
        question_id: questionId,
        question_text: q.question_text,
        question_type: questionType,
        image_url: null,
        topic: q.topic,
        difficulty: q.difficulty,
        is_active: true,
        created_at: createdAt,
      });

      const optIds: string[] = [];
      for (let i = 0; i < 4; i += 1) {
        const optionId = pdfOptionId(rawTest.testNumber, q.num, i + 1);
        optIds.push(optionId);
        options.push({
          option_id: optionId,
          question_id: questionId,
          option_text: q.options[i],
          option_order: i + 1,
        });
      }

      answerKeys.push({
        question_id: questionId,
        correct_option_id: optIds[q.correctIndex],
        explanation: q.explanation,
      });

      mappings.push({
        exam_id: examId,
        question_id: questionId,
        section_id: sectionId,
        question_number: q.num,
        marks: 3,
        negative_marks: 1,
      });
    }
  });

  return { exams, sections, questions, options, answerKeys, mappings };
}
