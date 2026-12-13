import { describe, expect, it } from "vitest";
import { resolveLocale, t } from "./i18n";

describe("i18n", () => {
  it("resolves locale from explicit setting or host locale", () => {
    expect(resolveLocale("en", "zh-CN")).toBe("en");
    expect(resolveLocale("zh-CN", "en-US")).toBe("zh-CN");
    expect(resolveLocale("auto", "zh-CN")).toBe("zh-CN");
    expect(resolveLocale("auto", "zh_Hans")).toBe("zh-CN");
    expect(resolveLocale("auto", "en-US")).toBe("en");
    expect(resolveLocale("auto", undefined)).toBe("en");
  });

  it("interpolates placeholders in both English and Simplified Chinese", () => {
    expect(t("en", "card.headerSelected", { id: "1", label: "Deploy" })).toBe("✓ Selected 1: Deploy");
    expect(t("zh-CN", "card.headerSelected", { id: "1", label: "上线" })).toBe("✓ 已选择 1：上线");
  });
});
