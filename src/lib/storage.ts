import type { StudyPlan } from "../types.ts";

const STORAGE_KEY = "exam_planner_agent_plan_v1";

let memoryPlan: StudyPlan | null = null;

function isLocalStorageAvailable(): boolean {
  try {
    const testKey = "__epa_test__";
    window.localStorage.setItem(testKey, "1");
    window.localStorage.removeItem(testKey);
    return true;
  } catch {
    return false;
  }
}

export function loadPlan(): StudyPlan | null {
  if (typeof window === "undefined") return memoryPlan;
  if (!isLocalStorageAvailable()) return memoryPlan;

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object") return null;
    const obj = parsed as Partial<StudyPlan>;
    if (
      typeof obj.subject !== "string" ||
      typeof obj.examDate !== "string" ||
      !Array.isArray(obj.studyDays) ||
      !Array.isArray(obj.topics)
    ) {
      return null;
    }
    const normalized: StudyPlan = {
      subject: obj.subject,
      examDate: obj.examDate,
      hoursPerDay: typeof obj.hoursPerDay === "number" ? obj.hoursPerDay : 2,
      createdAtDate:
        typeof obj.createdAtDate === "string" ? obj.createdAtDate : obj.examDate,
      timeWasTightened: Boolean(obj.timeWasTightened),
      studyDays: obj.studyDays,
      topics: obj.topics,
      revisions: Array.isArray(obj.revisions) ? obj.revisions : [],
      agentActivity: Array.isArray(obj.agentActivity) ? obj.agentActivity : [],
    };
    memoryPlan = normalized;
    return normalized;
  } catch {
    return memoryPlan;
  }
}

export function savePlan(plan: StudyPlan): void {
  memoryPlan = plan;
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(plan));
  } catch {
    // Keep working in memory when localStorage is blocked or full.
  }
}

export function clearPlan(): void {
  memoryPlan = null;
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore storage errors.
  }
}
