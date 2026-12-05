import type { Lang } from "../settings/types"

export type Messages<E extends Record<string, string>> = { en: E } & Record<Exclude<Lang, "en">, Record<keyof E, string>>

export function defineMessages<const E extends Record<string, string>>(m: Messages<E>): Messages<E> {
  return m
}

export const LOCALE: Record<Lang, string> = { en: "en-US", vi: "vi-VN", zh: "zh-CN", ja: "ja-JP" }

export const LANGUAGE_NAMES: Record<Lang, string> = { en: "English", vi: "Tiếng Việt", zh: "中文（简体）", ja: "日本語" }
