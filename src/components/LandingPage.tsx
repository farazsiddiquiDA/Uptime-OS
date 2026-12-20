import { ArrowRight, Camera, CheckCircle2, QrCode, Radio, ShieldCheck, Wrench } from 'lucide-react';

interface LandingPageProps {
  onGoogleSignIn: () => void;
  onLaunchDemo: (role: 'buyer' | 'supplier' | 'admin') => void;
  signingIn: boolean;
  authError: string | null;
}

export function LandingPage({
  onGoogleSignIn,
  onLaunchDemo,
  signingIn,
  authError,
}: LandingPageProps) {
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-8 px-6 py-4">
          <a
            href="#top"
            className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            UptimeOS
          </a>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
            <a
              href="#workflow"
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              How It Works
            </a>
            <a
              href="#parchiscan"
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              ParchiScan
            </a>
            <a
              href="#suppliers"
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              Supplier Network
            </a>
            <a
              href="#demo"
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              Demo Sandbox
            </a>
          </nav>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              disabled={signingIn}
              onClick={onGoogleSignIn}
              className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              {signingIn ? 'Signing in...' : 'Sign In with Google'}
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
                Emergency Industrial Spare-Parts Procurement
              </p>
              <h1
                className="mt-3 text-4xl font-bold tracking-tight text-slate-900 sm:text-5xl"
                style={{ textWrap: 'balance' }}
              >
                Find Parts. Restart Production.
              </h1>
              <p className="mt-4 max-w-xl text-base leading-relaxed text-slate-600">
                When a production line stops for a missing bearing, contactor, or solenoid valve, UptimeOS scans handwritten maintenance slips, alerts nearby verified dealers without forcing inventory uploads, and issues a server-verified QR gate pass for immediate pickup.
              </p>

              <div className="mt-7 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  disabled={signingIn}
                  onClick={onGoogleSignIn}
                  className="inline-flex items-center gap-2 rounded-lg bg-sky-700 px-5 py-3 text-sm font-semibold text-white hover:bg-sky-800 disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  {signingIn ? 'Connecting...' : 'Start with Google Sign-In'}
                  <ArrowRight className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onLaunchDemo('buyer')}
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-800 hover:bg-slate-100 whitespace-nowrap shrink-0"
                >
                  Try Demo Sandbox
                </button>
              </div>

              <p className="mt-4 text-xs text-slate-500">
                Built for plant maintenance teams, local industrial distributors, and factory surplus desks · Cloud SQL PostgreSQL + Gemini Vision
              </p>
            </div>

            <div className="lg:col-span-6">
              <div className="relative h-full min-h-[280px] overflow-hidden rounded-xl border border-slate-200 bg-slate-900">
                <img
                  src="/src/assets/images/hero_industrial_plant_1797601698799.jpg"
                  alt="Modern CNC manufacturing floor and maintenance station"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-slate-950/75 via-slate-950/20 to-transparent" />
                <div className="absolute bottom-4 left-4 right-4 text-white">
                  <p className="text-xs font-medium text-slate-200">
                    Demand-Driven Local Sourcing
                  </p>
                  <p className="mt-0.5 text-sm font-semibold">
                    AI extracts slip specs · Human approves · Matched dealers confirm stock live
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
                Built for high-urgency maintenance workflows
              </h2>
              <p className="mt-2 text-sm text-slate-600">
                Every stage separates machine extraction from human accountability so wrong parts never get dispatched.
              </p>
            </div>

            <div className="mt-10 grid gap-6 md:grid-cols-3">
              <div id="parchiscan" className="rounded-xl border border-slate-200 bg-slate-50/70 p-6">
                <Camera className="h-5 w-5 text-sky-700" />
                <h3 className="mt-4 text-base font-semibold text-slate-900">
                  01. ParchiScan Verification
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  Upload or capture handwritten maintenance slips. AI flags uncertain digits instead of guessing, shows the slip beside fields, and requires buyer approval before broadcast.
                </p>
              </div>

              <div id="suppliers" className="rounded-xl border border-slate-200 bg-slate-50/70 p-6">
                <Radio className="h-5 w-5 text-sky-700" />
                <h3 className="mt-4 text-base font-semibold text-slate-900">
                  02. Progressive Supplier Matching
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  Suppliers register categories and general parts—never full stock sheets. Top-matched nearby dealers are alerted in Wave 1 and can flag parchi discrepancies before quoting.
                </p>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-6">
                <QrCode className="h-5 w-5 text-sky-700" />
                <h3 className="mt-4 text-base font-semibold text-slate-900">
                  03. Atomic Reserve & QR Gate Pass
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  Private text and 60s voice chat keeps phone numbers private and auto-deletes after completion. Dual-confirmed reservations generate a server-verified QR gate pass.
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
                  Interactive Demo Sandbox · Sample Data Only
                </p>
                <h2 className="mt-1 text-xl font-bold tracking-tight text-slate-900">
                  Explore Buyer, Supplier, and Admin workspaces before signing in
                </h2>
                <p className="mt-2 text-sm text-slate-600">
                  Test ParchiScan slip review, Wave 1/Wave 2 matching, supplier mismatch flagging, private 60s voice/text chat, atomic reservations, QR pass verification, and IndiaMART fallback using clearly labelled sample data.
                </p>
              </div>
            </div>

            <div className="mt-6 grid gap-4 md:grid-cols-3">
              <button
                type="button"
                onClick={() => onLaunchDemo('buyer')}
                className="flex flex-col items-start rounded-xl border border-slate-200 bg-slate-50 p-5 text-left hover:border-sky-600 hover:bg-sky-50/40 transition-colors"
              >
                <Wrench className="h-5 w-5 text-sky-700" />
                <span className="mt-3 text-sm font-semibold text-slate-900">
                  Enter Demo as Factory Buyer
                </span>
                <span className="mt-1 text-xs text-slate-600">
                  Create parchi requests, compare offers, select reservations, and view QR passes.
                </span>
              </button>

              <button
                type="button"
                onClick={() => onLaunchDemo('supplier')}
                className="flex flex-col items-start rounded-xl border border-slate-200 bg-slate-50 p-5 text-left hover:border-sky-600 hover:bg-sky-50/40 transition-colors"
              >
                <CheckCircle2 className="h-5 w-5 text-emerald-700" />
                <span className="mt-3 text-sm font-semibold text-slate-900">
                  Enter Demo as Local Supplier
                </span>
                <span className="mt-1 text-xs text-slate-600">
                  Inspect parchi slips, flag mismatches, submit offers, and verify QR gate passes.
                </span>
              </button>

              <button
                type="button"
                onClick={() => onLaunchDemo('admin')}
                className="flex flex-col items-start rounded-xl border border-slate-200 bg-slate-50 p-5 text-left hover:border-sky-600 hover:bg-sky-50/40 transition-colors"
              >
                <ShieldCheck className="h-5 w-5 text-slate-700" />
                <span className="mt-3 text-sm font-semibold text-slate-900">
                  Enter Demo as Administrator
                </span>
                <span className="mt-1 text-xs text-slate-600">
                  Review reported accounts, categories, live requests, transactions, and audit logs.
                </span>
              </button>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 py-6 text-xs text-slate-500">
          <span>UptimeOS — Find Parts. Restart Production.</span>
          <span>Emergency Industrial Procurement Platform</span>
        </div>
      </footer>
    </div>
  );
}
