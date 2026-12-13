import { describe, expect, it } from "vitest";
import {
  ASK_QUESTION_DENY_MESSAGE,
  AskQuestionGuard,
  buildAntigravityRecoveryPrompt,
  isAskQuestionPermission,
} from "./ask-question-guard";

function makeHarness(
  provider = "better-paseo-antigravity",
  behavior: {
    onRespond?: (opts: unknown) => Promise<void> | void;
    onSend?: (text: string, opts: unknown) => Promise<void> | void;
  } = {},
) {
  const responses: Array<Record<string, unknown>> = [];
  const sent: Array<{ agentId: string; text: string; opts: unknown }> = [];
  const paseo = {
    agents: {
      ref(agentId: string) {
        return {
          async respondToPermission(opts: Record<string, unknown>) {
            if (behavior.onRespond) await behavior.onRespond(opts);
            responses.push({ agentId, ...opts });
          },
          async send(text: string, opts?: Record<string, unknown>) {
            if (opts && !opts.sourceAgentId && opts.activeTurnBehavior === "queue") {
              throw new Error('activeTurnBehavior "queue" needs an agent sender (sourceAgentId).');
            }
            if (behavior.onSend) await behavior.onSend(text, opts);
            sent.push({ agentId, text, opts });
          },
        };
      },
    },
  };
  return {
    paseo: paseo as never,
    responses,
    sent,
    makePayload(overrides: { agent?: Record<string, unknown>; request?: Record<string, unknown> } = {}) {
      return {
        agent: {
          id: "agent-1",
          workspaceId: "ws-1",
          parentAgentId: null,
          provider,
          cwd: "/workspace",
          title: "test",
          background: false,
          metadata: {},
          ...(overrides.agent ?? {}),
        },
        request: {
          id: "req-1",
          provider,
          name: "ask_question",
          kind: "question",
          title: "Question",
          input: { questions: [{ question: "Which path next?", options: ["A", "B"] }] },
          ...(overrides.request ?? {}),
        },
      } as never;
    },
  };
}

describe("AskQuestionGuard", () => {
  it("matches question dialogs and ignores tool, plan, and mode permissions", () => {
    expect(isAskQuestionPermission({ kind: "question", name: "ask_question" })).toBe(true);
    expect(isAskQuestionPermission({ kind: "question", name: "custom_prompt" })).toBe(true);
    expect(isAskQuestionPermission({ kind: "tool", name: "ask_user_question" })).toBe(true);
    expect(isAskQuestionPermission({ kind: "tool", name: "mcp__foo__ask_question" })).toBe(true);

    expect(isAskQuestionPermission({ kind: "tool", name: "run_command" })).toBe(false);
    expect(isAskQuestionPermission({ kind: "plan", name: "exit_plan_mode" })).toBe(false);
    expect(isAskQuestionPermission({ kind: "mode", name: "set_mode" })).toBe(false);
    expect(isAskQuestionPermission(null)).toBe(false);
  });

  it("denies Antigravity ask_question, sends recovery prompt, dedupes, and rate-limits", async () => {
    let clock = 1_000;
    let sleptMs = 0;
    const guard = new AskQuestionGuard({
      now: () => clock,
      recoveryDelayMs: 250,
      sleep: async (ms) => {
        sleptMs += ms;
      },
    });
    const h = makeHarness("better-paseo-antigravity");

    const r1 = await guard.handlePermissionBefore(h.makePayload(), { paseo: h.paseo });
    expect(r1).toEqual({ action: "denied", recoverySent: true });
    expect(sleptMs).toBe(250);
    expect(h.responses).toHaveLength(1);
    expect((h.responses[0].response as { message: string }).message).toBe(ASK_QUESTION_DENY_MESSAGE);
    expect(h.sent).toHaveLength(1);
    expect(h.sent[0].text).toContain("Which path next?");
    expect(h.sent[0].opts).toBeUndefined();

    const dup = await guard.handlePermissionBefore(h.makePayload(), { paseo: h.paseo });
    expect(dup).toEqual({ action: "deduped", recoverySent: false });

    clock += 10_000;
    const r2 = await guard.handlePermissionBefore(h.makePayload({ request: { id: "req-2" } }), {
      paseo: h.paseo,
    });
    expect(r2).toEqual({ action: "denied", recoverySent: false });
    expect(h.responses).toHaveLength(2);
    expect(h.sent).toHaveLength(1);

    clock += 10_000;
    const r3 = await guard.handlePermissionBefore(h.makePayload({ request: { id: "req-3" } }), {
      paseo: h.paseo,
    });
    expect(r3).toEqual({ action: "rate_limited", recoverySent: false });
    expect(h.responses).toHaveLength(2);
  });

  it("does not poison state when respondToPermission throws", async () => {
    let failOnce = true;
    const guard = new AskQuestionGuard({ recoveryDelayMs: 0 });
    const h = makeHarness("better-paseo-antigravity", {
      async onRespond() {
        if (failOnce) {
          failOnce = false;
          throw new Error("Transport not connected");
        }
      },
    });

    await expect(guard.handlePermissionBefore(h.makePayload(), { paseo: h.paseo })).rejects.toThrow(
      /Transport not connected/,
    );
    const retry = await guard.handlePermissionBefore(h.makePayload(), { paseo: h.paseo });
    expect(retry).toEqual({ action: "denied", recoverySent: true });
  });

  it("ignores background agents and truncates long recovery hints", async () => {
    const guard = new AskQuestionGuard({ recoveryDelayMs: 0 });
    const h = makeHarness("better-paseo-antigravity");
    const bg = await guard.handlePermissionBefore(h.makePayload({ agent: { background: true } }), {
      paseo: h.paseo,
    });
    expect(bg).toEqual({ action: "ignored", recoverySent: false });

    const prompt = buildAntigravityRecoveryPrompt({
      input: { questions: [{ question: "x".repeat(120) }] },
      title: "Question",
    });
    expect(prompt).toContain("…");
    expect(prompt).toContain("Quick Choices");
  });
});
