import { describe, expect, it, vi } from "vitest";
import { DEFAULT_SETTINGS } from "../shared/settings";
import { QuickChoicesService } from "./handler";

describe("QuickChoicesService settings & lifecycle", () => {
  it("keeps ask_question interception off by default and enables it when configured", async () => {
    const service = new QuickChoicesService();
    const respondToPermission = vi.fn(async () => {});
    const paseo = {
      agents: {
        ref: () => ({ respondToPermission }),
      },
    } as never;
    const payload = {
      agent: {
        id: "a1",
        workspaceId: "w1",
        parentAgentId: null,
        provider: "claude",
        cwd: "/repo",
        title: "chat",
        background: false,
        metadata: {},
      },
      request: {
        id: "perm-1",
        provider: "claude",
        name: "ask_question",
        kind: "question",
        title: "Choose",
        input: {},
      },
    } as never;

    await service.handlePermissionBefore(payload, { paseo } as never);
    expect(respondToPermission).not.toHaveBeenCalled();

    service.updateSettings({ ...DEFAULT_SETTINGS, interceptAskQuestion: true });
    await service.handlePermissionBefore(payload, { paseo } as never);
    expect(respondToPermission).toHaveBeenCalledOnce();
  });

  it("appends quick-choices timeline item with showCustomInput from settings and respects enabled=false", async () => {
    const service = new QuickChoicesService();
    const append = vi.fn(async () => ({}));
    const refetch = vi.fn(async () => ({
      entries: [
        {
          turnId: "t1",
          seqEnd: 10,
          item: {
            type: "assistant_message",
            text: "How should we proceed?\n1. (Recommended) Ship v0.1.0\n2. Add more tests",
          },
        },
      ],
    }));
    const paseo = {
      agents: {
        ref: () => ({ timeline: { refetch, append } }),
      },
    } as never;
    const payload = {
      agent: { id: "a1", background: false },
      turnId: "t1",
      outcome: { kind: "completed" },
    } as never;

    service.updateSettings({ ...DEFAULT_SETTINGS, enabled: false });
    await service.handleTurnAfter(payload, { paseo } as never);
    expect(refetch).not.toHaveBeenCalled();

    service.updateSettings({ ...DEFAULT_SETTINGS, enabled: true, showCustomInput: false });
    await service.handleTurnAfter(payload, { paseo } as never);
    expect(append).toHaveBeenCalledOnce();
    const appended = (append.mock.calls[0] as unknown as Array<{ data: { showCustomInput: boolean; options: Array<{ reply: string }> } }>)[0];
    expect(appended.data.showCustomInput).toBe(false);
    expect(appended.data.options[0].reply).toBe("Option 1: Ship v0.1.0");
  });
});
