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

  it("appends only top-level choices once and records the selected row after reload", async () => {
    const service = new QuickChoicesService();
    const append = vi.fn(async (_row: {
      id: string;
      data: { options: Array<{ id: string; recommended: boolean; reply: string; label: string; detail: string | null }>; selectedId: string | null };
    }) => ({}));
    const refetch = vi.fn(async () => ({
      entries: [{
        turnId: "nested",
        seqEnd: 7,
        item: { type: "assistant_message", text: "请选择？\n1. 先预览（推荐）\n  1. 子项\n2. 直接修改（不推荐）" },
      }],
    }));
    const paseo = { agents: { ref: () => ({ timeline: { refetch, append } }) } } as never;
    const payload = { agent: { id: "demo", background: false }, turnId: "nested",
      outcome: { kind: "completed" } } as never;
    await service.handleTurnAfter(payload, { paseo } as never);
    await service.handleTurnAfter(payload, { paseo } as never);
    expect(append).toHaveBeenCalledOnce();
    const [first] = append.mock.calls[0];
    expect(first.data.options.map(o => [o.id, o.recommended, o.reply])).toEqual([
      ["1", true, "选 1：先预览"], ["2", false, "选 2：直接修改（不推荐）"],
    ]);
    expect(first.data.selectedId).toBeNull();

    service.clear();
    const result = await service.handleMarkSelected({
      agentId: "demo", rowId: first.id, selectedId: "1", options: first.data.options,
    }, { paseo } as never);
    expect(result.ok).toBe(true);
    expect(append).toHaveBeenCalledTimes(2);
    const [updated] = append.mock.calls[1];
    expect(updated.id).toBe(first.id);
    expect(updated.data.selectedId).toBe("1");
    expect(updated.data.options).toEqual(first.data.options);
  });
});
