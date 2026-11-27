import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  detectLocale,
  saveLocale,
  translate,
  type Locale,
  type MessageKey,
} from "./index";

interface LocaleContextValue {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  t: (key: MessageKey, params?: Record<string, string | number>) => string;
}

const LocaleContext = createContext<LocaleContextValue | null>(null);

function setMeta(selector: string, value: string) {
  const node = document.querySelector<HTMLMetaElement>(selector);
  if (node) node.content = value;
}

export function LocaleProvider({
  initialLocale,
  onChange,
  children,
}: {
  initialLocale?: Locale;
  onChange?: (locale: Locale) => void;
  children: ReactNode;
}) {
  const [locale, setLocaleState] = useState<Locale>(() => initialLocale ?? detectLocale());

  const setLocale = useCallback(
    (next: Locale) => {
      setLocaleState(next);
      saveLocale(next);
    },
    []
  );

  useEffect(() => {
    onChange?.(locale);
  }, [locale, onChange]);

  useEffect(() => {
    document.documentElement.lang = locale === "zh-HK" ? "zh-Hant-HK" : "en";
    document.title = translate(locale, "meta.title");
    setMeta('meta[name="description"]', translate(locale, "meta.description"));
    setMeta('meta[property="og:title"]', translate(locale, "meta.ogTitle"));
    setMeta('meta[property="og:description"]', translate(locale, "meta.ogDescription"));
  }, [locale]);

  const t = useCallback(
    (key: MessageKey, params?: Record<string, string | number>) =>
      translate(locale, key, params),
    [locale]
  );

  const value = useMemo(() => ({ locale, setLocale, t }), [locale, setLocale, t]);

  return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>;
}

export function useI18n(): LocaleContextValue {
  const value = useContext(LocaleContext);
  if (!value) throw new Error("useI18n must be used inside LocaleProvider");
  return value;
}
