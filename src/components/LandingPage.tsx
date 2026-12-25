import { ArrowRight, Camera, CheckCircle2, QrCode, Radio, ShieldCheck, Wrench } from 'lucide-react';
import { LanguageToggle } from './LanguageToggle';
import { useLanguage } from '../lib/i18nContext';

interface LandingPageProps {
  onGoogleSignIn: () => void;
  onLaunchDemo: (role: 'buyer' | 'supplier' | 'technician' | 'admin') => void;
  signingIn: boolean;
  authError: string | null;
}

export function LandingPage({
  onGoogleSignIn,
  onLaunchDemo,
  signingIn,
  authError,
}: LandingPageProps) {
  const { t } = useLanguage();

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3.5 sm:gap-8 sm:px-6 sm:py-4">
          <a
            href="#top"
            className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            UptimeOS
          </a>

          <nav className="hidden lg:flex items-center gap-6 text-sm font-medium text-slate-600">
            <a
              href="#workflow"
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              {t('landing.navHow')}
            </a>
            <a
              href="#parchiscan"
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              {t('landing.navParchi')}
            </a>
            <a
              href="#suppliers"
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              {t('landing.navSuppliers')}
            </a>
            <a
              href="#demo"
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              {t('landing.navDemo')}
            </a>
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            <LanguageToggle />
            <button
              type="button"
              disabled={signingIn}
              onClick={onGoogleSignIn}
              className="rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap shrink-0 sm:px-4"
            >
              {signingIn ? t('common.signingIn') : t('common.signInGoogle')}
            </button>
          </div>
        </div>
      </header>

      <main id="top">
        {/* Hero Split */}
        <section className="mx-auto max-w-6xl px-6 py-12 lg:py-16">
          {authError && (
            <div className="mb-6 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
              {authError}
            </div>
          )}

          <div className="grid items-stretch gap-8 lg:grid-cols-12">
            <div className="flex flex-col justify-center lg:col-span-6">
              <p className="text-xs font-semibold tracking-wide text-sky-700">
                {t('landing.kicker')}
              </p>
              <h1
                className="mt-3 text-4xl font-bold tracking-tight text-slate-900 sm:text-5xl"
                style={{ textWrap: 'balance' }}
              >
                {t('landing.heroTitle')}
              </h1>
              <p className="mt-4 max-w-xl text-base leading-relaxed text-slate-600">
                {t('landing.heroBody')}
              </p>

              <div className="mt-7 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  disabled={signingIn}
                  onClick={onGoogleSignIn}
                  className="inline-flex items-center gap-2 rounded-lg bg-sky-700 px-5 py-3 text-sm font-semibold text-white hover:bg-sky-800 disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  {signingIn ? t('landing.heroCtaConnecting') : t('landing.heroCtaPrimary')}
                  <ArrowRight className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onLaunchDemo('buyer')}
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-800 hover:bg-slate-100 whitespace-nowrap shrink-0"
                >
                  {t('landing.heroCtaDemo')}
                </button>
              </div>

              <p className="mt-4 text-xs text-slate-500">
                {t('landing.heroFootnote')}
              </p>
            </div>

            <div className="lg:col-span-6">
              <div className="relative h-full min-h-[280px] overflow-hidden rounded-xl border border-slate-200 bg-slate-900">
                <img
                  src="/src/assets/images/hero_industrial_plant_1797601698799.jpg"
                  alt={t('landing.heroImageAlt')}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-slate-950/75 via-slate-950/20 to-transparent" />
                <div className="absolute bottom-4 left-4 right-4 text-white">
                  <p className="text-xs font-medium text-slate-200">
                    {t('landing.heroImageKicker')}
                  </p>
                  <p className="mt-0.5 text-sm font-semibold">
                    {t('landing.heroImageCaption')}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Mechanism-to-Outcome Capabilities */}
        <section id="workflow" className="border-y border-slate-200 bg-white py-14">
          <div className="mx-auto max-w-6xl px-6">
            <div className="max-w-2xl">
              <h2 className="text-2xl font-bold tracking-tight text-slate-900">
                {t('landing.workflowTitle')}
              </h2>
              <p className="mt-2 text-sm text-slate-600">
                {t('landing.workflowSubtitle')}
              </p>
            </div>

            <div className="mt-10 grid gap-6 md:grid-cols-3">
              <div id="parchiscan" className="rounded-xl border border-slate-200 bg-slate-50/70 p-6">
                <Camera className="h-5 w-5 text-sky-700" />
                <h3 className="mt-4 text-base font-semibold text-slate-900">
                  {t('landing.card1Title')}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  {t('landing.card1Body')}
                </p>
              </div>

              <div id="suppliers" className="rounded-xl border border-slate-200 bg-slate-50/70 p-6">
                <Radio className="h-5 w-5 text-sky-700" />
                <h3 className="mt-4 text-base font-semibold text-slate-900">
                  {t('landing.card2Title')}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  {t('landing.card2Body')}
                </p>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-6">
                <QrCode className="h-5 w-5 text-sky-700" />
                <h3 className="mt-4 text-base font-semibold text-slate-900">
                  {t('landing.card3Title')}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  {t('landing.card3Body')}
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Interactive Demo Sandbox Entry */}
        <section id="demo" className="mx-auto max-w-6xl px-6 py-14">
          <div className="rounded-xl border border-slate-200 bg-white p-6 sm:p-8">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="max-w-2xl">
                <p className="text-xs font-semibold text-amber-700">
                  {t('landing.demoKicker')}
                </p>
                <h2 className="mt-1 text-xl font-bold tracking-tight text-slate-900">
                  {t('landing.demoTitle')}
                </h2>
                <p className="mt-2 text-sm text-slate-600">
                  {t('landing.demoBody')}
                </p>
              </div>
            </div>

            <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <button
                type="button"
                onClick={() => onLaunchDemo('buyer')}
                className="flex flex-col items-start rounded-xl border border-slate-200 bg-slate-50 p-5 text-left hover:border-sky-600 hover:bg-sky-50/40 transition-colors"
              >
                <Wrench className="h-5 w-5 text-sky-700" />
                <span className="mt-3 text-sm font-semibold text-slate-900">
                  {t('landing.demoBuyerTitle')}
                </span>
                <span className="mt-1 text-xs text-slate-600">
                  {t('landing.demoBuyerDesc')}
                </span>
              </button>

              <button
                type="button"
                onClick={() => onLaunchDemo('supplier')}
                className="flex flex-col items-start rounded-xl border border-slate-200 bg-slate-50 p-5 text-left hover:border-sky-600 hover:bg-sky-50/40 transition-colors"
              >
                <CheckCircle2 className="h-5 w-5 text-emerald-700" />
                <span className="mt-3 text-sm font-semibold text-slate-900">
                  {t('landing.demoSupplierTitle')}
                </span>
                <span className="mt-1 text-xs text-slate-600">
                  {t('landing.demoSupplierDesc')}
                </span>
              </button>

              <button
                type="button"
                onClick={() => onLaunchDemo('technician')}
                className="flex flex-col items-start rounded-xl border border-slate-200 bg-slate-50 p-5 text-left hover:border-sky-600 hover:bg-sky-50/40 transition-colors"
              >
                <Wrench className="h-5 w-5 text-amber-700" />
                <span className="mt-3 text-sm font-semibold text-slate-900">
                  {t('landing.demoTechTitle')}
                </span>
                <span className="mt-1 text-xs text-slate-600">
                  {t('landing.demoTechDesc')}
                </span>
              </button>

              <button
                type="button"
                onClick={() => onLaunchDemo('admin')}
                className="flex flex-col items-start rounded-xl border border-slate-200 bg-slate-50 p-5 text-left hover:border-sky-600 hover:bg-sky-50/40 transition-colors"
              >
                <ShieldCheck className="h-5 w-5 text-slate-700" />
                <span className="mt-3 text-sm font-semibold text-slate-900">
                  {t('landing.demoAdminTitle')}
                </span>
                <span className="mt-1 text-xs text-slate-600">
                  {t('landing.demoAdminDesc')}
                </span>
              </button>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 py-6 text-xs text-slate-500">
          <span>{t('landing.footerBrand')}</span>
          <span>{t('landing.footerSub')}</span>
        </div>
      </footer>
    </div>
  );
}
