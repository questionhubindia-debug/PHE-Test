/**
 * Supabase Migration Reference Adapter — Physical Education CBT (Blueprint v1.0)
 *
 * When you are ready to connect your live Supabase project:
 * 1. Run `supabase/migrations/001_initial_schema.sql` inside your Supabase SQL Editor.
 * 2. Install `@supabase/supabase-js` and set `SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY` in server env.
 * 3. Implement this `CbtDatabasePort` interface against your Supabase client so all frontend
 *    components and Express routes continue working with zero UI changes.
 */

import type {
  AdminQuestionRecord,
  AttemptAnswer,
  AttemptHistoryItem,
  AttemptReviewPayload,
  AttemptSessionPayload,
  ExamCatalogItem,
  ExamCategory,
  Profile,
  TableRowCounts,
} from '../types/database.ts';

export interface CbtDatabasePort {
  listCategories(): Promise<ExamCategory[]>;
  listExams(includeUnpublished: boolean): Promise<ExamCatalogItem[]>;
  startOrResumeAttempt(userId: string, examId: string, forceNew?: boolean): Promise<AttemptSessionPayload>;
  getAttemptSession(attemptId: string, userId: string, isAdmin: boolean): Promise<AttemptSessionPayload>;
  upsertAttemptAnswer(
    attemptId: string,
    userId: string,
    questionId: string,
    selectedOptionId: string | null,
    markedForReview: boolean
  ): Promise<AttemptAnswer>;
  submitAttempt(attemptId: string, userId: string): Promise<AttemptReviewPayload>;
  getAttemptReview(attemptId: string, userId: string, isAdmin: boolean): Promise<AttemptReviewPayload>;
  listUserAttempts(userId: string): Promise<AttemptHistoryItem[]>;
  listAdminQuestions(): Promise<AdminQuestionRecord[]>;
  getTableRowCounts(): Promise<TableRowCounts>;
  getProfileById(userId: string): Promise<Profile | null>;
}

export const SUPABASE_TABLE_MAPPING = [
  { table: 'profiles', pk: 'user_id', rls: 'Users read/update own profile; admin reads all' },
  { table: 'exam_categories', pk: 'category_id', rls: 'Public/auth read; admin write' },
  { table: 'exams', pk: 'exam_id', rls: 'Read where is_published = true; admin full' },
  { table: 'exam_sections', pk: 'section_id', rls: 'Read via published exam; admin full' },
  { table: 'questions', pk: 'question_id', rls: 'Read active questions; admin full' },
  { table: 'question_options', pk: 'option_id', rls: 'Read options; admin full' },
  { table: 'question_answer_key', pk: 'question_id', rls: 'PROTECTED — Admin & SECURITY DEFINER scoring RPC only' },
  { table: 'exam_question_map', pk: '(exam_id, question_id)', rls: 'Read via published exam; admin full' },
  { table: 'exam_attempts', pk: 'attempt_id', rls: 'Owner read/insert in_progress; server RPC updates score' },
  { table: 'attempt_answers', pk: '(attempt_id, question_id)', rls: 'Owner upsert only while attempt status = in_progress' },
] as const;
