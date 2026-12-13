import type { LanguageSetting } from "./settings";

export type Locale = "en" | "zh-CN";

const ZH_PREFIX_RE = /^zh(?:[-_]|$)/i;

export function resolveLocale(setting: LanguageSetting, hostLocale?: string | null): Locale {
  if (setting === "en" || setting === "zh-CN") return setting;
  if (hostLocale && ZH_PREFIX_RE.test(hostLocale.trim())) return "zh-CN";
  return "en";
}

const MESSAGES = {
  en: {
    "brand.name": "Quick Choices",
    "common.loading": "Loading settings…",
    "card.headerIdle": "Quick choices (pick an option or type a reply)",
    "card.headerIdleNoInput": "Quick choices",
    "card.headerSelected": "✓ Selected {id}: {label}",
    "card.headerCustomSelected": "✓ Sent custom reply: {text}",
    "card.headerPending": "Sending option {id}…",
    "card.headerCustomPending": "Sending custom reply…",
    "card.recommended": "Recommended",
    "card.optionAria": "Select {id}: {label}",
    "card.customPlaceholder": "Type another instruction or note…",
    "card.customAria": "Custom reply",
    "card.send": "Send",
    "card.sendAria": "Send custom reply",
    "card.sendFailed": "Failed to send: {error}",
    "card.sendFailedFallback": "Failed to send, please retry",
    "settings.unreadable": "Settings could not be read",
    "settings.reset": "Reset to defaults",
    "settings.generalTitle": "General",
    "settings.languageLabel": "Language",
    "settings.languageHint": "Follow Paseo's language automatically, or pin English / Simplified Chinese.",
    "settings.languageAuto": "Auto (follow Paseo)",
    "settings.languageEn": "English",
    "settings.languageZh": "简体中文",
    "settings.enabledLabel": "Enable Quick Choices",
    "settings.enabledHint": "Parse numbered or lettered choices at the end of completed replies and show clickable buttons.",
    "settings.customInputLabel": "Show custom reply box",
    "settings.customInputHint": "Include an inline input below the choice buttons for freeform follow-up instructions.",
    "settings.guardTitle": "Blocking question prompt guard",
    "settings.interceptLabel": "Intercept blocking ask_question prompts",
    "settings.interceptHint": "Off by default. When enabled, denies blocking ask_question dialogs and asks the agent to write its full analysis plus numbered choices directly in the visible reply.",
  },
  "zh-CN": {
    "brand.name": "Quick Choices 快捷选项",
    "common.loading": "正在加载设置…",
    "card.headerIdle": "快捷选择（点按钮或下方输入其他指令）",
    "card.headerIdleNoInput": "快捷选择",
    "card.headerSelected": "✓ 已选择 {id}：{label}",
    "card.headerCustomSelected": "✓ 已发送自定义指令：{text}",
    "card.headerPending": "正在发送选项 {id}…",
    "card.headerCustomPending": "正在发送自定义指令…",
    "card.recommended": "推荐",
    "card.optionAria": "选择 {id}：{label}",
    "card.customPlaceholder": "输入其他指令或补充说明…",
    "card.customAria": "输入其他指令",
    "card.send": "发送",
    "card.sendAria": "发送自定义指令",
    "card.sendFailed": "发送失败：{error}",
    "card.sendFailedFallback": "发送失败，请重试",
    "settings.unreadable": "无法读取插件设置",
    "settings.reset": "恢复默认设置",
    "settings.generalTitle": "基础设置",
    "settings.languageLabel": "界面语言",
    "settings.languageHint": "默认自动跟随 Paseo 语言，也可固定为英文或简体中文。",
    "settings.languageAuto": "自动跟随 Paseo",
    "settings.languageEn": "English",
    "settings.languageZh": "简体中文",
    "settings.enabledLabel": "启用快捷选项按钮",
    "settings.enabledHint": "自动识别回复末尾的编号或字母选项，并在消息下方渲染原生可点按钮（零 Token 消耗）。",
    "settings.customInputLabel": "显示自定义回复输入框",
    "settings.customInputHint": "在选项按钮下方保留输入框，方便直接输入其他补充指令。",
    "settings.guardTitle": "阻塞式问答弹窗拦截",
    "settings.interceptLabel": "拦截阻塞式 ask_question 问答弹窗",
    "settings.interceptHint": "默认关闭。开启后会自动拒掉打断正文的 ask_question 卡片，让模型先把完整分析与编号选项输出到正文，再由本插件渲染底部按钮。",
  },
} as const;

export type MessageKey = keyof (typeof MESSAGES)["en"];

export function t(
  locale: Locale,
  key: MessageKey,
  params?: Record<string, string | number>,
): string {
  const dict = MESSAGES[locale] ?? MESSAGES.en;
  let text: string = dict[key] ?? MESSAGES.en[key];
  if (params) {
    for (const [k, v] of Object.entries(params)) {
      text = text.replaceAll(`{${k}}`, String(v));
    }
  }
  return text;
}
