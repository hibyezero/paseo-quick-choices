import type { AgentPermissionRequest } from "@getpaseo/protocol/agent-types";
import type { PluginHookContext, PluginHookPayload } from "@getpaseo/plugin/server";

const QUESTION_TOOL_NAME_RE = /(?:^|[:/._-])ask[_-]?(?:user[_-]?)?question$/i;
const ANTIGRAVITY_PROVIDER_RE = /antigravity/i;

const MAX_HANDLED_REQUEST_IDS = 500;
const MAX_TRACKED_AGENTS = 200;

export const DEFAULT_INTERCEPT_WINDOW_MS = 120_000;
export const DEFAULT_MAX_INTERCEPTS_PER_WINDOW = 2;
export const DEFAULT_RECOVERY_COOLDOWN_MS = 90_000;
export const DEFAULT_RECOVERY_DELAY_MS = 250;

export const ASK_QUESTION_DENY_MESSAGE =
  "Blocking ask_question dialogs are disabled by the Quick Choices plugin so your analysis is not hidden. Write your full analysis in the visible reply, then end with a numbered (1/2/3) or lettered (A/B/C) list of options (marking the recommended option with '(Recommended)' or '（推荐）') so Quick Choices can render clickable buttons below your message.";

export interface AskQuestionGuardOptions {
  interceptWindowMs?: number;
  maxInterceptsPerWindow?: number;
  recoveryCooldownMs?: number;
  recoveryDelayMs?: number;
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
}

export interface AskQuestionGuardResult {
  action: "ignored" | "deduped" | "rate_limited" | "denied";
  recoverySent: boolean;
}

/**
 * Matches interactive question dialogs while explicitly allowing plan approval
 * and mode switch requests through untouched.
 */
export function isAskQuestionPermission(
  request: Pick<AgentPermissionRequest, "kind" | "name"> | null | undefined,
): boolean {
  if (!request) return false;
  if (request.kind === "plan" || request.kind === "mode") return false;
  if (request.kind === "question") return true;
  if (typeof request.name === "string" && QUESTION_TOOL_NAME_RE.test(request.name.trim())) {
    return true;
  }
  return false;
}

export function isAntigravityProvider(provider: string | null | undefined): boolean {
  return typeof provider === "string" && ANTIGRAVITY_PROVIDER_RE.test(provider);
}

function extractFirstQuestionHint(input: unknown): string | null {
  if (!input || typeof input !== "object") return null;
  const record = input as Record<string, unknown>;
  const questions = record.questions;
  if (!Array.isArray(questions) || questions.length === 0) return null;
  const first = questions[0];
  if (!first || typeof first !== "object") return null;
  const text = (first as Record<string, unknown>).question;
  if (typeof text !== "string") return null;
  const trimmed = text.replace(/\s+/g, " ").trim();
  if (!trimmed) return null;
  return trimmed.length > 80 ? `${trimmed.slice(0, 79)}…` : trimmed;
}

export function buildAntigravityRecoveryPrompt(
  request: Pick<AgentPermissionRequest, "input" | "title">,
): string {
  const hint = extractFirstQuestionHint(request.input);
  const topic = hint ? ` (attempted question: "${hint}")` : "";
  return [
    `[Quick Choices] Your blocking ask_question dialog was automatically intercepted${topic}. `,
    "Reply in the user's language with your full analysis and findings in the visible message, ",
    "and list the choices at the end using 1/2/3 or A/B/C (marking the recommended choice with '(Recommended)' or '（推荐）') so Quick Choices renders clickable buttons. Do not call ask_question again.",
  ].join("");
}

