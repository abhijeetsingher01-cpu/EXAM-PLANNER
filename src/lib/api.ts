import type {
  QuizQuestion,
  RawSyllabusTopic,
  TopicContent,
} from "../types.ts";

export interface ParseSyllabusResult {
  isSyllabus: boolean;
  topics: RawSyllabusTopic[];
}

export class ApiError extends Error {
  status: number;
  code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

async function postJson<T>(url: string, body: unknown): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    throw new ApiError(
      "Could not connect right now. Check your internet connection and try again.",
      0,
      "NETWORK_ERROR"
    );
  }

  let data: unknown = null;
  try {
    data = await response.json();
  } catch {
    throw new ApiError(
      "The server sent an unexpected reply. Please try again.",
      response.status,
      "INVALID_FORMAT"
    );
  }

  if (!response.ok) {
    const errObj =
      data && typeof data === "object"
        ? (data as { error?: unknown; code?: unknown })
        : {};
    const message =
      typeof errObj.error === "string" && errObj.error.trim()
        ? errObj.error
        : "Something went wrong. Please try again.";
    const code = typeof errObj.code === "string" ? errObj.code : undefined;
    throw new ApiError(message, response.status, code);
  }

  return data as T;
}

export function parseSyllabus(params: {
  subject: string;
  syllabus: string;
}): Promise<ParseSyllabusResult> {
  return postJson<ParseSyllabusResult>("/api/parse-syllabus", params);
}

export function fetchTopicContent(params: {
  subject: string;
  topicTitle: string;
  unit: string;
}): Promise<TopicContent> {
  return postJson<TopicContent>("/api/topic-content", params);
}

export function fetchRetakeQuiz(params: {
  subject: string;
  topicTitle: string;
  unit: string;
  missedConcepts: string[];
}): Promise<{ quiz: QuizQuestion[] }> {
  return postJson<{ quiz: QuizQuestion[] }>("/api/retake-quiz", params);
}
