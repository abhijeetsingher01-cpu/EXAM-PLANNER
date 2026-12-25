import { useState, type FormEvent } from "react";
import { Loader2 } from "lucide-react";
import {
  addDaysLocal,
  diffDaysLocal,
  formatDisplayDate,
  getLocalDateStr,
  isValidDateStr,
} from "../lib/dates.ts";
import {
  NOT_SYLLABUS_MESSAGE,
  SAMPLE_DAYS_AHEAD,
  SAMPLE_HOURS_PER_DAY,
  SAMPLE_SUBJECT,
  SAMPLE_SYLLABUS,
} from "../lib/sample.ts";
import { parseSyllabus } from "../lib/api.ts";
import { buildStudyPlan } from "../lib/planner.ts";
import type { StudyPlan } from "../types.ts";

interface SetupScreenProps {
  onPlanCreated: (plan: StudyPlan) => void;
}

export function SetupScreen({ onPlanCreated }: SetupScreenProps) {
  const today = getLocalDateStr();
  const minDate = addDaysLocal(today, 1);
  const maxDate = addDaysLocal(today, 90);

  const [subject, setSubject] = useState("");
  const [syllabus, setSyllabus] = useState("");
  const [examDate, setExamDate] = useState(addDaysLocal(today, SAMPLE_DAYS_AHEAD));
  const [hoursPerDay, setHoursPerDay] = useState<number>(SAMPLE_HOURS_PER_DAY);

  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [canRetry, setCanRetry] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  const syllabusLength = syllabus.trim().length;

  const handleFillSample = () => {
    setSubject(SAMPLE_SUBJECT);
    setSyllabus(SAMPLE_SYLLABUS);
    setExamDate(addDaysLocal(getLocalDateStr(), SAMPLE_DAYS_AHEAD));
    setHoursPerDay(SAMPLE_HOURS_PER_DAY);
    setErrorMessage(null);
    setCanRetry(false);
  };

  const validateForm = (): string | null => {
    const trimmedSubject = subject.trim();
    if (!trimmedSubject) {
      return "Please enter the subject name.";
    }
    const trimmedSyllabus = syllabus.trim();
    if (trimmedSyllabus.length < 40) {
      return "Please paste at least 40 characters of your syllabus.";
    }
    if (trimmedSyllabus.length > 8000) {
      return "Your syllabus is too long. Please keep it under 8000 characters.";
    }
    const currentToday = getLocalDateStr();
    const min = addDaysLocal(currentToday, 1);
    const max = addDaysLocal(currentToday, 90);
    if (!isValidDateStr(examDate)) {
      return "Please choose a valid exam date.";
    }
    if (diffDaysLocal(min, examDate) < 0 || diffDaysLocal(examDate, max) < 0) {
      return `Please choose an exam date between tomorrow (${formatDisplayDate(
        min
      )}) and ${formatDisplayDate(max)}.`;
    }
    if (!Number.isFinite(hoursPerDay) || hoursPerDay < 1 || hoursPerDay > 8) {
      return "Study hours per day must be between 1 and 8.";
    }
    return null;
  };

  const submitSyllabus = async () => {
    if (isLoading) return;
    const validationError = validateForm();
    if (validationError) {
      setErrorMessage(validationError);
      setCanRetry(false);
      return;
    }

    setErrorMessage(null);
    setCanRetry(false);
    setIsLoading(true);

    try {
      const result = await parseSyllabus({
        subject: subject.trim(),
        syllabus: syllabus.trim(),
      });

      if (!result.isSyllabus) {
        setErrorMessage(NOT_SYLLABUS_MESSAGE);
        setCanRetry(false);
        return;
      }

      const plan = buildStudyPlan({
        subject: subject.trim(),
        examDate,
        hoursPerDay: Math.round(hoursPerDay),
        rawTopics: result.topics,
        today: getLocalDateStr(),
      });

      onPlanCreated(plan);
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Could not read your syllabus right now. Please try again.";
      setErrorMessage(message);
      setCanRetry(true);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    void submitSyllabus();
  };

  const daysUntilExam = isValidDateStr(examDate)
    ? diffDaysLocal(today, examDate)
    : null;

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6 lg:py-12">
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-start">
        <section className="lg:col-span-5">
          <h1 className="text-3xl font-extrabold tracking-tight text-[#131313] sm:text-4xl">
            Turn your syllabus into a clear study plan
          </h1>
          <p className="mt-4 max-w-[46ch] text-base leading-relaxed text-[#52504A]">
            Paste one subject syllabus and pick your exam date. Get daily study
            blocks, short notes, and a 5-question quiz for every topic.
          </p>

          <div className="mt-8 border-t border-[#DDD7CB] pt-6">
            <h2 className="text-sm font-bold text-[#131313]">How it works</h2>
            <ol className="mt-3 space-y-3 text-sm leading-relaxed text-[#52504A]">
              <li>
                <span className="font-semibold text-[#131313]">1. Paste one syllabus.</span>{" "}
                Your topics stay in syllabus order with time spread evenly before
                your exam.
              </li>
              <li>
                <span className="font-semibold text-[#131313]">2. Study and take a quiz.</span>{" "}
                Read short notes and answer 5 questions per topic.
              </li>
              <li>
                <span className="font-semibold text-[#131313]">3. Approve revisions.</span>{" "}
                If a topic is weak, the planner suggests a 30-minute revision and
                waits for your yes.
              </li>
            </ol>
          </div>
        </section>

        <section className="lg:col-span-7">
          <form
            onSubmit={handleSubmit}
            noValidate
            className="rounded-xl border border-[#DDD7CB] bg-[#FFFFFF] p-5 sm:p-7"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#DDD7CB] pb-4">
              <h2 className="text-lg font-bold text-[#131313]">Set up your exam</h2>
              <button
                type="button"
                onClick={handleFillSample}
                disabled={isLoading}
                className="min-h-[44px] rounded-lg border border-[#DDD7CB] bg-[#FFFFFF] px-4 py-2 text-sm font-semibold text-[#131313] whitespace-nowrap transition-colors hover:border-[#1E3BD8] hover:text-[#1E3BD8] disabled:cursor-not-allowed disabled:opacity-50"
              >
                Try a sample
              </button>
            </div>

            <div className="mt-5 space-y-5">
              <div>
                <label
                  htmlFor="subject-name"
                  className="block text-sm font-semibold text-[#131313]"
                >
                  Subject name
                </label>
                <input
                  id="subject-name"
                  type="text"
                  required
                  maxLength={120}
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  disabled={isLoading}
                  placeholder="For example: Operating Systems"
                  className="mt-1.5 min-h-[44px] w-full rounded-lg border border-[#C8C0B2] bg-[#FFFFFF] px-3.5 py-2.5 text-base text-[#131313] placeholder:text-[#7A766D] focus:border-[#1E3BD8] disabled:bg-[#F7F4EE]"
                />
              </div>

              <div>
                <div className="flex items-baseline justify-between gap-2">
                  <label
                    htmlFor="syllabus-text"
                    className="block text-sm font-semibold text-[#131313]"
                  >
                    Syllabus
                  </label>
                  <span className="tabular-nums text-xs text-[#52504A]">
                    {syllabusLength} / 8000 characters
                  </span>
                </div>
                <p
                  id="syllabus-helper"
                  className="mt-1 text-xs leading-relaxed text-[#52504A]"
                >
                  Paste only the syllabus. No marks, phone numbers or personal details.
                </p>
                <textarea
                  id="syllabus-text"
                  aria-describedby="syllabus-helper"
                  required
                  rows={7}
                  maxLength={8000}
                  value={syllabus}
                  onChange={(e) => setSyllabus(e.target.value)}
                  disabled={isLoading}
                  placeholder="Unit 1: ...&#10;Unit 2: ..."
                  className="mt-2 w-full rounded-lg border border-[#C8C0B2] bg-[#FFFFFF] px-3.5 py-3 text-base leading-relaxed text-[#131313] placeholder:text-[#7A766D] focus:border-[#1E3BD8] disabled:bg-[#F7F4EE]"
                />
              </div>

              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="exam-date"
                    className="block text-sm font-semibold text-[#131313]"
                  >
                    Exam date
                  </label>
                  <input
                    id="exam-date"
                    type="date"
                    required
                    min={minDate}
                    max={maxDate}
                    value={examDate}
                    onChange={(e) => setExamDate(e.target.value)}
                    disabled={isLoading}
                    className="mt-1.5 min-h-[44px] w-full rounded-lg border border-[#C8C0B2] bg-[#FFFFFF] px-3.5 py-2.5 text-base text-[#131313] tabular-nums focus:border-[#1E3BD8] disabled:bg-[#F7F4EE]"
                  />
                  {daysUntilExam !== null && daysUntilExam >= 1 && daysUntilExam <= 90 && (
                    <p className="mt-1 text-xs text-[#52504A] tabular-nums">
                      {daysUntilExam === 1
                        ? "1 study day before exam"
                        : `${daysUntilExam} study days before exam`}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="hours-per-day"
                    className="block text-sm font-semibold text-[#131313]"
                  >
                    Study hours per day
                  </label>
                  <select
                    id="hours-per-day"
                    value={hoursPerDay}
                    onChange={(e) => setHoursPerDay(Number(e.target.value))}
                    disabled={isLoading}
                    className="mt-1.5 min-h-[44px] w-full rounded-lg border border-[#C8C0B2] bg-[#FFFFFF] px-3.5 py-2.5 text-base text-[#131313] tabular-nums focus:border-[#1E3BD8] disabled:bg-[#F7F4EE]"
                  >
                    {[1, 2, 3, 4, 5, 6, 7, 8].map((h) => (
                      <option key={h} value={h}>
                        {h} {h === 1 ? "hour" : "hours"} per day
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {errorMessage && (
                <div
                  role="alert"
                  className="rounded-lg border border-[#E5B4B4] bg-[#FDF2F2] px-4 py-3 text-sm text-[#991B1B]"
                >
                  <p className="font-medium">{errorMessage}</p>
                  {canRetry && (
                    <button
                      type="button"
                      onClick={() => void submitSyllabus()}
                      className="mt-3 min-h-[44px] rounded-lg border border-[#991B1B] bg-[#FFFFFF] px-4 py-2 text-sm font-semibold text-[#991B1B] hover:bg-[#FEE2E2]"
                    >
                      Try again
                    </button>
                  )}
                </div>
              )}

              <button
                type="submit"
                disabled={isLoading}
                className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-lg bg-[#1E3BD8] px-5 py-3 text-base font-semibold text-[#FFFFFF] transition-colors hover:bg-[#172EB0] disabled:cursor-not-allowed disabled:opacity-75"
              >
                {isLoading ? (
                  <>
                    <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
                    <span>Reading your syllabus...</span>
                  </>
                ) : (
                  <span>Make my plan</span>
                )}
              </button>
            </div>
          </form>
        </section>
      </div>
    </div>
  );
}
