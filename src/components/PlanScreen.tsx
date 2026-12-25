import { useState } from "react";
import { ArrowRight } from "lucide-react";
import {
  diffDaysLocal,
  formatDisplayDate,
  formatMinutes,
  formatTimestamp,
  getLocalDateStr,
} from "../lib/dates.ts";
import {
  getPlannedMinutesForDay,
  getRevisionDayTopics,
  isTopicDone,
} from "../lib/planner.ts";
import { TIME_SHORT_MESSAGE } from "../lib/sample.ts";
import type { StudyPlan, TopicItem } from "../types.ts";
import { StatusText } from "./StatusText.tsx";

interface PlanScreenProps {
  plan: StudyPlan;
  onStudyTopic: (topicId: string) => void;
  onRetakeFromRevision: (topicId: string) => void;
  onDeletePlan: () => void;
}

export function PlanScreen({
  plan,
  onStudyTopic,
  onRetakeFromRevision,
  onDeletePlan,
}: PlanScreenProps) {
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  const today = getLocalDateStr();
  const daysLeft = Math.max(0, diffDaysLocal(today, plan.examDate));
  const totalTopics = plan.topics.length;
  const doneTopics = plan.topics.filter((t) => isTopicDone(t.status)).length;
  const progressPct = totalTopics > 0 ? Math.round((doneTopics / totalTopics) * 100) : 0;

  const revisionDayTopics = getRevisionDayTopics(plan);
  const newestFirstActivity = [...plan.agentActivity].sort(
    (a, b) => b.timestamp - a.timestamp
  );

  const topicMap = new Map<string, TopicItem>();
  for (const t of plan.topics) {
    topicMap.set(t.id, t);
  }

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6 lg:py-8">
      {/* Summary Header Card */}
      <section className="rounded-xl border border-[#DDD7CB] bg-[#FFFFFF] p-5 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <h1 className="break-words text-2xl font-extrabold tracking-tight text-[#131313] sm:text-3xl">
              {plan.subject}
            </h1>
            <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-[#52504A] tabular-nums">
              <span>
                Exam: {formatDisplayDate(plan.examDate)}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-semibold text-[#131313]">
                {daysLeft === 0
                  ? "Exam day"
                  : daysLeft === 1
                  ? "1 day left"
                  : `${daysLeft} days left`}
              </span>
              <span aria-hidden="true">·</span>
              <span>{plan.hoursPerDay} hr/day</span>
            </p>
          </div>

          <div className="shrink-0">
            {!confirmingDelete ? (
              <button
                type="button"
                onClick={() => setConfirmingDelete(true)}
                className="min-h-[44px] rounded-lg border border-[#DDD7CB] bg-[#FFFFFF] px-4 py-2 text-sm font-semibold text-[#131313] whitespace-nowrap transition-colors hover:border-[#B91C1C] hover:text-[#B91C1C]"
              >
                Start over
              </button>
            ) : (
              <div
                role="dialog"
                aria-label="Confirm delete plan"
                className="rounded-lg border border-[#E5B4B4] bg-[#FDF2F2] p-3"
              >
                <p className="text-sm font-semibold text-[#991B1B]">
                  Delete this plan?
                </p>
                <div className="mt-2.5 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmingDelete(false);
                      onDeletePlan();
                    }}
                    className="min-h-[44px] rounded-lg bg-[#B91C1C] px-4 py-2 text-sm font-semibold text-[#FFFFFF] whitespace-nowrap hover:bg-[#991B1B]"
                  >
                    Yes, delete
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmingDelete(false)}
                    className="min-h-[44px] rounded-lg border border-[#C8C0B2] bg-[#FFFFFF] px-4 py-2 text-sm font-semibold text-[#131313] whitespace-nowrap hover:bg-[#F7F4EE]"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Progress Bar */}
        <div className="mt-5">
          <div className="flex items-baseline justify-between gap-2 text-sm">
            <span className="font-semibold text-[#131313] tabular-nums">
              {doneTopics} of {totalTopics} topics done
            </span>
            <span className="tabular-nums text-[#52504A]">{progressPct}%</span>
          </div>
          <div
            className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-[#ECE7DC]"
            role="progressbar"
            aria-valuenow={doneTopics}
            aria-valuemin={0}
            aria-valuemax={totalTopics}
            aria-label={`${doneTopics} of ${totalTopics} topics done`}
          >
            <div
              className="h-full bg-[#1E3BD8] transition-all duration-200"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>

        {plan.timeWasTightened && (
          <p className="mt-4 rounded-lg border border-[#E7C98A] bg-[#FEF8EC] px-4 py-3 text-sm font-medium text-[#92400E]">
            {TIME_SHORT_MESSAGE}
          </p>
        )}
      </section>

      {/* Main Content Grid: Day cards + Agent Activity */}
      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
        {/* Day-by-Day Plan */}
        <section className="space-y-4 lg:col-span-8" aria-label="Study schedule">
          <h2 className="text-lg font-bold text-[#131313]">Your study days</h2>

          {plan.studyDays.map((day) => {
            const isToday = day.date === today;
            const dayTopics = plan.topics.filter((t) => t.dayDate === day.date);
            const dayRevisions = plan.revisions.filter(
              (r) => r.dayDate === day.date
            );
            const totalMinutes = getPlannedMinutesForDay(plan, day.date);

            return (
              <article
                key={day.date}
                className={`overflow-hidden rounded-xl border bg-[#FFFFFF] ${
                  isToday ? "border-[#1E3BD8] border-2" : "border-[#DDD7CB]"
                }`}
              >
                <div
                  className={`flex flex-wrap items-center justify-between gap-2 px-4 py-3.5 sm:px-5 ${
                    isToday
                      ? "bg-[#1E3BD8] text-[#FFFFFF]"
                      : "border-b border-[#ECE7DC] bg-[#FFFFFF] text-[#131313]"
                  }`}
                >
                  <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                    <h3 className="text-base font-bold tabular-nums">
                      {formatDisplayDate(day.date)}
                    </h3>
                    {isToday && (
                      <span className="text-xs font-semibold text-[#E8ECFF]">
                        Today
                      </span>
                    )}
                    {day.kind === "revision" && (
                      <span
                        className={`text-xs font-semibold ${
                          isToday ? "text-[#E8ECFF]" : "text-[#52504A]"
                        }`}
                      >
                        Revision day
                      </span>
                    )}
                  </div>
                  <span
                    className={`text-sm font-medium tabular-nums ${
                      isToday ? "text-[#FFFFFF]" : "text-[#52504A]"
                    }`}
                  >
                    {day.kind === "revision"
                      ? dayRevisions.some((r) => !r.done)
                        ? formatMinutes(totalMinutes)
                        : "Open revision"
                      : formatMinutes(totalMinutes)}
                  </span>
                </div>

                <div className="divide-y divide-[#ECE7DC] px-4 sm:px-5">
                  {day.kind === "learning" &&
                    dayTopics.length === 0 &&
                    dayRevisions.length === 0 && (
                      <p className="py-4 text-sm text-[#52504A]">
                        Light day. Revise or rest.
                      </p>
                    )}

                  {day.kind === "learning" &&
                    dayTopics.map((topic) => (
                      <div
                        key={topic.id}
                        className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="min-w-0">
                          <h4 className="break-words text-base font-semibold text-[#131313]">
                            {topic.title}
                          </h4>
                          <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm text-[#52504A] tabular-nums">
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
                            <StatusText status={topic.status} />
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => onStudyTopic(topic.id)}
                          className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-lg bg-[#1E3BD8] px-4 py-2 text-sm font-semibold text-[#FFFFFF] whitespace-nowrap transition-colors hover:bg-[#172EB0]"
                        >
                          <span>Study</span>
                          <ArrowRight className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                    ))}

                  {/* Agent-added 30-minute revision items on this date */}
                  {dayRevisions.map((rev) => {
                    const linkedTopic = topicMap.get(rev.topicId);
                    const status = linkedTopic?.status ?? "Weak";
                    return (
                      <div
                        key={rev.id}
                        className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="min-w-0">
                          <h4 className="break-words text-base font-semibold text-[#131313]">
                            Revision: {rev.topicTitle}
                          </h4>
                          <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm text-[#52504A] tabular-nums">
                            <span className="font-semibold text-[#1E3BD8]">
                              Added by agent
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>{rev.minutes} min</span>
                            <span aria-hidden="true">·</span>
                            {rev.done ? (
                              <span className="font-semibold text-[#15803D]">
                                Done
                              </span>
                            ) : (
                              <StatusText status={status} />
                            )}
                          </p>
                        </div>
                        {rev.done ? (
                          <span className="min-h-[44px] shrink-0 content-center text-sm font-semibold text-[#15803D] whitespace-nowrap">
                            Completed
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onRetakeFromRevision(rev.topicId)}
                            className="inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-lg border border-[#1E3BD8] bg-[#FFFFFF] px-4 py-2 text-sm font-semibold text-[#1E3BD8] whitespace-nowrap transition-colors hover:bg-[#EEF1FD]"
                          >
                            Retake quiz
                          </button>
                        )}
                      </div>
                    );
                  })}

                  {/* Revision day dynamic topic review list */}
                  {day.kind === "revision" && (
                    <div className="py-4">
                      {revisionDayTopics.length === 0 ? (
                        <p className="text-sm text-[#52504A]">
                          All topics are Strong. Do a quick final scan before the exam.
                        </p>
                      ) : (
                        <>
                          <p className="text-sm text-[#52504A]">
                            Weak and Not started topics are listed first, then Okay topics.
                          </p>
                          <ul className="mt-2 divide-y divide-[#ECE7DC]">
                            {revisionDayTopics.map((topic) => (
                              <li
                                key={`rev-list-${day.date}-${topic.id}`}
                                className="flex flex-col gap-2.5 py-3 sm:flex-row sm:items-center sm:justify-between"
                              >
                                <div className="min-w-0">
                                  <p className="break-words text-sm font-semibold text-[#131313]">
                                    {topic.title}
                                  </p>
                                  <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-[#52504A]">
                                    {topic.unit && (
                                      <>
                                        <span>{topic.unit}</span>
                                        <span aria-hidden="true">·</span>
                                      </>
                                    )}
                                    <StatusText status={topic.status} />
                                  </p>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => onStudyTopic(topic.id)}
                                  className="min-h-[44px] shrink-0 rounded-lg border border-[#DDD7CB] bg-[#FFFFFF] px-4 py-2 text-sm font-semibold text-[#131313] whitespace-nowrap transition-colors hover:border-[#1E3BD8] hover:text-[#1E3BD8]"
                                >
                                  Study
                                </button>
                              </li>
                            ))}
                          </ul>
                        </>
                      )}
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </section>

        {/* Agent Activity Sidebar */}
        <aside className="lg:col-span-4" aria-label="Agent activity">
          <div className="rounded-xl border border-[#DDD7CB] bg-[#FFFFFF] p-5">
            <h2 className="text-lg font-bold text-[#131313]">Agent activity</h2>
            {newestFirstActivity.length === 0 ? (
              <p className="mt-3 text-sm leading-relaxed text-[#52504A]">
                When you finish a quiz with 2 out of 5 or lower, the agent will
                suggest a 30-minute revision here and ask before changing your
                plan.
              </p>
            ) : (
              <ul className="mt-3 divide-y divide-[#ECE7DC]">
                {newestFirstActivity.map((entry) => (
                  <li key={entry.id} className="py-4 first:pt-1 last:pb-0">
                    <p className="text-xs text-[#52504A] tabular-nums">
                      {formatTimestamp(entry.timestamp)}
                    </p>
                    <p className="mt-1.5 text-sm leading-relaxed text-[#131313]">
                      <span className="font-semibold">Noticed:</span>{" "}
                      {entry.noticed}
                    </p>
                    <p className="mt-1 text-sm leading-relaxed text-[#131313]">
                      <span className="font-semibold">Suggested:</span>{" "}
                      {entry.suggestion}
                    </p>
                    <p className="mt-1.5 text-sm font-semibold">
                      Your choice:{" "}
                      <span
                        className={
                          entry.choice === "accepted"
                            ? "text-[#15803D]"
                            : "text-[#52504A]"
                        }
                      >
                        {entry.choice === "accepted"
                          ? "Yes, updated plan"
                          : "No, kept plan"}
                      </span>
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
