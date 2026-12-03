import type { ActiveExamQuestion, AttemptAnswer, ExamSection } from '../../types/database.ts';

export type QuestionPaletteStatus =
  | 'not_visited'
  | 'not_answered'
  | 'answered'
  | 'marked_for_review'
  | 'answered_marked';

export interface StatusCounts {
  answered: number;
  not_answered: number;
  not_visited: number;
  marked_for_review: number;
  answered_marked: number;
  total: number;
}

export interface SectionStatusSummary extends StatusCounts {
  section_id: string;
  section_name: string;
}

/**
 * Pure 5-state CBT question status derivation.
 * Active/current question outline is handled independently in UI and never replaces status state.
 */
export function deriveQuestionStatus(
  answer: Pick<AttemptAnswer, 'selected_option_id' | 'marked_for_review'> | undefined,
  visited: boolean
): QuestionPaletteStatus {
  const hasOption = Boolean(answer?.selected_option_id);
  const marked = Boolean(answer?.marked_for_review);

  if (!visited && !hasOption && !marked) {
    return 'not_visited';
  }
  if (hasOption && marked) {
    return 'answered_marked';
  }
  if (hasOption && !marked) {
    return 'answered';
  }
  if (!hasOption && marked) {
    return 'marked_for_review';
  }
  return 'not_answered';
}

export function computeStatusCounts(
  questions: ActiveExamQuestion[],
  answers: Record<string, AttemptAnswer>,
  visitedIds: Set<string>
): StatusCounts {
  const counts: StatusCounts = {
    answered: 0,
    not_answered: 0,
    not_visited: 0,
    marked_for_review: 0,
    answered_marked: 0,
    total: questions.length,
  };

  for (const q of questions) {
    const status = deriveQuestionStatus(answers[q.question_id], visitedIds.has(q.question_id));
    counts[status] += 1;
  }

  return counts;
}

export function computeSectionBreakdown(
  questions: ActiveExamQuestion[],
  sections: ExamSection[],
  answers: Record<string, AttemptAnswer>,
  visitedIds: Set<string>
): SectionStatusSummary[] {
  return sections.map((sec) => {
    const sectionQuestions = questions.filter((q) => q.section_id === sec.section_id);
    const counts = computeStatusCounts(sectionQuestions, answers, visitedIds);
    return {
      section_id: sec.section_id,
      section_name: sec.section_name,
      ...counts,
    };
  });
}

export function formatClockHms(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(clamped / 3600);
  const mins = Math.floor((clamped % 3600) / 60);
  const secs = clamped % 60;
  return `${String(hrs).padStart(2, '0')} : ${String(mins).padStart(2, '0')} : ${String(secs).padStart(2, '0')}`;
}

export function formatQuestionTime(seconds: number): string {
  const clamped = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}
