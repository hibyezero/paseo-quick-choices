import { defineRpc, defineSettings } from "@getpaseo/plugin";
import { z } from "zod";

export const LanguageSettingSchema = z.enum(["auto", "en", "zh-CN"]);
export type LanguageSetting = z.output<typeof LanguageSettingSchema>;

export const QuickChoicesSettingsSchema = z.object({
  language: LanguageSettingSchema.default("auto"),
  enabled: z.boolean().default(true),
  showCustomInput: z.boolean().default(true),
  /**
   * Optional: intercept blocking ask_question permission prompts so the agent
   * writes its full reasoning and numbered options into the visible reply first.
   */
  interceptAskQuestion: z.boolean().default(false),
});

export type QuickChoicesSettings = z.output<typeof QuickChoicesSettingsSchema>;

export const quickChoicesSettings = defineSettings({
  id: "quick-choices-config",
  scope: "host",
  version: 1,
  schema: QuickChoicesSettingsSchema,
});

export const DEFAULT_SETTINGS: QuickChoicesSettings = QuickChoicesSettingsSchema.parse({});

export const getSettingsRpc = defineRpc({
  name: "quick-choices.get-settings",
  input: z.object({}),
  output: QuickChoicesSettingsSchema,
});
