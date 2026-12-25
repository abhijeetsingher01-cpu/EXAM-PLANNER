import { Component, useEffect, useState, type ReactNode } from "react";
import { AppFooter } from "./components/AppFooter.tsx";
import { PlanScreen } from "./components/PlanScreen.tsx";
import { SetupScreen } from "./components/SetupScreen.tsx";
import { TopicScreen } from "./components/TopicScreen.tsx";
import {
  buildAgentSuggestionText,
  getStatusFromScore,
  hasWaitingRevision,
} from "./lib/planner.ts";
import { clearPlan, loadPlan, savePlan } from "./lib/storage.ts";
import type {
  AgentActivityEntry,
  AgentSuggestion,
  QuizAttemptResult,
  RevisionItem,
  StudyPlan,
  TopicContent,
} from "./types.ts";

interface ErrorBoundaryState {
  hasError: boolean;
}

class AppErrorBoundary extends Component<
  { children: ReactNode },
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen flex-col bg-[#F2EEE6] text-[#131313]">
          <main className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center px-4 py-12">
            <div className="rounded-xl border border-[#DDD7CB] bg-[#FFFFFF] p-6">
              <h1 className="text-xl font-bold text-[#131313]">
                Something went wrong
              </h1>
              <p className="mt-2 text-sm text-[#52504A]">
                Your saved study plan is still safe. Reload the page to continue.
              </p>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="mt-4 min-h-[44px] rounded-lg bg-[#1E3BD8] px-5 py-2.5 text-sm font-semibold text-[#FFFFFF] hover:bg-[#172EB0]"
              >
                Reload page
              </button>
            </div>
          </main>
          <AppFooter />
        </div>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  const [plan, setPlan] = useState<StudyPlan | null>(() => loadPlan());
  const [activeTopicId, setActiveTopicId] = useState<string | null>(null);
  const [startWithRetake, setStartWithRetake] = useState(false);

  // Sync plan changes to localStorage (with graceful in-memory fallback).
  useEffect(() => {
    if (plan) {
      savePlan(plan);
    }
  }, [plan]);

  const handlePlanCreated = (newPlan: StudyPlan) => {
    savePlan(newPlan);
    setPlan(newPlan);
    setActiveTopicId(null);
    setStartWithRetake(false);
    window.scrollTo({ top: 0 });
  };

  const handleDeletePlan = () => {
    clearPlan();
    setPlan(null);
    setActiveTopicId(null);
    setStartWithRetake(false);
    window.scrollTo({ top: 0 });
  };

  const handleStudyTopic = (topicId: string) => {
    setStartWithRetake(false);
    setActiveTopicId(topicId);
    window.scrollTo({ top: 0 });
  };

  const handleRetakeFromRevision = (topicId: string) => {
    setStartWithRetake(true);
    setActiveTopicId(topicId);
    window.scrollTo({ top: 0 });
  };

  const handleBackToPlan = () => {
    setActiveTopicId(null);
    setStartWithRetake(false);
    window.scrollTo({ top: 0 });
  };

  const handleSaveTopicContent = (topicId: string, content: TopicContent) => {
    setPlan((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        topics: prev.topics.map((t) =>
          t.id === topicId ? { ...t, content } : t
        ),
      };
    });
  };

  const handleCompleteQuiz = (topicId: string, result: QuizAttemptResult) => {
    const newStatus = getStatusFromScore(result.score);

    setPlan((prev) => {
      if (!prev) return prev;

      const updatedTopics = prev.topics.map((t) =>
        t.id === topicId
          ? {
              ...t,
              status: newStatus,
              lastQuiz: result,
              missedConcepts: result.missedConcepts,
            }
          : t
      );

      // If score is 3 or more, mark any waiting revision for this topic as done.
      const updatedRevisions =
        result.score >= 3
          ? prev.revisions.map((r) =>
              r.topicId === topicId && !r.done ? { ...r, done: true } : r
            )
          : prev.revisions;

      return {
        ...prev,
        topics: updatedTopics,
        revisions: updatedRevisions,
      };
    });
  };

  const handleAcceptSuggestion = (suggestion: AgentSuggestion) => {
    setPlan((prev) => {
      if (!prev) return prev;
      if (hasWaitingRevision(prev, suggestion.topicId)) {
        return prev;
      }

      const newRevision: RevisionItem = {
        id: `rev-${suggestion.topicId}-${Date.now()}`,
        topicId: suggestion.topicId,
        topicTitle: suggestion.topicTitle,
        dayDate: suggestion.suggestedDate,
        minutes: 30,
        done: false,
        addedAt: Date.now(),
      };

      const text = buildAgentSuggestionText(suggestion);
      const activity: AgentActivityEntry = {
        id: `act-${Date.now()}`,
        topicId: suggestion.topicId,
        topicTitle: suggestion.topicTitle,
        noticed: text.noticed,
        suggestion: text.suggestionLine,
        choice: "accepted",
        suggestedDate: suggestion.suggestedDate,
        timestamp: Date.now(),
      };

      return {
        ...prev,
        revisions: [...prev.revisions, newRevision],
        agentActivity: [activity, ...prev.agentActivity],
      };
    });
  };

  const handleDeclineSuggestion = (suggestion: AgentSuggestion) => {
    setPlan((prev) => {
      if (!prev) return prev;

      const text = buildAgentSuggestionText(suggestion);
      const activity: AgentActivityEntry = {
        id: `act-${Date.now()}`,
        topicId: suggestion.topicId,
        topicTitle: suggestion.topicTitle,
        noticed: text.noticed,
        suggestion: text.suggestionLine,
        choice: "declined",
        suggestedDate: suggestion.suggestedDate,
        timestamp: Date.now(),
      };

      return {
        ...prev,
        agentActivity: [activity, ...prev.agentActivity],
      };
    });
  };

  const activeTopic =
    plan && activeTopicId
      ? plan.topics.find((t) => t.id === activeTopicId) ?? null
      : null;

  return (
    <AppErrorBoundary>
      <div className="flex min-h-screen flex-col bg-[#F2EEE6] text-[#131313]">
        <header className="border-b border-[#DDD7CB] bg-[#FFFFFF]">
          <div className="mx-auto flex h-14 w-full max-w-5xl items-center justify-between gap-4 px-4 sm:px-6">
            <button
              type="button"
              onClick={handleBackToPlan}
              className="font-heading text-lg font-extrabold tracking-tight text-[#131313] whitespace-nowrap shrink-0"
            >
              Exam Planner Agent
            </button>

            {plan && activeTopic && (
              <button
                type="button"
                onClick={handleBackToPlan}
                className="min-h-[44px] px-2 text-sm font-semibold text-[#1E3BD8] whitespace-nowrap shrink-0 hover:underline"
              >
                Plan
              </button>
            )}
          </div>
        </header>

        <main className="flex-1">
          {!plan ? (
            <SetupScreen onPlanCreated={handlePlanCreated} />
          ) : activeTopic ? (
            <TopicScreen
              key={`${activeTopic.id}-${startWithRetake ? "retake" : "study"}`}
              plan={plan}
              topic={activeTopic}
              startWithRetake={startWithRetake}
              onBack={handleBackToPlan}
              onSaveTopicContent={handleSaveTopicContent}
              onCompleteQuiz={handleCompleteQuiz}
              onAcceptSuggestion={handleAcceptSuggestion}
              onDeclineSuggestion={handleDeclineSuggestion}
            />
          ) : (
            <PlanScreen
              plan={plan}
              onStudyTopic={handleStudyTopic}
              onRetakeFromRevision={handleRetakeFromRevision}
              onDeletePlan={handleDeletePlan}
            />
          )}
        </main>

        <AppFooter />
      </div>
    </AppErrorBoundary>
  );
}
