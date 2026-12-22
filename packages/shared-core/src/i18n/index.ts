import sk from './sk.json' with { type: 'json' };
import en from './en.json' with { type: 'json' };

export type Locale = 'sk' | 'en';

const DICTIONARIES: Record<Locale, Record<string, unknown>> = {
  sk,
  en,
};

function resolvePath(dict: Record<string, unknown>, key: string): string | undefined {
  const parts = key.split('.');
  let current: unknown = dict;
  for (const part of parts) {
    if (!current || typeof current !== 'object' || Array.isArray(current)) {
      return undefined;
    }
    current = (current as Record<string, unknown>)[part];
  }
  return typeof current === 'string' ? current : undefined;
}

export function t(
  locale: Locale,
  key: string,
  params?: Record<string, string | number>,
): string {
  const template = resolvePath(DICTIONARIES[locale] ?? DICTIONARIES.en, key) ?? key;
  if (!params) return template;
  return template.replace(/\{\{(\w+)\}\}/g, (_, token: string) =>
    params[token] !== undefined ? String(params[token]) : `{{${token}}}`,
  );
}

export { sk, en };
