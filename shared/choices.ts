import { defineRpc } from "@getpaseo/plugin";
import { z } from "zod";

export const choiceOptionSchema = z.object({
  id: z.string(),
  label: z.string(),
  detail: z.string().nullable(),
  reply: z.string(),
  recommended: z.boolean(),
});

export const quickChoicesDataSchema = z.object({
  rowId: z.string(),
  options: z.array(choiceOptionSchema).min(2).max(6),
  selectedId: z.string().nullable(),
  selectedText: z.string().nullable().optional(),
  showCustomInput: z.boolean().optional(),
});

export type ChoiceOption = z.infer<typeof choiceOptionSchema>;
export type QuickChoicesData = z.infer<typeof quickChoicesDataSchema>;

export const markSelectedRpc = defineRpc({
  name: "quick-choices.mark-selected",
  input: z.object({
    agentId: z.string(),
    rowId: z.string(),
    selectedId: z.string(),
    selectedText: z.string().nullable().optional(),
    // Sent again so a click still sticks after the server process drops its cache.
    options: z.array(choiceOptionSchema).min(2).max(6).optional(),
    showCustomInput: z.boolean().optional(),
  }),
  output: z.object({
    ok: z.boolean(),
  }),
});

interface RawListItem {
  kind: "num" | "alpha";
  id: string;
  bodyLines: string[];
  lineIndex: number;
}

const CJK_RE = /[\u3400-\u9fff]/;

const CHOICE_INTENT_RE =
  /(请选择|选择|选哪|选一|选个|敲个|敲数字|敲字母|敲一个|点下面|点按钮|拍板|定一下|哪个|哪条|哪种|哪项|怎么|要不要|是否|走哪|接下来|下一步|下步|如何继续|推荐|choose|pick|select|option|which\b|recommended|prefer|proceed|would you like|do you want|let me know|how should|next step)/i;

// Match a complete badge. A mention such as "不推荐" is part of the label.
const REC_BADGE = /[（(\[【]\s*(?:推荐(?:・[^）)\]】]*)?|Recommended)\s*[）)\]】]/i;
const ALL_BADGES = new RegExp(REC_BADGE.source, "gi");

function stripMarkdown(input: string): string {
  return input
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/__([^_]+)__/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/^\s*>\s*/gm, "")
    .replace(/\s+/g, " ")
    .trim();
}

function truncateText(text: string, maxLen: number): string {
  if (text.length <= maxLen) return text;
  return `${text.slice(0, maxLen - 1).trimEnd()}…`;
}

export function formatChoiceReply(id: string, label: string, contextText = ""): string {
  const isCjk = CJK_RE.test(label) || CJK_RE.test(contextText);
  return isCjk ? `选 ${id}：${label}` : `Option ${id}: ${label}`;
}

const INLINE_REC_TAG_RE = new RegExp("^(\\s*" + REC_BADGE.source + ")(\\*\\*|__)?", "i");

function matchListStart(line: string): { kind: "num" | "alpha"; id: string; rest: string } | null {
  const afterBullet = line.replace(/^\s{0,2}(?:[-*•]\s+)?/, "");
  const headMatch = afterBullet.match(
    /^(\*\*|__)?(?:(?:选项|方案|Option)\s*)?(\d{1,2}|[A-Fa-f])(.*)$/i,
  );
  if (!headMatch) return null;

  const openedBold = headMatch[1] ?? "";
  let boldClosed = !openedBold;
  const rawId = headMatch[2];
  let tail = headMatch[3];

  if (!boldClosed && tail.startsWith(openedBold)) {
    tail = tail.slice(openedBold.length);
    boldClosed = true;
  }

  let recTag = "";
  const recMatch = tail.match(INLINE_REC_TAG_RE);
  if (recMatch) {
    recTag = recMatch[1].trim();
    if (!boldClosed && recMatch[2] === openedBold) {
      boldClosed = true;
    }
    tail = tail.slice(recMatch[0].length);
  }

  if (!boldClosed && tail.startsWith(openedBold)) {
    tail = tail.slice(openedBold.length);
    boldClosed = true;
  }

  const sepMatch = tail.match(
    /^(?:[.)）:：]\s+|[）：、]\s*|\s+[—-]\s+|[.)](\*\*|__)\s+)/,
  );
  let body = "";
  if (sepMatch) {
    if (!boldClosed && sepMatch[1] === openedBold) {
      boldClosed = true;
    }
    body = tail.slice(sepMatch[0].length).trim();
  } else if (recTag && /^\s+/.test(tail)) {
    body = tail.trim();
  } else {
    return null;
  }

  if (!body) return null;

  if (!boldClosed && body.startsWith(openedBold)) {
    body = body.slice(openedBold.length).trim();
    boldClosed = true;
  } else if (!boldClosed && body.includes(openedBold)) {
    // Re-attach opening marker so stripMarkdown cleanly removes the paired **...**
    body = `${openedBold}${body}`;
  }

  const isNum = /^\d+$/.test(rawId);
  return {
    kind: isNum ? "num" : "alpha",
    id: isNum ? rawId : rawId.toUpperCase(),
    rest: recTag ? `${recTag} ${body}` : body,
  };
}

