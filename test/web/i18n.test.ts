import { describe, expect, it } from "vitest"
import { catalog, translate } from "../../src/i18n/catalog"
import { LANGS } from "../../src/settings/types"

describe("i18n catalog", () => {
  it("has exactly the same keys and no empty strings in every language", () => {
    const en = Object.keys(catalog.en).sort()
    for (const lang of LANGS) {
      expect(Object.keys(catalog[lang]).sort(), lang).toEqual(en)
      for (const [k, v] of Object.entries(catalog[lang])) expect(v.trim(), `${lang}:${k}`).not.toBe("")
    }
  })

  it("keeps the same {placeholders} in every translation", () => {
    const vars = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join()
    for (const lang of LANGS)
      for (const k of Object.keys(catalog.en) as (keyof typeof catalog.en)[])
        expect(vars(catalog[lang][k]), `${lang}:${k}`).toBe(vars(catalog.en[k]))
  })

  it("interpolates variables", () => {
    expect(translate("en", "common.tasksCount", { count: 3 })).toBe("3 tasks")
    expect(translate("vi", "common.tasksCount", { count: 3 })).toBe("3 task")
    expect(translate("en", "nav.analytics")).toBe("Analytics")
  })
})
