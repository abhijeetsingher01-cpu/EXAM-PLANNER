export type Difficulty = "Easy" | "Medium" | "Hard";

export type TopicStatus = "Not started" | "Weak" | "Okay" | "Strong";

export interface RawSyllabusTopic {
  title: string;
  unit: string;
  difficulty: Difficulty;
}

export interface KeyTerm {
  term: string;
  meaning: string;
}

export interface TopicNotes {
  summary: string;
  keyPoints: string[];
  keyTerms: KeyTerm[];
  examTip: string;
}

export interface QuizQuestion {
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  concept: string;
}

export interface ShuffledQuizQuestion {
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  concept: string;
}

export interface QuizAttemptResult {
  score: number;
  total: number;
  questions: ShuffledQuizQuestion[];
  selectedIndices: number[];
  missedConcepts: string[];
  completedAt: number;
  isRetake: boolean;
}

export interface TopicContent {
  notes: TopicNotes;
  quiz: QuizQuestion[];
}

export interface TopicItem {
  id: string;
  orderIndex: number;
  title: string;
  unit: string;
  difficulty: Difficulty;
  minutes: number;
  dayDate: string; // YYYY-MM-DD local device date
  status: TopicStatus;
  content?: TopicContent;
  lastQuiz?: QuizAttemptResult;
  missedConcepts: string[];
}

export interface RevisionItem {
  id: string;
  topicId: string;
  topicTitle: string;
  dayDate: string; // YYYY-MM-DD local device date
  minutes: 30;
  done: boolean;
  addedAt: number;
}

export interface StudyDay {
  date: string; // YYYY-MM-DD local device date
  kind: "learning" | "revision";
}

export type AgentChoice = "accepted" | "declined";

export interface AgentSuggestion {
  id: string;
  topicId: string;
  topicTitle: string;
  score: number;
  total: number;
  missedConcepts: string[];
  suggestedDate: string; // YYYY-MM-DD
  minutes: 30;
  createdAt: number;
}

export interface AgentActivityEntry {
  id: string;
  topicId: string;
  topicTitle: string;
  noticed: string;
  suggestion: string;
  choice: AgentChoice;
  suggestedDate: string;
  timestamp: number;
}

export interface StudyPlan {
  subject: string;
  examDate: string; // YYYY-MM-DD local device date
  hoursPerDay: number;
  createdAtDate: string; // YYYY-MM-DD when plan was created
  timeWasTightened: boolean;
  studyDays: StudyDay[];
  topics: TopicItem[];
  revisions: RevisionItem[];
  agentActivity: AgentActivityEntry[];
}
