import type { Lang } from "../settings/types"
import { common } from "./features/common"
import { calendar } from "./features/calendar"
import { data } from "./features/data"
import { notifications } from "./features/notifications"
import { themes } from "./features/themes"
import { views } from "./features/views"
import { desktop } from "./features/desktop"

const features = [common, views, calendar, data, notifications, themes, desktop] as const

type Union<T> = T extends readonly (infer U)[] ? U : never
type KeysOf<F> = F extends { en: infer E } ? keyof E : never
export type MessageKey = KeysOf<Union<typeof features>> & string

export const catalog = Object.fromEntries(
  (["en", "vi", "zh", "ja"] as const).map(lang => [lang, Object.assign({}, ...features.map(f => f[lang]))]),
) as Record<Lang, Record<MessageKey, string>>

export function translate(lang: Lang, key: MessageKey, vars?: Record<string, string | number>): string {
  const template = catalog[lang][key] ?? catalog.en[key] ?? key
  if (!vars) return template
  return template.replace(/\{(\w+)\}/g, (m, name: string) => (name in vars ? String(vars[name]) : m))
}
