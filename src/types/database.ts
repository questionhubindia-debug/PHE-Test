/**
 * Physical Education CBT — Database Blueprint v1.0
 * Exact 10-table TypeScript schema designed for seamless PostgreSQL / Supabase parity.
 */

export type UserRole = 'student' | 'admin';
export type QuestionType = 'MCQ' | 'image-based';
export type QuestionDifficulty = 'Easy' | 'Medium' | 'Hard';
export type AttemptStatus = 'in_progress' | 'submitted';

// Table 1: profiles
export interface Profile {
  user_id: string;
  full_name: string;
  email: string;
  role: UserRole;
  created_at: string;
}

// Table 2: exam_categories
export interface ExamCategory {
  category_id: string;
  category_name: string;
  description: string;
  parent_category_id?: string | null;
  display_order?: number;
  is_visible?: boolean;
}

// Table 3: exams
export interface Exam {
  exam_id: string;
  category_id: string;
  exam_name: string;
  duration_minutes: number;
  total_marks: number;
  instructions: string;
  is_published: boolean;
  created_at: string;
}

// Table 4: exam_sections
export interface ExamSection {
  section_id: string;
  exam_id: string;
  section_name: string;
  section_order: number;
}

// Table 5: questions
export interface Question {
  question_id: string;
  question_text: string;
  question_type: QuestionType;
  image_url: string | null;
  topic: string;
  difficulty: QuestionDifficulty;
  is_active: boolean;
  created_at: string;
}

// Table 6: question_options
export interface QuestionOption {
  option_id: string;
  question_id: string;
  option_text: string;
  option_order: number;
}

// Table 7: question_answer_key (PROTECTED DATA — server-side / admin / post-submission review only)
export interface QuestionAnswerKey {
  question_id: string;
  correct_option_id: string;
  explanation: string;
}

// Table 8: exam_question_map (Composite PK: exam_id + question_id)
export interface ExamQuestionMap {
  exam_id: string;
  question_id: string;
  section_id: string;
  question_number: number;
  marks: number;
  negative_marks: number;
}

// Table 9: exam_attempts
export interface ExamAttempt {
  attempt_id: string;
  user_id: string;
  exam_id: string;
  started_at: string;
  submitted_at: string | null;
  status: AttemptStatus;
  score: number | null;
  correct_count: number | null;
  incorrect_count: number | null;
  unanswered_count: number | null;
}

// Table 10: attempt_answers (Composite PK: attempt_id + question_id)
export interface AttemptAnswer {
  attempt_id: string;
  question_id: string;
  selected_option_id: string | null;
  marked_for_review: boolean;
  updated_at: string;
}

// ---- API DTOs ----

export interface ExamCatalogItem extends Exam {
  category_name: string;
  section_count: number;
  question_count: number;
  sections: ExamSection[];
}

export interface QuestionStimulus {
  group_id: string;
  title: string;
  directions: string;
  paragraphs: string[];
  highlighted_terms?: string[];
}

export type CbtLifecycleStatus = 'in_progress' | 'paused' | 'submitted' | 'expired';

export interface AttemptLifecycleState {
  deadline_at: string;
  status: CbtLifecycleStatus;
  pause_allowed: boolean;
  paused_at: string | null;
  remaining_seconds: number;
  pause_count: number;
  max_pauses: number;
  max_pause_seconds: number;
  visited_question_ids: string[];
  question_time_seconds: Record<string, number>;
  last_question_id: string | null;
  language: string;
}

export interface ActiveExamQuestion {
  question_id: string;
  question_number: number;
  section_id: string;
  section_name: string;
  question_text: string;
  question_type: QuestionType;
  image_url: string | null;
  topic: string;
  difficulty: QuestionDifficulty;
  marks: number;
  negative_marks: number;
  options: QuestionOption[];
  stimulus?: QuestionStimulus | null;
  // Strictly NO correct_option_id or explanation while in_progress!
}

export interface AttemptSessionPayload {
  attempt: ExamAttempt;
  exam: ExamCatalogItem;
  questions: ActiveExamQuestion[];
  answers: Record<string, AttemptAnswer>;
  server_time: string;
  lifecycle?: AttemptLifecycleState;
}

export interface ReviewQuestionItem extends ActiveExamQuestion {
  selected_option_id: string | null;
  marked_for_review: boolean;
  correct_option_id: string;
  explanation: string;
  is_correct: boolean;
  marks_awarded: number;
}

export interface SectionPerformance {
  section_id: string;
  section_name: string;
  total_questions: number;
  correct: number;
  incorrect: number;
  unanswered: number;
  marks_obtained: number;
  max_marks: number;
}

export interface AttemptReviewPayload {
  attempt: ExamAttempt;
  exam: ExamCatalogItem;
  section_performance: SectionPerformance[];
  questions: ReviewQuestionItem[];
}

export interface AttemptHistoryItem extends ExamAttempt {
  exam_name: string;
  category_name: string;
  total_marks: number;
  duration_minutes: number;
  question_count: number;
}

export interface AdminQuestionRecord extends Question {
  options: QuestionOption[];
  answer_key: QuestionAnswerKey;
  used_in_exams: Array<{
    exam_id: string;
    exam_name: string;
    question_number: number;
    marks: number;
  }>;
}

export interface TableRowCounts {
  profiles: number;
  exam_categories: number;
  exams: number;
  exam_sections: number;
  questions: number;
  question_options: number;
  question_answer_key: number;
  exam_question_map: number;
  exam_attempts: number;
  attempt_answers: number;
}

export interface AdminOverviewPayload {
  counts: TableRowCounts;
  recent_attempts: Array<
    ExamAttempt & {
      student_name: string;
      student_email: string;
      exam_name: string;
      total_marks: number;
    }
  >;
}
