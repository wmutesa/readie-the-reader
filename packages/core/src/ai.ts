// Client for WRIDER's own AI server (server/). Apps never call AI providers directly:
// every request goes to /api/ai/:task, which the server routes to the best available model.
import type { AppId } from "./appContext";

export type { AppId };

export type AiTask =
  | "discussion-turn"
  | "discussion-moderator"
  | "classmate-memory"
  | "term-check"
  | "health-ping";

export const AI_TASKS: readonly AiTask[] = [
  "discussion-turn",
  "discussion-moderator",
  "classmate-memory",
  "term-check",
  "health-ping",
];

export type AiProviderId = "anthropic" | "openai" | "google" | "openrouter" | "ollama" | "echo";

/** Request body for POST /ai/:task. */
export interface AiRequestBody {
  appId: AppId;
  input: unknown;
  /** Where the content comes from. "journal" is always rejected (403). */
  source?: string;
  /** Dev only (/dev/ai): skip these providers to force a fallback. */
  disableProviders?: AiProviderId[];
}

export interface AiAttempt {
  provider: AiProviderId;
  model: string;
  ok: boolean;
  /** Error kind only (never provider text): rate_limit, timeout, server, auth, bad_request, refusal, invalid_output. */
  error?: string;
  latencyMs: number;
}

export interface AiResult<T = unknown> {
  task: AiTask;
  output: T;
  provider: AiProviderId;
  model: string;
  /** True when the first provider in the chain didn't answer. */
  fallback: boolean;
  attempts: AiAttempt[];
}

export interface AiHealth {
  ok: boolean;
  providers: { id: AiProviderId; active: boolean; coolingDown: boolean }[];
  routes: Record<AiTask, { provider: AiProviderId; model: string }[]>;
}

export class AiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly attempts: AiAttempt[];

  constructor(status: number, code: string, attempts: AiAttempt[] = []) {
    super(`AI request failed: ${code} (${status})`);
    this.name = "AiError";
    this.status = status;
    this.code = code;
    this.attempts = attempts;
  }
}

export interface AskOptions {
  source?: string;
  disableProviders?: AiProviderId[];
  signal?: AbortSignal;
}

export interface AiClient {
  ask<T = unknown>(task: AiTask, input: unknown, options?: AskOptions): Promise<AiResult<T>>;
  health(): Promise<AiHealth>;
}

export function createAiClient(options: {
  appId: AppId;
  /** Where the server is reachable from the app; each app's Vite dev server proxies /api. */
  baseUrl?: string;
  fetch?: typeof fetch;
}): AiClient {
  const { appId, baseUrl = "/api" } = options;
  const doFetch = options.fetch ?? ((...args: Parameters<typeof fetch>) => fetch(...args));

  return {
    async ask<T>(task: AiTask, input: unknown, askOptions: AskOptions = {}) {
      // Journal content never leaves the device: refuse before anything is sent.
      if (appId === "journal" || askOptions.source === "journal") {
        throw new AiError(403, "journal_is_private");
      }
      const body: AiRequestBody = {
        appId,
        input,
        source: askOptions.source,
        disableProviders: askOptions.disableProviders,
      };
      const response = await doFetch(`${baseUrl}/ai/${task}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
        signal: askOptions.signal,
      });
      const data = (await response.json().catch(() => ({}))) as Partial<AiResult<T>> & {
        error?: string;
        attempts?: AiAttempt[];
      };
      if (!response.ok) {
        throw new AiError(response.status, data.error ?? "unknown_error", data.attempts ?? []);
      }
      return data as AiResult<T>;
    },

    async health() {
      const response = await doFetch(`${baseUrl}/health`);
      if (!response.ok) throw new AiError(response.status, "health_failed");
      return (await response.json()) as AiHealth;
    },
  };
}
