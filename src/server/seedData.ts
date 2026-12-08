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

// Legacy demo/sample seed IDs kept for pruning compatibility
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
  '22222222-2222-4222-8222-222222222201',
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
    upTgt: '22222222-2222-4222-8222-222222222210',
    upTgtTopicWise: '22222222-2222-4222-8222-222222222211',
    upTgtFullMock: '22222222-2222-4222-8222-222222222212',
    upTgtPracticeSet: '22222222-2222-4222-8222-222222222213',
    freeMockTests: '22222222-2222-4222-8222-222222222214',
    topicAnatomy: '6ceb5c52-e9de-4b1a-a5df-bdb6da6526ec',
    topicHealthMedicine: '32dae53d-cf21-4e83-b40b-ec56f4b23b88',
    topicGamesRules: 'f3de7eb8-9937-461b-a818-959abbe46ebb',
    topicKinesiology: '6470aa79-93b0-402d-92d9-d31383b1116d',
    topicSportsTraining: '45c1b5d9-fe99-425b-96d4-5ee7cbf3e465',
    topicTestMeasurement: 'ab682350-e0bb-48e6-ac0f-680be3519e81',
    topicPsychology: 'd0e0a2c9-8b83-4208-b768-6ca93bb74822',
    topicHistoryAwards: 'a2e8c072-b2f5-42bf-8c74-e8e0e735e914',
  },
} as const;

export interface CategoryHierarchyMeta {
  parent_category_id: string | null;
  display_order: number;
  is_visible?: boolean;
}

export const DEFAULT_CATEGORY_HIERARCHY: Record<string, CategoryHierarchyMeta> = {
  [IDS.categories.upTgt]: {
    parent_category_id: null,
    display_order: 1,
    is_visible: true,
  },
  [IDS.categories.freeMockTests]: {
    parent_category_id: null,
    display_order: 2,
    is_visible: true,
  },
  [IDS.categories.upTgtTopicWise]: {
    parent_category_id: IDS.categories.upTgt,
    display_order: 1,
    is_visible: true,
  },
  [IDS.categories.upTgtFullMock]: {
    parent_category_id: IDS.categories.upTgt,
    display_order: 2,
    is_visible: true,
  },
  [IDS.categories.upTgtPracticeSet]: {
    parent_category_id: IDS.categories.upTgt,
    display_order: 3,
    is_visible: true,
  },
  [IDS.categories.topicAnatomy]: {
    parent_category_id: IDS.categories.upTgtTopicWise,
    display_order: 1,
    is_visible: true,
  },
  [IDS.categories.topicHealthMedicine]: {
    parent_category_id: IDS.categories.upTgtTopicWise,
    display_order: 2,
    is_visible: true,
  },
  [IDS.categories.topicGamesRules]: {
    parent_category_id: IDS.categories.upTgtTopicWise,
    display_order: 3,
    is_visible: true,
  },
  [IDS.categories.topicKinesiology]: {
    parent_category_id: IDS.categories.upTgtTopicWise,
    display_order: 4,
    is_visible: true,
  },
  [IDS.categories.topicSportsTraining]: {
    parent_category_id: IDS.categories.upTgtTopicWise,
    display_order: 5,
    is_visible: true,
  },
  [IDS.categories.topicTestMeasurement]: {
    parent_category_id: IDS.categories.upTgtTopicWise,
    display_order: 6,
    is_visible: true,
  },
  [IDS.categories.topicPsychology]: {
    parent_category_id: IDS.categories.upTgtTopicWise,
    display_order: 7,
    is_visible: true,
  },
  [IDS.categories.topicHistoryAwards]: {
    parent_category_id: IDS.categories.upTgtTopicWise,
    display_order: 8,
    is_visible: true,
  },
};

export const DEFAULT_UP_TGT_CATEGORY_IDS = [
  IDS.categories.upTgt,
  IDS.categories.upTgtTopicWise,
  IDS.categories.upTgtFullMock,
  IDS.categories.upTgtPracticeSet,
] as const;

export const QUESTION_STIMULI: Record<string, QuestionStimulus> = {};

export function createSeedDatabase(): DatabaseState {
  // Strictly database columns (category_id, category_name, description) so Supabase upserts work without schema migration
  const exam_categories: ExamCategory[] = [
    {
      category_id: IDS.categories.upTgt,
      category_name: 'UP TGT',
      description:
        'UP TGT Physical Education examination folder containing Topic Wise Tests, Full Mock Tests, and Practice Sets (+3 / -1 pattern).',
    },
    {
      category_id: IDS.categories.upTgtTopicWise,
      category_name: 'Topic Wise Test',
      description:
        'Chapter and topic-focused UP TGT Physical Education tests for targeted concept mastery.',
    },
    {
      category_id: IDS.categories.upTgtFullMock,
      category_name: 'Full Mock Test',
      description:
        'Complete exam-pattern UP TGT Physical Education full-length CBT mock tests.',
    },
    {
      category_id: IDS.categories.upTgtPracticeSet,
      category_name: 'Practice Set',
      description:
        'Structured UP TGT Physical Education practice sets for daily speed and accuracy drills.',
    },
  ];

  return {
    profiles: [],
    exam_categories,
    exams: [],
    exam_sections: [],
    questions: [],
    question_options: [],
    question_answer_key: [],
    exam_question_map: [],
    exam_attempts: [],
    attempt_answers: [],
  };
}
