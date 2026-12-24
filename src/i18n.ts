import en from './locales/en.json' with { type: 'json' }
import zhCN from './locales/zh-CN.json' with { type: 'json' }
import zhTW from './locales/zh-TW.json' with { type: 'json' }
import ja from './locales/ja.json' with { type: 'json' }
import ko from './locales/ko.json' with { type: 'json' }
import es from './locales/es.json' with { type: 'json' }

export const languages = {
  en: 'English',
  'zh-CN': '简体中文',
  'zh-TW': '繁體中文',
  ja: '日本語',
  ko: '한국어',
  es: 'Español',
}
export type Locale = keyof typeof languages
export type Key = keyof typeof en
export const dictionaries: Record<Locale, Partial<typeof en>> = {
  en,
  'zh-CN': zhCN,
  'zh-TW': zhTW,
  ja,
  ko,
  es,
}
export function detect(
  saved: string | null,
  preferences: readonly string[] = [],
  fallback = '',
): Locale {
  if (saved && Object.hasOwn(languages, saved)) return saved as Locale
  for (const tag of [...preferences, fallback]) {
    const [base, ...variants] = tag.trim().toLowerCase().replaceAll('_', '-').split('-')
    if (base === 'zh') {
      if (variants[0] === 'hans') return 'zh-CN'
      if (variants[0] === 'hant') return 'zh-TW'
      const region = variants.find((v) => v.length === 2 || v.length === 1)
      return region && ['tw', 'hk', 'mo'].includes(region) ? 'zh-TW' : 'zh-CN'
    }
    if (base === 'ja' || base === 'ko' || base === 'es' || base === 'en') return base
  }
  return 'en'
}
export function translate(locale: Locale, key: Key, args: Record<string, string | number> = {}) {
  return (dictionaries[locale][key] || en[key]).replace(/\{(\w+)\}/g, (_, name) => String(args[name]))
}
