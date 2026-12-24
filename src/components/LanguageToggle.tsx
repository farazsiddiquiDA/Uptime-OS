import { useLanguage } from '../lib/i18nContext';

export function LanguageToggle() {
  const { lang, setLanguage, t } = useLanguage();

  return (
    <div
      role="group"
      aria-label={t('common.languageToggle')}
      className="inline-flex items-center rounded-lg bg-slate-100 p-0.5 border border-slate-200 shrink-0"
    >
      <button
        type="button"
        aria-pressed={lang === 'en'}
        onClick={() => setLanguage('en')}
        className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
          lang === 'en'
            ? 'bg-white text-slate-900 shadow-sm'
            : 'text-slate-600 hover:text-slate-900'
        }`}
      >
        EN
      </button>
      <button
        type="button"
        aria-pressed={lang === 'mr'}
        onClick={() => setLanguage('mr')}
        className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
          lang === 'mr'
            ? 'bg-white text-slate-900 shadow-sm'
            : 'text-slate-600 hover:text-slate-900'
        }`}
      >
        मराठी
      </button>
    </div>
  );
}
