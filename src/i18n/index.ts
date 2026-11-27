import type { MessageRef } from "../contracts";
import { en, zhHK, type MessageKey } from "./messages";

export type Locale = "en" | "zh-HK";
export const LOCALE_KEY = "bellwether.locale";
export { type MessageKey };

const DAY_NAMES: Record<Locale, string[]> = {
  en: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"],
  "zh-HK": ["星期一", "星期二", "星期三", "星期四", "星期五", "星期六", "星期日"],
};

const DAY_NAMES_SHORT: Record<Locale, string[]> = {
  en: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"],
  "zh-HK": ["一", "二", "三", "四", "五", "六", "日"],
};

const LOCATION_MAP: Record<string, string> = {
  "Riverside Ave": "河畔大道",
  "the north-side clinic": "北區診所",
  "Larkspur Park": "飛燕草公園",
  "the 4B bus loop": "4B 巴士迴圈",
  "the Ledger loading dock": "《日報》裝卸區",
  "the old cannery": "舊罐頭廠",
  "Mercer Street": "默瑟街",
  "the community garden": "社區花園",
  "Foundry Lane": "鑄造廠巷",
  "the library steps": "圖書館梯級",
  "an unknown street": "一條不知名的街道",
};

const BREED_MAP: Record<string, string> = {
  "Mixed breed": "混種",
  "Domestic Shorthair": "家短毛貓",
  "Domestic shorthair": "家短毛貓",
  "Domestic Medium Hair": "家中長毛貓",
  "Domestic Longhair": "家長毛貓",
  "Small bird": "小鳥",
};

const COLOR_TOKENS: Array<[string, string]> = [
  ["Black", "黑色"],
  ["White", "白色"],
  ["Brown", "棕色"],
  ["Gray", "灰色"],
  ["Grey", "灰色"],
  ["Blue", "藍色"],
  ["Cream", "奶油色"],
  ["Chocolate", "朱古力色"],
  ["Fawn", "淺黃褐色"],
  ["Red", "紅色"],
  ["Orange", "橙色"],
  ["Tan", "黃褐色"],
  ["Sable", "貂色"],
  ["Silver", "銀色"],
  ["Yellow", "黃色"],
  ["Calico", "三花"],
  ["Tortie", "玳瑁"],
  ["Tabby", "虎斑"],
  ["Torbie", "虎斑玳瑁"],
  ["Tricolor", "三色"],
  ["Brindle", "虎紋"],
  ["Merle", "隕石色"],
  ["Point", "重點色"],
  ["Lynx", "山貓紋"],
  ["Seal", "海豹色"],
  ["Flame", "火焰色"],
  ["Lilac", "丁香色"],
  ["Tick", "斑點"],
];

export function normalizeLocale(value: string | undefined | null): Locale {
  if (!value) return "en";
  const lang = value.toLowerCase();
  if (lang.startsWith("zh")) return "zh-HK";
  return "en";
}

export function detectLocale(): Locale {
  if (typeof window !== "undefined") {
    const query = new URLSearchParams(window.location.search).get("lang");
    if (query) return normalizeLocale(query);
    try {
      const stored = window.localStorage.getItem(LOCALE_KEY);
      if (stored) return normalizeLocale(stored);
    } catch {
      /* storage may be unavailable */
    }
    const languages = navigator.languages?.length ? navigator.languages : [navigator.language];
    const chinese = languages.find((language) => language.toLowerCase().startsWith("zh"));
    return normalizeLocale(chinese ?? languages[0]);
  }
  return "en";
}

export function saveLocale(locale: Locale): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(LOCALE_KEY, locale);
  } catch {
    /* storage may be unavailable */
  }
}

export function translate(
  locale: Locale,
  key: MessageKey,
  params?: Record<string, string | number>
): string {
  const template = (locale === "zh-HK" ? zhHK[key] : en[key]) ?? en[key] ?? key;
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (_, name: string) => {
    const value = params[name];
    if (value === undefined) return `{${name}}`;
    return typeof value === "number"
      ? new Intl.NumberFormat(locale === "zh-HK" ? "zh-HK" : "en").format(value)
      : String(value);
  });
}

export function dayName(locale: Locale, index: number): string {
  return DAY_NAMES[locale][index] ?? DAY_NAMES[locale][0];
}

export function dayNameShort(locale: Locale, index: number): string {
  return DAY_NAMES_SHORT[locale][index] ?? DAY_NAMES_SHORT[locale][0];
}

export function localizeAgeLabel(raw: string, locale: Locale): string {
  if (locale === "en") return raw;
  const match = raw.match(/^(\d+)\s*(year|month|week|day)s?$/i);
  if (!match) return raw;
  const value = Number(match[1]);
  const unit = match[2].toLowerCase();
  if (unit === "year" && value === 0) return "未滿 1 歲";
  const unitLabel =
    unit === "year" ? "歲" : unit === "month" ? "個月" : unit === "week" ? "星期" : "日";
  return `${value} ${unitLabel}`;
}

export function localizeColorLabel(raw: string, locale: Locale): string {
  if (locale === "en") return raw;
  let result = raw;
  for (const [english, chinese] of COLOR_TOKENS) {
    result = result.replace(new RegExp(`\\b${english}\\b`, "g"), chinese);
  }
  return result.replace(/\//g, "／");
}

export function localizeBreedLabel(raw: string, locale: Locale): string {
  if (locale === "en") return raw;
  return BREED_MAP[raw] ?? raw;
}

export function localizeWindow(raw: string, locale: Locale): string {
  if (locale === "en") return raw;
  return raw.replace(/\bto\b/g, "至");
}

export function localizeLocation(raw: string, locale: Locale): string {
  if (locale === "en") return raw;
  return LOCATION_MAP[raw] ?? raw;
}

export function localizeValue(
  value: string | MessageRef,
  locale: Locale
): string {
  if (typeof value === "string") return value;
  return translate(locale, value.key as MessageKey, value.params);
}

export function localizeLogMessage(message: MessageRef, locale: Locale): string {
  const params = { ...(message.params ?? {}) };
  if (typeof params.dayIndex === "number") {
    params.day = dayName(locale, params.dayIndex);
  }
  if (typeof params.slotKind === "string") {
    params.slot = translate(locale, `foster.${params.slotKind}` as MessageKey);
  }
  return translate(locale, message.key as MessageKey, params);
}

export function formatNumber(locale: Locale, value: number): string {
  return new Intl.NumberFormat(locale === "zh-HK" ? "zh-HK" : "en").format(value);
}
