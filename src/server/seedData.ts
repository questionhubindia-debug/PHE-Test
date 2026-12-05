import type {
  AttemptAnswer,
  Exam,
  ExamAttempt,
  ExamCategory,
  ExamQuestionMap,
  ExamSection,
  Profile,
  Question,
  QuestionAnswerKey,
  QuestionOption,
  QuestionStimulus,
} from '../types/database.ts';
import { BILINGUAL_MOCK_IDS, buildBilingualMock125Data } from './bilingualBank125.ts';
import { buildPdfMockTests20Data } from './pdfMockBank20.ts';

export interface DatabaseState {
  profiles: Profile[];
  exam_categories: ExamCategory[];
  exams: Exam[];
  exam_sections: ExamSection[];
  questions: Question[];
  question_options: QuestionOption[];
  question_answer_key: QuestionAnswerKey[];
  exam_question_map: ExamQuestionMap[];
  exam_attempts: ExamAttempt[];
  attempt_answers: AttemptAnswer[];
}

// Legacy demo/sample seed IDs removed in favor of verified bilingual PDF mock tests
export const DEPRECATED_SEED_EXAM_IDS = [
  '33333333-3333-4333-8333-333333333300',
  '33333333-3333-4333-8333-333333333301',
  '33333333-3333-4333-8333-333333333302',
  '33333333-3333-4333-8333-333333333303',
] as const;

export const DEPRECATED_SEED_SECTION_IDS = [
  '44444444-4444-4444-8444-444444444401',
  '44444444-4444-4444-8444-444444444402',
  '44444444-4444-4444-8444-444444444403',
  '44444444-4444-4444-8444-444444444404',
  '44444444-4444-4444-8444-444444444405',
  '44444444-4444-4444-8444-444444444406',
  '44444444-4444-4444-8444-444444444407',
  '44444444-4444-4444-8444-444444444408',
  '44444444-4444-4444-8444-444444444411',
  '44444444-4444-4444-8444-444444444412',
  '44444444-4444-4444-8444-444444444413',
] as const;

export const DEPRECATED_SEED_QUESTION_IDS: string[] = Array.from({ length: 26 }, (_, idx) => {
  const suffix = String(5501 + idx).padStart(4, '0');
  return `55555555-5555-4555-8555-55555555${suffix}`;
});

export const DEPRECATED_SEED_OPTION_IDS: string[] = Array.from({ length: 104 }, (_, idx) => {
  const suffix = String(idx + 1).padStart(4, '0');
  return `66666666-6666-4666-8666-66666666${suffix}`;
});

export const DEPRECATED_SEED_ATTEMPT_IDS = ['99999999-9999-4999-8999-999999999901'] as const;

export const LEGACY_CATEGORY_IDS = [
  '22222222-2222-4222-8222-222222222202',
  '22222222-2222-4222-8222-222222222203',
  '22222222-2222-4222-8222-222222222204',
  '22222222-2222-4222-8222-222222222205',
  '22222222-2222-4222-8222-222222222206',
] as const;

export const IDS = {
  users: {
    rahul: '11111111-1111-4111-8111-111111111101',
    priya: '11111111-1111-4111-8111-111111111102',
  },
  categories: {
    mockTests: '22222222-2222-4222-8222-222222222201',
    upTgt: '22222222-2222-4222-8222-222222222210',
  },
  exams: {
    bilingual125: BILINGUAL_MOCK_IDS.examId,
  },
} as const;

export const QUESTION_STIMULI: Record<string, QuestionStimulus> = {};

export function createSeedDatabase(): DatabaseState {
  const exam_categories: ExamCategory[] = [
    {
      category_id: IDS.categories.upTgt,
      category_name: 'UP TGT',
      description:
        'Focused UP TGT Physical Education examination segment with +3 marks per correct question and -1 negative marking.',
    },
    {
      category_id: IDS.categories.mockTests,
      category_name: 'Mock Tests',
      description:
        'All bilingual Physical Education mock tests covering sports training, anatomy, physiology, psychology, health, and coaching.',
    },
  ];

  const bilingual = buildBilingualMock125Data('2026-12-03T10:00:00.000Z');
  const pdf20 = buildPdfMockTests20Data('2026-12-04T06:00:00.000Z');

  return {
    profiles: [],
    exam_categories,
    exams: [bilingual.exam, ...pdf20.exams],
    exam_sections: [...bilingual.sections, ...pdf20.sections],
    questions: [...bilingual.questions, ...pdf20.questions],
    question_options: [...bilingual.options, ...pdf20.options],
    question_answer_key: [...bilingual.answerKeys, ...pdf20.answerKeys],
    exam_question_map: [...bilingual.mappings, ...pdf20.mappings],
    exam_attempts: [],
    attempt_answers: [],
  };
}
