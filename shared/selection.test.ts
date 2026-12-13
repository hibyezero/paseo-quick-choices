import { describe, expect, it } from "vitest";
import { applyChoiceSelection } from "./selection";

const options = [
  { id: "1", label: "Continue" },
  { id: "2", label: "Stop" },
];

describe("applyChoiceSelection", () => {
  it("still records the choice after the in-memory card cache is gone", () => {
    const updated = applyChoiceSelection(undefined, {
      rowId: "quick-choices-9",
      selectedId: "1",
      selectedText: null,
      options,
      showCustomInput: true,
    });
    expect(updated).toEqual({
      rowId: "quick-choices-9",
      options,
      selectedId: "1",
      selectedText: null,
      showCustomInput: true,
    });
  });

  it("returns null without a cached card or fallback options", () => {
    expect(
      applyChoiceSelection(undefined, {
        rowId: "quick-choices-9",
        selectedId: "1",
        selectedText: null,
      }),
    ).toBeNull();
  });

  it("preserves cached options when recording a custom reply", () => {
    const cached = {
      rowId: "quick-choices-9",
      options,
      selectedId: null,
      selectedText: null,
    };
    const updated = applyChoiceSelection(cached, {
      rowId: "quick-choices-9",
      selectedId: "__custom__",
      selectedText: "Use option 2 instead",
      options: [
        { id: "x", label: "X" },
        { id: "y", label: "Y" },
      ],
    });
    expect(updated?.options).toBe(options);
    expect(updated?.selectedId).toBe("__custom__");
    expect(updated?.selectedText).toBe("Use option 2 instead");
  });
});
