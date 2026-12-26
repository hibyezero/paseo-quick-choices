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

  it("marks only explicit badges, not negative or descriptive mentions", () => {
    const rows = parseChoicesFromText([
      "请选择",
      "1. 暂不启用（不推荐）",
      "2. 查看推荐记录",
      "3. 本地预览 (Not recommended)",
      "4. 只读核对（推荐）",
      "5. Recommended settings",
      "6. 手动核验 [Recommended]",
    ].join("\n"));
    expect(rows.map(o => o.recommended)).toEqual([false, false, false, true, false, true]);
    expect(rows[0].reply).toBe("选 1：暂不启用（不推荐）");
    expect(rows[2].label).toBe("本地预览 (Not recommended)");
    expect(rows[5].reply).toBe("选 6：手动核验");
  });

  it("keeps nested numbers and child recommendations out of parent replies", () => {
    const options = parseChoicesFromText([
      "下一步选哪项？",
      "1. 先预览",
      "  1. 准备副本（推荐）",
      "  2. 核对画面",
      "2. 只看报告（推荐）",
      "  a) 标题",
      "  b) 摘要",
    ].join("\r\n"));
    expect(options.map(o => [o.reply, o.recommended])).toEqual([
      ["选 1：先预览", false], ["选 2：只看报告", true],
    ]);
  });

  it("never promotes children to complete an otherwise invalid list", () => {
    for (const reply of [
      "请选择\n1. 主项\n  2. 子项",
      "记录\n1. 主项\n  1. 子项（推荐）\n2. 结束",
      "请选择\n1. 主项\n  1. 子项甲\n  2. 子项乙",
      "请选择\n1. 甲\n3. 乙",
      "请选择\n" + Array.from({length: 7}, (_, i) => (i+1) + ". 主项").join("\n"),
    ]) expect(parseChoicesFromText(reply)).toEqual([]);
  });

  it("preserves continuations for uniformly indented options, including the last", () => {
    const rows = parseChoicesFromText("选哪个？\n  A. 只读（推荐・低风险）\n    预览\n  B. 修改\n    需要复核");
    expect(rows.map(r => [r.reply, r.recommended])).toEqual([
      ["选 A：只读 预览", true], ["选 B：修改 需要复核", false],
    ]);
  });

  it("does not turn a deep outline into decisions", () => {
    const options = parseChoicesFromText(
      "选哪个？\n1. 预览\n  1.1 子步骤（推荐）\n2. 自选\n    1. 甲\n    2. 乙\n    3. 丙",
    );
    expect(options.map(o => [o.reply, o.recommended])).toEqual([
      ["选 1：预览", false], ["选 2：自选", false],
    ]);
  });

  it("does not append an accidentally sequential child to an English choice list", () => {
    const rows = parseChoicesFromText("Which option?\n1. Keep\n2. Change\n  3. Explain (Recommended)");
    expect(rows.map(r => [r.reply, r.recommended])).toEqual([
      ["Option 1: Keep", false], ["Option 2: Change", false],
    ]);
  });

  it("skips bulleted child notes without losing the final option", () => {
    const rows = parseChoicesFromText("请选择\n1. 预览\n2. 修改\n  - 先备份（推荐）");
    expect(rows.map(o => [o.reply, o.recommended])).toEqual([
      ["选 1：预览", false], ["选 2：修改", false],
    ]);
  });

  it("handles a blank line before a short trailing note", () => {
    const rows = parseChoicesFromText("请选择？\n1. 甲\n   说明甲\n2. 乙\n   说明乙\n\n回数字即可");
    expect(rows.map(o => o.reply)).toEqual(["选 1：甲 说明甲", "选 2：乙 说明乙"]);
  });

  it("excludes parenthesized and dotted subheadings from the submitted text", () => {
    for (const child of ["(1) check", "（1）检查", "1.1、补充", "1.1补充", "2.1 Step", "1.1 分析风险", "1.2 时间预算", "1.2 B计划"]) {
      const rows = parseChoicesFromText("请选择\n1. 甲\n  " + child + "\n2. 乙");
      expect(rows.map(row => row.reply)).toEqual(["选 1：甲", "选 2：乙"]);
    }
  });

  it("keeps quantities on continuation lines, including decimal amounts and units", () => {
    for (const amount of ["1.5 GB", "2.5 倍", "1.25%", "8.9元", "1.5元/次", "2.5 倍速", "1.5 天内", "0.5", "1.99 GiB 可用"]) {
      const rows = parseChoicesFromText("请选择\n1. 保留\n2. 释放\n  " + amount);
      expect(rows[1].reply).toBe("选 2：释放 " + amount);
    }
  });

  it("does not attach a separated indented note to the last reply", () => {
    const rows = parseChoicesFromText("请选择\n1. 预览\n2. 修改\n  需确认\n\n  只回数字即可");
    expect(rows.map(r => r.reply)).toEqual(["选 1：预览", "选 2：修改 需确认"]);
  });

  it("preserves quantities before the next option, even when a unit touches text", () => {
    for (const amount of ["1.5GB可用", "1.5 周", "1.8TB剩余", "2.0小时", "0.5秒后"]) {
      const rows = parseChoicesFromText("请选择\n1. 释放\n  " + amount + "\n2. 保留");
      expect(rows[0].reply).toBe("选 1：释放 " + amount);
    }
  });
});
