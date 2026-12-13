export interface ChoiceCard {
  rowId: string;
  options: ReadonlyArray<{ id: string }>;
  selectedId: string | null;
  selectedText?: string | null;
  showCustomInput?: boolean;
}

/**
 * The click handler's card cache is in memory only. After the plugin reloads,
 * the timeline item still exists but the cache does not, so a click used to
 * return ok:false and the choice was never recorded. The client can resend the
 * options it is already showing.
 */
export function applyChoiceSelection<T extends ChoiceCard>(
  existing: T | undefined,
  input: {
    rowId: string;
    selectedId: string;
    selectedText: string | null;
    options?: T["options"];
    showCustomInput?: boolean;
  },
): T | null {
  const fallback =
    input.options && input.options.length >= 2
      ? ({
          rowId: input.rowId,
          options: input.options,
          selectedId: null,
          selectedText: null,
          ...(input.showCustomInput !== undefined ? { showCustomInput: input.showCustomInput } : {}),
        } as T)
      : undefined;
  const base = existing ?? fallback;
  if (!base) return null;
  return {
    ...base,
    selectedId: input.selectedId,
    selectedText: input.selectedText,
  };
}
