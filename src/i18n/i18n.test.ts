import { describe, expect, it } from "vitest";
import { en, zhHK } from "./messages";
import {
  localizeAgeLabel,
  localizeColorLabel,
  localizeLogMessage,
  localizeWindow,
  translate,
} from "./index";

describe("i18n", () => {
  it("has the same keys in both locales", () => {
    expect(Object.keys(zhHK).sort()).toEqual(Object.keys(en).sort());
  });

  it("interpolates numbers with the active locale", () => {
    expect(translate("en", "tabs.new", { n: 4 })).toBe("4 new");
    expect(translate("zh-HK", "report.source.intakes", { n: 11817 })).toBe(
      "11,817 次接收"
    );
  });

  it("formats Hong Kong age and colour labels", () => {
    expect(localizeAgeLabel("1 weeks", "zh-HK")).toBe("1 星期");
    expect(localizeAgeLabel("0 years", "zh-HK")).toBe("未滿 1 歲");
    expect(localizeColorLabel("Black/White", "zh-HK")).toBe("黑色／白色");
    expect(localizeWindow("2024-01-01 to 2024-12-31", "zh-HK")).toBe(
      "2024-01-01 至 2024-12-31"
    );
  });

  it("localises day and foster-slot log parameters", () => {
    expect(
      localizeLogMessage(
        { key: "log.dayOpen", params: { dayIndex: 0 } },
        "zh-HK"
      )
    ).toBe("星期一。北翼開門。");
    expect(
      localizeLogMessage(
        {
          key: "log.foster",
          params: { animal: "Basil", slotKind: "bottle" },
        },
        "zh-HK"
      )
    ).toBe("Basil 已前往暫託家庭（奶瓶餵養）。");
  });
});
