import type {
  AgentSuggestion,
  Difficulty,
  QuizQuestion,
  RawSyllabusTopic,
  ShuffledQuizQuestion,
  StudyDay,
  StudyPlan,
  TopicItem,
  TopicStatus,
} from "../types.ts";
import { addDaysLocal, diffDaysLocal, formatDisplayDate, getLocalDateStr } from "./dates.ts";

export function getBaseMinutes(difficulty: Difficulty): number {
  switch (difficulty) {
    case "Easy":
      return 30;
    case "Medium":
      return 45;
    case "Hard":
      return 60;
  }
}

function roundToNearest5(value: number): number {
  return Math.round(value / 5) * 5;
}

/**
 * Generates a study plan purely in deterministic code from extracted topics.
 */
export function buildStudyPlan(params: {
  subject: string;
  examDate: string;
  hoursPerDay: number;
  rawTopics: RawSyllabusTopic[];
  today?: string;
}): StudyPlan {
  const today = params.today ?? getLocalDateStr();
  const totalStudyDays = Math.max(1, diffDaysLocal(today, params.examDate));

  // Study days are all dates from today up to the day before the exam.
  const allDates: string[] = [];
  for (let i = 0; i < totalStudyDays; i++) {
    allDates.push(addDaysLocal(today, i));
  }

  // Reserve revision days at the end of the study window.
  let revisionCount = 0;
  if (allDates.length >= 7) {
    revisionCount = 2;
  } else if (allDates.length >= 3) {
    revisionCount = 1;
  } else {
    revisionCount = 0;
  }

  const learningCount = allDates.length - revisionCount;
  const studyDays: StudyDay[] = allDates.map((date, idx) => ({
    date,
    kind: idx < learningCount ? "learning" : "revision",
  }));

  const learningDates = studyDays
    .filter((d) => d.kind === "learning")
    .map((d) => d.date);

  const baseMinutes = params.rawTopics.map((t) => getBaseMinutes(t.difficulty));
  const totalBaseMinutes = baseMinutes.reduce((sum, m) => sum + m, 0);
  const availableMinutes = learningDates.length * params.hoursPerDay * 60;

  let timeWasTightened = false;
  let assignedMinutes = [...baseMinutes];

  if (totalBaseMinutes > availableMinutes && totalBaseMinutes > 0) {
    timeWasTightened = true;
    const ratio = availableMinutes / totalBaseMinutes;
    assignedMinutes = baseMinutes.map((m) =>
      Math.max(10, roundToNearest5(m * ratio))
    );
  }

  const totalAssignedMinutes = assignedMinutes.reduce((sum, m) => sum + m, 0);

  let earlierMinutes = 0;
  const topics: TopicItem[] = params.rawTopics.map((raw, idx) => {
    const minutes = assignedMinutes[idx];
    const dayIndex =
      totalAssignedMinutes > 0
        ? Math.min(
            learningDates.length - 1,
            Math.floor((earlierMinutes / totalAssignedMinutes) * learningDates.length)
          )
        : 0;
    earlierMinutes += minutes;

    return {
      id: `topic-${idx + 1}-${Date.now()}`,
      orderIndex: idx,
      title: raw.title,
      unit: raw.unit,
      difficulty: raw.difficulty,
      minutes,
      dayDate: learningDates[dayIndex],
      status: "Not started",
      missedConcepts: [],
    };
  });

  return {
    subject: params.subject,
    examDate: params.examDate,
    hoursPerDay: params.hoursPerDay,
    createdAtDate: today,
    timeWasTightened,
    studyDays,
    topics,
    revisions: [],
    agentActivity: [],
  };
}

/**
 * Total planned minutes for a given day (topics + waiting agent revisions).
 */
export function getPlannedMinutesForDay(plan: StudyPlan, dateStr: string): number {
  const topicMinutes = plan.topics
    .filter((t) => t.dayDate === dateStr)
    .reduce((sum, t) => sum + t.minutes, 0);
  const revisionMinutes = plan.revisions
    .filter((r) => r.dayDate === dateStr && !r.done)
    .reduce((sum, r) => sum + r.minutes, 0);
  return topicMinutes + revisionMinutes;
}

/**
 * Returns topics ordered for a revision day: Weak and Not started first, then Okay.
 */
export function getRevisionDayTopics(plan: StudyPlan): TopicItem[] {
  const priority = (status: TopicStatus): number => {
    if (status === "Weak") return 0;
    if (status === "Not started") return 1;
    if (status === "Okay") return 2;
    return 3;
  };

  return plan.topics
    .filter((t) => t.status !== "Strong")
    .sort((a, b) => {
      const pDiff = priority(a.status) - priority(b.status);
      if (pDiff !== 0) return pDiff;
      return a.orderIndex - b.orderIndex;
    });
}

export function getStatusFromScore(score: number): TopicStatus {
  if (score <= 2) return "Weak";
  if (score === 3) return "Okay";
  return "Strong";
}

export function isTopicDone(status: TopicStatus): boolean {
  return status === "Okay" || status === "Strong";
}

export function shuffleQuizQuestions(
  questions: QuizQuestion[]
): ShuffledQuizQuestion[] {
  return questions.map((q) => {
    const indexed = q.options.map((text, origIdx) => ({
      text,
      isCorrect: origIdx === q.correctIndex,
    }));

    // Fisher-Yates shuffle
    for (let i = indexed.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = indexed[i];
      indexed[i] = indexed[j];
      indexed[j] = tmp;
    }

    const newCorrectIndex = indexed.findIndex((item) => item.isCorrect);

    return {
      question: q.question,
      options: indexed.map((item) => item.text),
      correctIndex: newCorrectIndex >= 0 ? newCorrectIndex : 0,
      explanation: q.explanation,
      concept: q.concept,
    };
  });
}

export function hasWaitingRevision(plan: StudyPlan, topicId: string): boolean {
  return plan.revisions.some((r) => r.topicId === topicId && !r.done);
}

/**
 * Picks the best date for an agent-suggested 30-minute revision.
 * Looks at the next 3 dates after today that are strictly before the exam.
 * Chooses the fewest planned minutes (earlier date on ties), else today.
 */
export function pickRevisionDate(plan: StudyPlan, today?: string): string {
  const todayStr = today ?? getLocalDateStr();
  const candidates: string[] = [];

  for (let offset = 1; offset <= 3; offset++) {
    const d = addDaysLocal(todayStr, offset);
    if (diffDaysLocal(d, plan.examDate) > 0) {
      candidates.push(d);
    }
  }

  if (candidates.length === 0) {
    return todayStr;
  }

  let bestDate = candidates[0];
  let bestMinutes = getPlannedMinutesForDay(plan, bestDate);

  for (let i = 1; i < candidates.length; i++) {
    const d = candidates[i];
    const mins = getPlannedMinutesForDay(plan, d);
    if (mins < bestMinutes) {
      bestMinutes = mins;
      bestDate = d;
    }
  }

  return bestDate;
}

export function buildAgentSuggestionText(suggestion: AgentSuggestion): {
  noticed: string;
  suggestionLine: string;
  question: string;
} {
  const missedPart =
    suggestion.missedConcepts.length > 0
      ? ` You missed: ${suggestion.missedConcepts.join(", ")}.`
      : "";
  const noticed = `You scored ${suggestion.score} out of ${suggestion.total} in ${suggestion.topicTitle}.${missedPart}`;
  const suggestionLine = `Add a 30-minute revision of ${suggestion.topicTitle} on ${formatDisplayDate(
    suggestion.suggestedDate
  )}.`;
  const question = "Should I update your plan?";
  return { noticed, suggestionLine, question };
}