function defaultSleep(ms: number): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export class AskQuestionGuard {
  private readonly handledRequestIds = new Set<string>();
  private readonly inFlightRequestIds = new Set<string>();
  private readonly interceptTimestamps = new Map<string, number[]>();
  private readonly lastRecoveryAt = new Map<string, number>();
  private readonly inFlightRecoveries = new Set<string>();

  private readonly interceptWindowMs: number;
  private readonly maxInterceptsPerWindow: number;
  private readonly recoveryCooldownMs: number;
  private readonly recoveryDelayMs: number;
  private readonly now: () => number;
  private readonly sleep: (ms: number) => Promise<void>;

  constructor(options: AskQuestionGuardOptions = {}) {
    this.interceptWindowMs = options.interceptWindowMs ?? DEFAULT_INTERCEPT_WINDOW_MS;
    this.maxInterceptsPerWindow =
      options.maxInterceptsPerWindow ?? DEFAULT_MAX_INTERCEPTS_PER_WINDOW;
    this.recoveryCooldownMs = options.recoveryCooldownMs ?? DEFAULT_RECOVERY_COOLDOWN_MS;
    this.recoveryDelayMs = options.recoveryDelayMs ?? DEFAULT_RECOVERY_DELAY_MS;
    this.now = options.now ?? (() => Date.now());
    this.sleep = options.sleep ?? defaultSleep;
  }

  private markHandled(requestKey: string): void {
    if (this.handledRequestIds.has(requestKey)) return;
    if (this.handledRequestIds.size >= MAX_HANDLED_REQUEST_IDS) {
      const oldest = this.handledRequestIds.values().next().value;
      if (oldest !== undefined) this.handledRequestIds.delete(oldest);
    }
    this.handledRequestIds.add(requestKey);
  }

  private pruneAndCountIntercepts(agentId: string, nowMs: number): number[] {
    const cutoff = nowMs - this.interceptWindowMs;
    const recent = (this.interceptTimestamps.get(agentId) ?? []).filter((ts) => ts >= cutoff);
    if (recent.length === 0) {
      this.interceptTimestamps.delete(agentId);
    } else {
      this.interceptTimestamps.set(agentId, recent);
    }
    return recent;
  }

  private recordIntercept(agentId: string, nowMs: number): void {
    const recent = this.pruneAndCountIntercepts(agentId, nowMs);
    if (!this.interceptTimestamps.has(agentId) && this.interceptTimestamps.size >= MAX_TRACKED_AGENTS) {
      const oldest = this.interceptTimestamps.keys().next().value;
      if (oldest !== undefined) this.interceptTimestamps.delete(oldest);
    }
    this.interceptTimestamps.set(agentId, [...recent, nowMs]);
  }

  private canSendRecovery(agentId: string, nowMs: number): boolean {
    if (this.inFlightRecoveries.has(agentId)) return false;
    const prev = this.lastRecoveryAt.get(agentId);
    return prev === undefined || nowMs - prev >= this.recoveryCooldownMs;
  }

  private markRecoverySent(agentId: string, nowMs: number): void {
    if (!this.lastRecoveryAt.has(agentId) && this.lastRecoveryAt.size >= MAX_TRACKED_AGENTS) {
      const oldest = this.lastRecoveryAt.keys().next().value;
      if (oldest !== undefined) this.lastRecoveryAt.delete(oldest);
    }
    this.lastRecoveryAt.set(agentId, nowMs);
  }

  async handlePermissionBefore(
    payload: PluginHookPayload<"agent.permission.before">,
    { paseo }: Pick<PluginHookContext, "paseo">,
  ): Promise<AskQuestionGuardResult> {
    if (payload.agent.background) {
      return { action: "ignored", recoverySent: false };
    }

    const request =
      payload.request ??
      (payload as unknown as { permission?: AgentPermissionRequest }).permission;
    if (!isAskQuestionPermission(request)) {
      return { action: "ignored", recoverySent: false };
    }

    const agentId = payload.agent.id;
    const requestKey = `${agentId}:${request.id}`;
    if (this.handledRequestIds.has(requestKey) || this.inFlightRequestIds.has(requestKey)) {
      return { action: "deduped", recoverySent: false };
    }

    const nowMs = this.now();
    const recent = this.pruneAndCountIntercepts(agentId, nowMs);
    if (recent.length >= this.maxInterceptsPerWindow) {
      console.warn(
        `[quick-choices] ask_question guard hit rate limit for agent ${agentId} (${recent.length}/${this.maxInterceptsPerWindow}); passing through to user.`,
      );
      return { action: "rate_limited", recoverySent: false };
    }

    const ref = paseo.agents.ref(agentId);
    if (typeof ref.respondToPermission !== "function") {
      return { action: "ignored", recoverySent: false };
    }

    this.inFlightRequestIds.add(requestKey);
    try {
      await ref.respondToPermission({
        requestId: request.id,
        response: {
          behavior: "deny",
          message: ASK_QUESTION_DENY_MESSAGE,
        },
      });
      this.markHandled(requestKey);
      this.recordIntercept(agentId, this.now());
    } finally {
      this.inFlightRequestIds.delete(requestKey);
    }

    let recoverySent = false;
    const provider = payload.agent.provider || request.provider;
    if (
      isAntigravityProvider(provider) &&
      typeof ref.send === "function" &&
      this.canSendRecovery(agentId, this.now())
    ) {
      this.inFlightRecoveries.add(agentId);
      try {
        if (this.recoveryDelayMs > 0) {
          await this.sleep(this.recoveryDelayMs);
        }
        await ref.send(buildAntigravityRecoveryPrompt(request));
        this.markRecoverySent(agentId, this.now());
        recoverySent = true;
      } catch (error) {
        console.error("[quick-choices] Failed to send Antigravity recovery prompt:", error);
      } finally {
        this.inFlightRecoveries.delete(agentId);
      }
    }

    return { action: "denied", recoverySent };
  }

  clear(): void {
    this.handledRequestIds.clear();
    this.inFlightRequestIds.clear();
    this.interceptTimestamps.clear();
    this.lastRecoveryAt.clear();
    this.inFlightRecoveries.clear();
  }
}
