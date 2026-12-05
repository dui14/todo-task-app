import { createContext, useContext, useMemo, type ReactNode } from "react"
import type { Lang } from "../settings/types"
import { translate, type MessageKey } from "./catalog"
import { LOCALE } from "./types"

export type { MessageKey } from "./catalog"
export { defineMessages, LANGUAGE_NAMES, LOCALE } from "./types"

export type TFunction = (key: MessageKey, vars?: Record<string, string | number>) => string

interface I18nValue {
  lang: Lang
  locale: string
  t: TFunction
}

const I18nContext = createContext<I18nValue>({ lang: "en", locale: LOCALE.en, t: (k, v) => translate("en", k, v) })

export function I18nProvider({ lang, children }: { lang: Lang; children: ReactNode }) {
  const value = useMemo<I18nValue>(() => ({ lang, locale: LOCALE[lang], t: (k, v) => translate(lang, k, v) }), [lang])
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>
}

export function useT(): I18nValue {
  return useContext(I18nContext)
}
