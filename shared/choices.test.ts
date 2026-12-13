import { describe, expect, it } from "vitest";
import { formatChoiceReply, parseChoicesFromText } from "./choices";

describe("parseChoicesFromText", () => {
  it("parses bulleted bold Chinese choices with inline recommendation tag", () => {
    const reply = [
      "### 接下来怎么走？",
      "- **A（推荐）**：顺手更新当前进度，然后继续收尾。",
      "- **B**：先更新当前进度，再修订测试结论。",
      "- **C**：只更新当前进度，别的先不动。",
    ].join("\n");

    const options = parseChoicesFromText(reply);
    expect(options).toHaveLength(3);
    expect(options.map((o) => ({ id: o.id, recommended: o.recommended }))).toEqual([
      { id: "A", recommended: true },
      { id: "B", recommended: false },
      { id: "C", recommended: false },
    ]);
    expect(options[0].label).not.toContain("**");
    expect(options[0].label).not.toContain("推荐");
    expect(options[0].reply).toMatch(/^选 A：/);
  });

  it("parses English numbered choices and formats English reply automatically", () => {
    const reply = [
      "How would you like to proceed?",
      "1. (Recommended) Keep Postgres: lowest migration risk",
      "2. Switch to SQLite: simpler single-file deployment",
      "3. Defer the decision: keep current stub for now",
    ].join("\n");

    const options = parseChoicesFromText(reply);
    expect(options).toHaveLength(3);
    expect(options[0]).toMatchObject({
      id: "1",
      label: "Keep Postgres",
      detail: "lowest migration risk",
      recommended: true,
      reply: "Option 1: Keep Postgres",
    });
    expect(options[1]).toMatchObject({
      id: "2",
      label: "Switch to SQLite",
      recommended: false,
      reply: "Option 2: Switch to SQLite",
    });
  });

  it("parses bold heading choices like **A. 方案一**：细节", () => {
    const reply = [
      "请确认方案：",
      "**A. 保留现行主线**：只吸收思维和红线（推荐）",
      "**B. 顺带写跨区**：补充跨模块边界防串台",
    ].join("\n");

    const options = parseChoicesFromText(reply);
    expect(options).toHaveLength(2);
    expect(options[0].id).toBe("A");
    expect(options[0].label).toBe("保留现行主线");
    expect(options[0].recommended).toBe(true);
    expect(options[1].id).toBe("B");
    expect(options[1].label).toBe("顺带写跨区");
  });

  it("parses prefixed choices like Option A / 选项 A and plain numeric lists", () => {
    const reply = [
      "Which one?",
      "- Option A: Patch the parser",
      "- Option B: Leave it as-is",
    ].join("\n");

    const options = parseChoicesFromText(reply);
    expect(options).toHaveLength(2);
    expect(options[0].id).toBe("A");
    expect(options[0].reply).toBe("Option A: Patch the parser");

    const numReply = ["接下来怎么做？", "1、直接开跑", "2、先停一下"].join("\n");
    const numOptions = parseChoicesFromText(numReply);
    expect(numOptions).toHaveLength(2);
    expect(numOptions[0].id).toBe("1");
    expect(numOptions[0].reply).toBe("选 1：直接开跑");
  });

  it("does not false-match filenames, decimals, Windows paths, or lists without choice intent", () => {
    expect(parseChoicesFromText(["接下来查这几个文件：", "A.js", "B.ts"].join("\n"))).toHaveLength(0);
    expect(parseChoicesFromText(["选哪个盘？", "A:\\foo", "B:\\bar"].join("\n"))).toHaveLength(0);
    expect(
      parseChoicesFromText(["Summary of changes:", "1. Updated config", "2. Ran tests"].join("\n")),
    ).toHaveLength(0);
  });

  it("formats reply language based on option and context text", () => {
    expect(formatChoiceReply("1", "Deploy now", "Which option?")).toBe("Option 1: Deploy now");
    expect(formatChoiceReply("1", "Deploy now", "怎么选？")).toBe("选 1：Deploy now");
    expect(formatChoiceReply("A", "直接上线", "")).toBe("选 A：直接上线");
  });
});