function isIgnorableTrailingLine(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed) return true;
  if (trimmed.length > 95) return false;
  if (/^[#>|`*]/.test(trimmed) && !/^\*\([^)]+\)\*$/.test(trimmed) && !/^[*_]{1,2}[（(]/.test(trimmed)) {
    return false;
  }
  if (/^[-*_]{3,}$/.test(trimmed)) return false;
  return true;
}

function splitLabelAndDetail(cleaned: string): { label: string; detail: string | null } {
  const normalized = cleaned
    .replace(ALL_BADGES, "")
    .trim()
    .replace(/^[：:\-—·\s]+/, "")
    .trim();

  const source = normalized || cleaned;

  const sepMatch = source.match(/^(.{2,34}?)(?:：|:\s+|\s+—\s+|\s+-\s+)(.+)$/);
  if (sepMatch) {
    return {
      label: truncateText(sepMatch[1].trim(), 32),
      detail: truncateText(sepMatch[2].trim(), 84) || null,
    };
  }

  const sentenceMatch = source.match(/^(.{4,32}?)[。；;，,]\s*(.+)$/);
  if (sentenceMatch && source.length > 34) {
    return {
      label: truncateText(sentenceMatch[1].trim(), 32),
      detail: truncateText(sentenceMatch[2].trim(), 84) || null,
    };
  }

  return {
    label: truncateText(source, 36),
    detail: source.length > 36 ? truncateText(source, 84) : null,
  };
}

function isSequentialList(items: RawListItem[]): boolean {
  if (items.length < 2 || items.length > 6) return false;
  const kind = items[0].kind;
  if (items.some((item) => item.kind !== kind)) return false;

  if (kind === "num") {
    return items.every((item, idx) => Number(item.id) === idx + 1);
  }
  return items.every((item, idx) => item.id.charCodeAt(0) === 65 + idx);
}

/**
 * Extracts clickable quick-choice options from the trailing list of an assistant reply.
 * Returns an empty array unless the reply ends with a clean 2-6 item sequential list
 * accompanied by explicit selection intent.
 */
