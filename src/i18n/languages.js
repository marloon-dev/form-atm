// Os 30 idiomas previstos. Só aparecem no seletor os que já têm arquivo em locales/.
// `name` é o nome no próprio idioma (é assim que a pessoa procura o dela).
export const DEFAULT_LANG = 'pt-BR';

export const LANGUAGES = [
  { code: 'pt-BR', name: 'Português (Brasil)', english: 'Portuguese (Brazil)' },
  { code: 'pt-PT', name: 'Português (Portugal)', english: 'Portuguese (Portugal)' },
  { code: 'en', name: 'English', english: 'English' },
  { code: 'es', name: 'Español', english: 'Spanish' },
  { code: 'fr', name: 'Français', english: 'French' },
  { code: 'de', name: 'Deutsch', english: 'German' },
  { code: 'it', name: 'Italiano', english: 'Italian' },
  { code: 'nl', name: 'Nederlands', english: 'Dutch' },
  { code: 'pl', name: 'Polski', english: 'Polish' },
  { code: 'sv', name: 'Svenska', english: 'Swedish' },
  { code: 'da', name: 'Dansk', english: 'Danish' },
  { code: 'nb', name: 'Norsk', english: 'Norwegian' },
  { code: 'fi', name: 'Suomi', english: 'Finnish' },
  { code: 'cs', name: 'Čeština', english: 'Czech' },
  { code: 'el', name: 'Ελληνικά', english: 'Greek' },
  { code: 'tr', name: 'Türkçe', english: 'Turkish' },
  { code: 'ro', name: 'Română', english: 'Romanian' },
  { code: 'hu', name: 'Magyar', english: 'Hungarian' },
  { code: 'ru', name: 'Русский', english: 'Russian' },
  { code: 'uk', name: 'Українська', english: 'Ukrainian' },
  { code: 'ar', name: 'العربية', english: 'Arabic', dir: 'rtl' },
  { code: 'he', name: 'עברית', english: 'Hebrew', dir: 'rtl' },
  { code: 'hi', name: 'हिन्दी', english: 'Hindi' },
  { code: 'zh-CN', name: '中文（简体）', english: 'Chinese (Simplified)' },
  { code: 'zh-TW', name: '中文（繁體）', english: 'Chinese (Traditional)' },
  { code: 'ja', name: '日本語', english: 'Japanese' },
  { code: 'ko', name: '한국어', english: 'Korean' },
  { code: 'id', name: 'Bahasa Indonesia', english: 'Indonesian' },
  { code: 'th', name: 'ไทย', english: 'Thai' },
  { code: 'vi', name: 'Tiếng Việt', english: 'Vietnamese' },
];

/**
 * Idioma mais próximo dos preferidos do aparelho.
 * pt-PT → Portugal; pt, pt-BR, pt-AO, pt-MZ… → Brasil; es-MX → es; zh-HK → zh-TW.
 */
export function matchLanguage(preferred = [], available = LANGUAGES.map((l) => l.code)) {
  const has = (c) => available.includes(c);
  for (const raw of preferred) {
    if (!raw) continue;
    const tag = String(raw).replace('_', '-');
    const [base, region = ''] = tag.split('-');
    const lower = base.toLowerCase();
    const reg = region.toUpperCase();
    if (has(tag)) return tag;
    if (lower === 'pt') return reg === 'PT' && has('pt-PT') ? 'pt-PT' : 'pt-BR';
    if (lower === 'zh') {
      const trad = ['TW', 'HK', 'MO', 'HANT'].includes(reg);
      if (trad && has('zh-TW')) return 'zh-TW';
      if (has('zh-CN')) return 'zh-CN';
      continue;
    }
    if (lower === 'no' || lower === 'nn') { if (has('nb')) return 'nb'; continue; }
    if (lower === 'iw' && has('he')) return 'he';
    if (lower === 'in' && has('id')) return 'id';
    if (has(lower)) return lower;
  }
  return DEFAULT_LANG;
}
