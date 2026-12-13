import type { RpcInput } from "@getpaseo/plugin";
import type { PluginHandlerContext, PluginHookContext, PluginHookPayload } from "@getpaseo/plugin/server";
import { parseChoicesFromText, type QuickChoicesData, type markSelectedRpc } from "../shared/choices";
import { applyChoiceSelection } from "../shared/selection";
import { DEFAULT_SETTINGS, type QuickChoicesSettings } from "../shared/settings";
import { AskQuestionGuard } from "./ask-question-guard";

const MAX_CACHED_CARDS = 200;
const MAX_PROCESSED_TURNS = 500;

export class QuickChoicesService {
  private readonly cards = new Map<string, QuickChoicesData>();
  private readonly processedTurns = new Set<string>();
  private readonly askQuestionGuard = new AskQuestionGuard();
  private settings: QuickChoicesSettings = DEFAULT_SETTINGS;

  updateSettings(next: QuickChoicesSettings): void {
    this.settings = next;
  }

  getSettings(): QuickChoicesSettings {
    return this.settings;
  }

  private cacheCard(agentId: string, data: QuickChoicesData): void {
    const key = `${agentId}:${data.rowId}`;
    if (this.cards.has(key)) {
      this.cards.delete(key);
    } else if (this.cards.size >= MAX_CACHED_CARDS) {
      const oldest = this.cards.keys().next().value;
      if (oldest !== undefined) this.cards.delete(oldest);
    }
    this.cards.set(key, data);
  }

  private markTurnProcessed(dedupeKey: string): void {
    if (this.processedTurns.has(dedupeKey)) return;
    if (this.processedTurns.size >= MAX_PROCESSED_TURNS) {
      const oldest = this.processedTurns.values().next().value;
      if (oldest !== undefined) this.processedTurns.delete(oldest);
    }
    this.processedTurns.add(dedupeKey);
  }

  async handleTurnAfter(
    payload: PluginHookPayload<"agent.turn.after">,
    { paseo }: PluginHookContext,
  ): Promise<void> {
    try {
      if (!this.settings.enabled) return;
      if (payload.outcome.kind !== "completed" || payload.agent.background) {
        return;
      }

      const agentId = payload.agent.id;
      const page = await paseo.agents.ref(agentId).timeline.refetch({
        direction: "tail",
        limit: 1,
        wholeTurns: true,
      });

      if (!page.entries || page.entries.length === 0) return;

      let turnEntries = payload.turnId
        ? page.entries.filter((entry) => entry.turnId === payload.turnId)
        : [];

      if (payload.turnId && turnEntries.length === 0) {
        // Newer turn already started before our async refetch resolved; avoid attaching to wrong turn.
        return;
      }

      if (!payload.turnId) {
        let lastUserIdx = -1;
        for (let idx = page.entries.length - 1; idx >= 0; idx -= 1) {
          if (page.entries[idx].item.type === "user_message") {
            lastUserIdx = idx;
            break;
          }
        }
        turnEntries = lastUserIdx >= 0 ? page.entries.slice(lastUserIdx + 1) : page.entries;
      }

      if (turnEntries.length === 0) return;

      const alreadyAppended = turnEntries.some(
        (entry) => entry.item.type === "plugin" && entry.item.kind === "quick-choices",
      );
      if (alreadyAppended) return;

      let lastAssistantText = "";
      for (let idx = turnEntries.length - 1; idx >= 0; idx -= 1) {
        const item = turnEntries[idx].item;
        if (item.type === "assistant_message" && item.text.trim()) {
          lastAssistantText = item.text;
          break;
        }
      }

      if (!lastAssistantText) return;

      const options = parseChoicesFromText(lastAssistantText);
      if (options.length < 2) return;

      const lastSeq = turnEntries[turnEntries.length - 1].seqEnd;
      const suffix = payload.turnId ?? String(lastSeq);
      const dedupeKey = `${agentId}:${suffix}`;
      if (this.processedTurns.has(dedupeKey)) return;

      const rowId = `quick-choices-${suffix}`;
      const data: QuickChoicesData = {
        rowId,
        options,
        selectedId: null,
        selectedText: null,
        showCustomInput: this.settings.showCustomInput,
      };

      this.markTurnProcessed(dedupeKey);
      this.cacheCard(agentId, data);

      await paseo.agents.ref(agentId).timeline.append({
        type: "plugin",
        id: rowId,
        kind: "quick-choices",
        version: 1,
        data,
      });
    } catch (error) {
      console.error("[quick-choices] Failed to inspect turn after completion:", error);
    }
  }

  async handleMarkSelected(
    input: RpcInput<typeof markSelectedRpc>,
    { paseo }: PluginHandlerContext,
  ): Promise<{ ok: boolean }> {
    try {
      const key = `${input.agentId}:${input.rowId}`;
      const updated = applyChoiceSelection<QuickChoicesData>(this.cards.get(key), {
        rowId: input.rowId,
        selectedId: input.selectedId,
        selectedText: input.selectedText ?? null,
        options: input.options,
        showCustomInput: input.showCustomInput,
      });
      if (!updated) return { ok: false };
      this.cacheCard(input.agentId, updated);

      await paseo.agents.ref(input.agentId).timeline.append({
        type: "plugin",
        id: updated.rowId,
        kind: "quick-choices",
        version: 1,
        data: updated,
      });

      return { ok: true };
    } catch (error) {
      console.error("[quick-choices] Failed to mark choice selected:", error);
      return { ok: false };
    }
  }

  async handlePermissionBefore(
    payload: PluginHookPayload<"agent.permission.before">,
    context: PluginHookContext,
  ): Promise<void> {
    if (!this.settings.enabled || !this.settings.interceptAskQuestion) return;
    try {
      await this.askQuestionGuard.handlePermissionBefore(payload, context);
    } catch (error) {
      console.error("[quick-choices] Failed to guard ask_question permission:", error);
    }
  }

  clear(): void {
    this.cards.clear();
    this.processedTurns.clear();
    this.askQuestionGuard.clear();
  }
}