export function parseChoicesFromText(rawText: string): ChoiceOption[] {
  if (!rawText || !rawText.trim()) return [];

  const withoutCode = rawText.replace(/```[\s\S]*?```/g, "\n");
  const lines = withoutCode.split(/\r?\n/);

  let cursor = lines.length - 1;
  while (cursor >= 0 && !lines[cursor].trim()) {
    cursor -= 1;
  }
  if (cursor < 0) return [];

  const trailingNotes: string[] = [];

  // Locate a list at the end, allowing up to 2 short trailing non-list lines (e.g. footnotes).
  const isBody = (line: string) => /^\s{2,}\S/.test(line) || /^\s+[-*•]\s+/.test(line);
  let foundLastListLine = -1;
  let bodyEnd = cursor;
  let skippedNonEmpty = 0;
  for (let i = cursor; i >= 0 && skippedNonEmpty <= 2; i -= 1) {
    const line = lines[i];
    if (!line.trim()) continue;
    if (matchListStart(line)) {
      foundLastListLine = i;
      break;
    }
    if (isBody(line)) continue;
    if (!isIgnorableTrailingLine(line)) {
      break;
    }
    bodyEnd = i - 1;
    trailingNotes.push(line.trim());
    skippedNonEmpty += 1;
  }

  if (foundLastListLine < 0) return [];

  const collectedReversed: RawListItem[] = [];
  let pendingIndented: string[] = [];
  while (bodyEnd > foundLastListLine && !lines[bodyEnd].trim()) bodyEnd -= 1;
  let i = bodyEnd;

  while (i >= 0) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      // An indented trailing footnote after a blank is outside the last choice.
      if (i > foundLastListLine) {
        pendingIndented = [];
        i -= 1;
        continue;
      }
      // Peek above blank line: only continue if another list item immediately precedes it.
      let prev = i - 1;
      while (prev >= 0 && !lines[prev].trim()) prev -= 1;
      if (prev >= 0 && matchListStart(lines[prev])) {
        i = prev;
        continue;
      }
      break;
    }

    const start = matchListStart(line);
    if (start) {
      const bodyLines = [start.rest, ...pendingIndented.reverse()];
      collectedReversed.push({
        kind: start.kind,
        id: start.id,
        bodyLines,
        lineIndex: i,
      });
      pendingIndented = [];
      i -= 1;
      continue;
    }

    if (isBody(line)) {
      // Numbered children deeper than two spaces and outlines like 1.1 are
      // explanatory text, never part of the parent's reply or recommendation.
      const isSubheading = /^(?:[-*•]\s+|[（(](?:\d{1,2}|[A-Fa-f])[)）]|\d+\.\d+)/.test(trimmed);
      const isQuantity = /^\d+\.\d+\s*(?:$|[%％×]|倍速|天内|秒后|(?:[kmgt]i?b|ms|hz|kg|km|px)(?![a-z])|(?:倍|元|秒|折|个|分(?:钟)?|天|小时|周|月|年|s|b|x)(?![\p{L}\p{N}]))/iu.test(trimmed);
      if ((isSubheading && !isQuantity) || matchListStart(trimmed)) {
        pendingIndented = [];
        i -= 1;
        continue;
      }
      pendingIndented.push(trimmed);
      i -= 1;
      continue;
    }

    break;
  }

  if (collectedReversed.length === 0) return [];

  // A uniformly indented list is valid. Only the outermost level forms choices.
  const indent = (item: RawListItem) => lines[item.lineIndex].search(/\S/);
  const outer = collectedReversed.reduce((n, item) => Math.min(n, indent(item)), Infinity);
  const items = collectedReversed.reverse().filter(item => indent(item) === outer);
  if (!isSequentialList(items)) return [];

  const firstListLine = items[0].lineIndex;
  const leadLines: string[] = [];
  for (let j = firstListLine - 1; j >= 0 && leadLines.length < 3; j -= 1) {
    const trimmed = lines[j].trim();
    if (!trimmed) continue;
    if (/^[-*_]{3,}$/.test(trimmed)) break;
    leadLines.push(trimmed);
  }

  const contextText = [...leadLines, ...trailingNotes].join("\n");
  const hasExplicitRecTag = items.some(item => REC_BADGE.test(item.bodyLines[0]));
  const hasChoiceIntent =
    /[?？]/.test(contextText) ||
    CHOICE_INTENT_RE.test(contextText) ||
    hasExplicitRecTag;

  if (!hasChoiceIntent) return [];

  return items.map((item) => {
    const joined = item.bodyLines.join(" ");
    const recommended = REC_BADGE.test(item.bodyLines[0]);

    const cleaned = stripMarkdown(joined);
    const { label, detail } = splitLabelAndDetail(cleaned);

    return {
      id: item.id,
      label,
      detail,
      reply: formatChoiceReply(item.id, label, contextText),
      recommended,
    };
  });
}

export type _ScanMarker = typeof isIgnorableTrailingLine | typeof CHOICE_INTENT_RE;
export { isSequentialList as _checkSequentialList, type RawListItem as _RawListItem };
