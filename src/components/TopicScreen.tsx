import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Loader2 } from "lucide-react";
import { fetchRetakeQuiz, fetchTopicContent } from "../lib/api.ts";
import { formatDisplayDate } from "../lib/dates.ts";
import {
  buildAgentSuggestionText,
  getStatusFromScore,
  hasWaitingRevision,
  pickRevisionDate,
  shuffleQuizQuestions,
} from "../lib/planner.ts";
import type {
  AgentSuggestion,
  QuizAttemptResult,
  ShuffledQuizQuestion,
  StudyPlan,
  TopicContent,
  TopicItem,
} from "../types.ts";
import { StatusText } from "./StatusText.tsx";

type TopicMode = "loading-content" | "notes" | "loading-retake" | "quiz" | "results";

interface TopicScreenProps {
  plan: StudyPlan;
  topic: TopicItem;
  startWithRetake: boolean;
  onBack: () => void;
  onSaveTopicContent: (topicId: string, content: TopicContent) => void;
  onCompleteQuiz: (topicId: string, result: QuizAttemptResult) => void;
  onAcceptSuggestion: (suggestion: AgentSuggestion) => void;
  onDeclineSuggestion: (suggestion: AgentSuggestion) => void;
}

export function TopicScreen({
  plan,
  topic,
  startWithRetake,
  onBack,
  onSaveTopicContent,
  onCompleteQuiz,
  onAcceptSuggestion,
  onDeclineSuggestion,
}: TopicScreenProps) {
  const [mode, setMode] = useState<TopicMode>(() => {
    if (startWithRetake) return "loading-retake";
    if (topic.content) return "notes";
    return "loading-content";
  });

  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [retryAction, setRetryAction] = useState<"content" | "retake" | null>(
    null
  );

  const [activeQuestions, setActiveQuestions] = useState<ShuffledQuizQuestion[]>(
    []
  );
  const [selectedAnswers, setSelectedAnswers] = useState<(number | null)[]>([
    null,
    null,
    null,
    null,
    null,
  ]);
  const [isRetakeAttempt, setIsRetakeAttempt] = useState(false);

  const [currentResult, setCurrentResult] = useState<QuizAttemptResult | null>(
    null
  );
  const [pendingSuggestion, setPendingSuggestion] =
    useState<AgentSuggestion | null>(null);
  const [suggestionDecision, setSuggestionDecision] = useState<
    "accepted" | "declined" | null
  >(null);

  // Prevent duplicate in-flight requests for the initial mount load.
  const startedInitialLoadRef = useRef(false);
  const inFlightRef = useRef(false);

  const loadTopicContent = async () => {
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    setErrorMessage(null);
    setRetryAction(null);
    setMode("loading-content");

    try {
      const content = await fetchTopicContent({
        subject: plan.subject,
        topicTitle: topic.title,
        unit: topic.unit,
      });
      onSaveTopicContent(topic.id, content);
      setMode("notes");
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Could not load notes and quiz right now. Please try again.";
      setErrorMessage(message);
      setRetryAction("content");
      setMode("notes");
    } finally {
      inFlightRef.current = false;
    }
  };

  const loadRetakeQuiz = async () => {
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    setErrorMessage(null);
    setRetryAction(null);
    setMode("loading-retake");

    try {
      const response = await fetchRetakeQuiz({
        subject: plan.subject,
        topicTitle: topic.title,
        unit: topic.unit,
        missedConcepts: topic.missedConcepts,
      });
      const shuffled = shuffleQuizQuestions(response.quiz);
      setActiveQuestions(shuffled);
      setSelectedAnswers([null, null, null, null, null]);
      setIsRetakeAttempt(true);
      setCurrentResult(null);
      setPendingSuggestion(null);
      setSuggestionDecision(null);
      setMode("quiz");
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Could not prepare new quiz questions right now. Please try again.";
      setErrorMessage(message);
      setRetryAction("retake");
      setMode(currentResult ? "results" : "notes");
    } finally {
      inFlightRef.current = false;
    }
  };

  useEffect(() => {
    if (startedInitialLoadRef.current) return;
    startedInitialLoadRef.current = true;

    if (startWithRetake) {
      void loadRetakeQuiz();
    } else if (!topic.content) {
      void loadTopicContent();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleStartInitialQuiz = () => {
    if (!topic.content) return;
    const shuffled = shuffleQuizQuestions(topic.content.quiz);
    setActiveQuestions(shuffled);
    setSelectedAnswers([null, null, null, null, null]);
    setIsRetakeAttempt(false);
    setCurrentResult(null);
    setPendingSuggestion(null);
    setSuggestionDecision(null);
    setErrorMessage(null);
    setMode("quiz");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleSelectOption = (questionIndex: number, optionIndex: number) => {
    setSelectedAnswers((prev) => {
      const next = [...prev];
      next[questionIndex] = optionIndex;
      return next;
    });
  };

  const allAnswered =
    activeQuestions.length === 5 &&
    selectedAnswers.length === 5 &&
    selectedAnswers.every((ans) => ans !== null);

  const handleSubmitQuiz = () => {
    if (!allAnswered) return;

    const chosen = selectedAnswers as number[];
    let score = 0;
    const missedSet = new Set<string>();

    activeQuestions.forEach((q, idx) => {
      if (chosen[idx] === q.correctIndex) {
        score += 1;
      } else if (q.concept.trim()) {
        missedSet.add(q.concept.trim());
      }
    });

    const missedConcepts = Array.from(missedSet);
    const result: QuizAttemptResult = {
      score,
      total: activeQuestions.length,
      questions: activeQuestions,
      selectedIndices: chosen,
      missedConcepts,
      completedAt: Date.now(),
      isRetake: isRetakeAttempt,
    };

    // Determine agent suggestion BEFORE updating plan state.
    const alreadyHasWaitingRevision = hasWaitingRevision(plan, topic.id);

    setCurrentResult(result);
    setSuggestionDecision(null);

    if (score <= 2 && !alreadyHasWaitingRevision) {
      const suggestedDate = pickRevisionDate(plan);
      setPendingSuggestion({
        id: `sug-${topic.id}-${Date.now()}`,
        topicId: topic.id,
        topicTitle: topic.title,
        score,
        total: result.total,
        missedConcepts,
        suggestedDate,
        minutes: 30,
        createdAt: Date.now(),
      });
    } else {
      setPendingSuggestion(null);
    }

    onCompleteQuiz(topic.id, result);
    setMode("results");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleAccept = () => {
    if (!pendingSuggestion || suggestionDecision !== null) return;
    setSuggestionDecision("accepted");
    onAcceptSuggestion(pendingSuggestion);
  };

  const handleDecline = () => {
    if (!pendingSuggestion || suggestionDecision !== null) return;
    setSuggestionDecision("declined");
    onDeclineSuggestion(pendingSuggestion);
  };

  const waitingRevision = plan.revisions.find(
    (r) => r.topicId === topic.id && !r.done
  );

  const canRetakeFromStatus =
    topic.status === "Weak" || topic.status === "Okay";

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-6 sm:px-6 lg:py-8">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-[#DDD7CB] bg-[#FFFFFF] px-4 py-2 text-sm font-semibold text-[#131313] whitespace-nowrap transition-colors hover:border-[#1E3BD8] hover:text-[#1E3BD8]"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        <span>Back to plan</span>
      </button>

      {/* Topic Header */}
      <header className="mt-4 rounded-xl border border-[#DDD7CB] bg-[#FFFFFF] p-5 sm:p-6">
        <h1 className="break-words text-2xl font-extrabold tracking-tight text-[#131313] sm:text-3xl">
          {topic.title}
        </h1>
        <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-[#52504A] tabular-nums">
          {topic.unit && (
            <>
              <span>{topic.unit}</span>
              <span aria-hidden="true">·</span>
            </>
          )}
          <span>{topic.difficulty}</span>
          <span aria-hidden="true">·</span>
          <span>{topic.minutes} min</span>
          <span aria-hidden="true">·</span>
          <span>{formatDisplayDate(topic.dayDate)}</span>
          <span aria-hidden="true">·</span>
          <StatusText status={topic.status} />
        </p>
      </header>

      {/* Loading States */}
      {mode === "loading-content" && (
        <section
          aria-live="polite"
          className="mt-6 flex flex-col items-center justify-center rounded-xl border border-[#DDD7CB] bg-[#FFFFFF] px-6 py-12 text-center"
        >
          <Loader2
            className="h-7 w-7 animate-spin text-[#1E3BD8]"
            aria-hidden="true"
          />
          <p className="mt-4 text-base font-semibold text-[#131313]">
            Writing your notes and quiz...
          </p>
          <p className="mt-1 text-sm text-[#52504A]">
            This usually takes a few seconds.
          </p>
        </section>
      )}

      {mode === "loading-retake" && (
        <section
          aria-live="polite"
          className="mt-6 flex flex-col items-center justify-center rounded-xl border border-[#DDD7CB] bg-[#FFFFFF] px-6 py-12 text-center"
        >
          <Loader2
            className="h-7 w-7 animate-spin text-[#1E3BD8]"
            aria-hidden="true"
          />
          <p className="mt-4 text-base font-semibold text-[#131313]">
            Writing 5 new quiz questions...
          </p>
          {topic.missedConcepts.length > 0 && (
            <p className="mt-1 text-sm text-[#52504A]">
              Focusing on: {topic.missedConcepts.join(", ")}
            </p>
          )}
        </section>
      )}

      {/* Error Box */}
      {errorMessage && (
        <div
          role="alert"
          className="mt-6 rounded-xl border border-[#E5B4B4] bg-[#FDF2F2] p-5 text-sm text-[#991B1B]"
        >
          <p className="font-semibold">{errorMessage}</p>
          <div className="mt-3 flex flex-wrap gap-3">
            {retryAction === "content" && (
              <button
                type="button"
                onClick={() => void loadTopicContent()}
                className="min-h-[44px] rounded-lg border border-[#991B1B] bg-[#FFFFFF] px-4 py-2 text-sm font-semibold text-[#991B1B] hover:bg-[#FEE2E2]"
              >
                Try again
              </button>
            )}
            {retryAction === "retake" && (
              <button
                type="button"
                onClick={() => void loadRetakeQuiz()}
                className="min-h-[44px] rounded-lg border border-[#991B1B] bg-[#FFFFFF] px-4 py-2 text-sm font-semibold text-[#991B1B] hover:bg-[#FEE2E2]"
              >
                Try again
              </button>
            )}
            <button
              type="button"
              onClick={onBack}
              className="min-h-[44px] rounded-lg border border-[#DDD7CB] bg-[#FFFFFF] px-4 py-2 text-sm font-semibold text-[#131313] hover:bg-[#F7F4EE]"
            >
              Back to plan
            </button>
          </div>
        </div>
      )}

      {/* Notes View */}
      {mode === "notes" && topic.content && (
        <section className="mt-6 rounded-xl border border-[#DDD7CB] bg-[#FFFFFF] p-5 sm:p-7">
          <div className="space-y-6">
            <div>
              <h2 className="text-lg font-bold text-[#131313]">Summary</h2>
              <p className="mt-2 text-base leading-relaxed text-[#131313]">
                {topic.content.notes.summary}
              </p>
            </div>

            <div className="border-t border-[#ECE7DC] pt-5">
              <h2 className="text-lg font-bold text-[#131313]">Key points</h2>
              <ul className="mt-3 list-disc space-y-2.5 pl-5 text-base leading-relaxed text-[#131313]">
                {topic.content.notes.keyPoints.map((point, idx) => (
                  <li key={idx}>{point}</li>
                ))}
              </ul>
            </div>

            <div className="border-t border-[#ECE7DC] pt-5">
              <h2 className="text-lg font-bold text-[#131313]">Key terms</h2>
              <dl className="mt-3 divide-y divide-[#ECE7DC]">
                {topic.content.notes.keyTerms.map((item, idx) => (
                  <div key={idx} className="py-3 first:pt-0 last:pb-0">
                    <dt className="text-base font-semibold text-[#131313]">
                      {item.term}
                    </dt>
                    <dd className="mt-0.5 text-sm leading-relaxed text-[#52504A]">
                      {item.meaning}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>

            <div className="border-t border-[#ECE7DC] pt-5">
              <h2 className="text-lg font-bold text-[#131313]">Exam tip</h2>
              <p className="mt-2 rounded-lg bg-[#F7F4EE] p-4 text-base leading-relaxed text-[#131313]">
                {topic.content.notes.examTip}
              </p>
            </div>
          </div>

          <div className="mt-7 flex flex-col gap-3 border-t border-[#ECE7DC] pt-5 sm:flex-row sm:flex-wrap">
            <button
              type="button"
              onClick={handleStartInitialQuiz}
              className="min-h-[48px] rounded-lg bg-[#1E3BD8] px-6 py-3 text-base font-semibold text-[#FFFFFF] whitespace-nowrap transition-colors hover:bg-[#172EB0]"
            >
              Start quiz
            </button>

            {canRetakeFromStatus && (
              <button
                type="button"
                onClick={() => void loadRetakeQuiz()}
                className="min-h-[48px] rounded-lg border border-[#1E3BD8] bg-[#FFFFFF] px-5 py-3 text-base font-semibold text-[#1E3BD8] whitespace-nowrap transition-colors hover:bg-[#EEF1FD]"
              >
                Retake quiz
              </button>
            )}

            {topic.lastQuiz && (
              <button
                type="button"
                onClick={() => {
                  setCurrentResult(topic.lastQuiz ?? null);
                  setPendingSuggestion(null);
                  setSuggestionDecision(null);
                  setMode("results");
                }}
                className="min-h-[48px] rounded-lg border border-[#DDD7CB] bg-[#FFFFFF] px-5 py-3 text-sm font-semibold text-[#131313] whitespace-nowrap transition-colors hover:border-[#1E3BD8] hover:text-[#1E3BD8]"
              >
                View last result ({topic.lastQuiz.score} out of{" "}
                {topic.lastQuiz.total})
              </button>
            )}
          </div>
        </section>
      )}

      {/* Quiz View */}
      {mode === "quiz" && activeQuestions.length === 5 && (
        <section className="mt-6 space-y-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-xl font-bold text-[#131313]">
              {isRetakeAttempt ? "Retake quiz" : "Quick quiz"}
            </h2>
            <span className="text-sm text-[#52504A] tabular-nums">
              {selectedAnswers.filter((a) => a !== null).length} of 5 answered
            </span>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSubmitQuiz();
            }}
            className="space-y-4"
          >
            {activeQuestions.map((q, qIdx) => (
              <fieldset
                key={qIdx}
                className="rounded-xl border border-[#DDD7CB] bg-[#FFFFFF] p-5"
              >
                <legend className="text-base font-semibold leading-snug text-[#131313]">
                  {qIdx + 1}. {q.question}
                </legend>
                <div className="mt-4 space-y-2.5">
                  {q.options.map((opt, oIdx) => {
                    const checked = selectedAnswers[qIdx] === oIdx;
                    return (
                      <label
                        key={oIdx}
                        className={`flex min-h-[48px] cursor-pointer items-center gap-3 rounded-lg border px-4 py-3 text-sm leading-snug transition-colors ${
                          checked
                            ? "border-[#1E3BD8] bg-[#EEF1FD] font-semibold text-[#131313]"
                            : "border-[#DDD7CB] bg-[#FFFFFF] text-[#131313] hover:bg-[#F7F4EE]"
                        }`}
                      >
                        <input
                          type="radio"
                          name={`question-${qIdx}`}
                          checked={checked}
                          onChange={() => handleSelectOption(qIdx, oIdx)}
                          className="h-4 w-4 shrink-0 accent-[#1E3BD8]"
                        />
                        <span className="min-w-0 break-words">{opt}</span>
                      </label>
                    );
                  })}
                </div>
              </fieldset>
            ))}

            <div className="flex flex-col gap-3 pt-2 sm:flex-row">
              <button
                type="submit"
                disabled={!allAnswered}
                className="min-h-[48px] rounded-lg bg-[#1E3BD8] px-6 py-3 text-base font-semibold text-[#FFFFFF] whitespace-nowrap transition-colors hover:bg-[#172EB0] disabled:cursor-not-allowed disabled:opacity-45"
              >
                Submit
              </button>
              {topic.content && (
                <button
                  type="button"
                  onClick={() => setMode("notes")}
                  className="min-h-[48px] rounded-lg border border-[#DDD7CB] bg-[#FFFFFF] px-5 py-3 text-sm font-semibold text-[#131313] whitespace-nowrap hover:bg-[#F7F4EE]"
                >
                  Back to notes
                </button>
              )}
            </div>
          </form>
        </section>
      )}

      {/* Results & Agent Suggestion View */}
      {mode === "results" && currentResult && (
        <section className="mt-6 space-y-6">
          {/* Score Card */}
          <div className="rounded-xl border border-[#DDD7CB] bg-[#FFFFFF] p-5 sm:p-6">
            <h2 className="text-2xl font-extrabold text-[#131313] tabular-nums">
              You scored {currentResult.score} out of {currentResult.total}
            </h2>
            <p className="mt-1.5 text-sm text-[#52504A]">
              Topic status:{" "}
              <StatusText status={getStatusFromScore(currentResult.score)} />
            </p>

            {/* Agent Response */}
            <div className="mt-5 border-t border-[#ECE7DC] pt-5">
              {currentResult.score >= 3 ? (
                <p className="text-base font-semibold text-[#15803D]">
                  Good. This topic is on track.
                </p>
              ) : pendingSuggestion ? (
                <div className="rounded-lg border border-[#1E3BD8] bg-[#F5F7FF] p-4 sm:p-5">
                  {(() => {
                    const text = buildAgentSuggestionText(pendingSuggestion);
                    return (
                      <div className="space-y-2 text-sm leading-relaxed text-[#131313] sm:text-base">
                        <p>
                          <span className="font-bold">Noticed:</span>{" "}
                          {text.noticed}
                        </p>
                        <p>
                          <span className="font-bold">Suggestion:</span>{" "}
                          {text.suggestionLine}
                        </p>
                        <p>
                          <span className="font-bold">Question:</span>{" "}
                          {text.question}
                        </p>
                      </div>
                    );
                  })()}

                  {suggestionDecision === null ? (
                    <div className="mt-4 flex flex-col gap-2.5 sm:flex-row">
                      <button
                        type="button"
                        onClick={handleAccept}
                        className="min-h-[44px] rounded-lg bg-[#1E3BD8] px-4 py-2.5 text-sm font-semibold text-[#FFFFFF] whitespace-nowrap transition-colors hover:bg-[#172EB0]"
                      >
                        Yes, update my plan
                      </button>
                      <button
                        type="button"
                        onClick={handleDecline}
                        className="min-h-[44px] rounded-lg border border-[#C8C0B2] bg-[#FFFFFF] px-4 py-2.5 text-sm font-semibold text-[#131313] whitespace-nowrap transition-colors hover:bg-[#F7F4EE]"
                      >
                        No, keep my plan
                      </button>
                    </div>
                  ) : suggestionDecision === "accepted" ? (
                    <p className="mt-4 text-sm font-semibold text-[#15803D]">
                      Updated. Added a 30-minute revision on{" "}
                      {formatDisplayDate(pendingSuggestion.suggestedDate)}.
                    </p>
                  ) : (
                    <p className="mt-4 text-sm font-semibold text-[#52504A]">
                      No change made. Your plan stays the same.
                    </p>
                  )}
                </div>
              ) : waitingRevision ? (
                <p className="text-sm font-medium text-[#52504A]">
                  A 30-minute revision for this topic is already waiting on{" "}
                  {formatDisplayDate(waitingRevision.dayDate)}. No extra revision
                  was added.
                </p>
              ) : null}
            </div>

            <div className="mt-5 flex flex-col gap-2.5 sm:flex-row sm:flex-wrap">
              {(currentResult.score <= 3 || canRetakeFromStatus) && (
                <button
                  type="button"
                  onClick={() => void loadRetakeQuiz()}
                  className="min-h-[44px] rounded-lg bg-[#1E3BD8] px-5 py-2.5 text-sm font-semibold text-[#FFFFFF] whitespace-nowrap transition-colors hover:bg-[#172EB0]"
                >
                  Retake quiz
                </button>
              )}
              {topic.content && (
                <button
                  type="button"
                  onClick={() => setMode("notes")}
                  className="min-h-[44px] rounded-lg border border-[#DDD7CB] bg-[#FFFFFF] px-5 py-2.5 text-sm font-semibold text-[#131313] whitespace-nowrap hover:bg-[#F7F4EE]"
                >
                  Read notes again
                </button>
              )}
              <button
                type="button"
                onClick={onBack}
                className="min-h-[44px] rounded-lg border border-[#DDD7CB] bg-[#FFFFFF] px-5 py-2.5 text-sm font-semibold text-[#131313] whitespace-nowrap hover:bg-[#F7F4EE]"
              >
                Back to plan
              </button>
            </div>
          </div>

          {/* Question-by-question review */}
          <div className="space-y-4">
            <h3 className="text-lg font-bold text-[#131313]">Answer review</h3>
            {currentResult.questions.map((q, idx) => {
              const userIdx = currentResult.selectedIndices[idx];
              const isCorrect = userIdx === q.correctIndex;
              return (
                <article
                  key={idx}
                  className="rounded-xl border border-[#DDD7CB] bg-[#FFFFFF] p-5"
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h4 className="text-base font-semibold leading-snug text-[#131313]">
                      {idx + 1}. {q.question}
                    </h4>
                    <span
                      className={`text-sm font-semibold whitespace-nowrap ${
                        isCorrect ? "text-[#15803D]" : "text-[#B91C1C]"
                      }`}
                    >
                      {isCorrect ? "Correct" : "Incorrect"}
                    </span>
                  </div>

                  <dl className="mt-3 space-y-1.5 text-sm">
                    <div>
                      <dt className="inline font-semibold text-[#52504A]">
                        Your answer:{" "}
                      </dt>
                      <dd
                        className={`inline font-medium ${
                          isCorrect ? "text-[#15803D]" : "text-[#B91C1C]"
                        }`}
                      >
                        {q.options[userIdx] ?? "Not answered"}
                      </dd>
                    </div>
                    {!isCorrect && (
                      <div>
                        <dt className="inline font-semibold text-[#52504A]">
                          Correct answer:{" "}
                        </dt>
                        <dd className="inline font-medium text-[#15803D]">
                          {q.options[q.correctIndex]}
                        </dd>
                      </div>
                    )}
                    <div className="pt-1 text-[#131313]">
                      <dt className="inline font-semibold">Why: </dt>
                      <dd className="inline text-[#52504A]">{q.explanation}</dd>
                    </div>
                  </dl>
                </article>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
