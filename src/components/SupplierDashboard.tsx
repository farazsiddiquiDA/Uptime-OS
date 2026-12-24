import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  MessageSquare,
  QrCode,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import type {
  ChatMessageItem,
  RequestBundle,
  SupplierProfile,
  TransactionItem,
  TrustScore,
} from '../types/uptime';
import { ChatPanel } from './ChatPanel';
import { QrCodeDisplay } from './QrCodeDisplay';
import { useLanguage } from '../lib/i18nContext';

interface SupplierDashboardProps {
  supplierProfile: SupplierProfile;
  trustScore: TrustScore | null;
  requests: RequestBundle[];
  transactions: TransactionItem[];
  onMarkViewed: (requestId: number) => Promise<void>;
  onRespondParchi: (
    requestId: number,
    payload: {
      parchiVerificationStatus: 'verified_match' | 'mismatch_flagged' | 'clarification_needed';
      mismatchNote?: string;
      availabilityStatus: 'confirmed_available' | 'declined' | 'clarifying';
    },
  ) => Promise<void>;
  onSubmitOffer: (
    requestId: number,
    payload: {
      confirmedPartDetails: string;
      compatibilityType: 'exact_match' | 'verified_alternative' | 'needs_verification';
      availableQuantity: number;
      unitPrice: number;
      pickupLocation: string;
      estimatedEtaMinutes: number;
      remarks?: string;
    },
  ) => Promise<void>;
  onConfirmReservation: (
    reservationId: number,
    confirm: boolean,
    failureReason?: string,
  ) => Promise<void>;
  onAgreeGatePass: (gatePassId: number) => Promise<void>;
  onVerifyGatePass: (passCode: string, token: string) => Promise<string>;
  onOpenChat: (requestId: number, supplierProfileId: number) => Promise<number>;
  onLoadChatMessages: (conversationId: number) => Promise<ChatMessageItem[]>;
  onSendChatText: (conversationId: number, text: string) => Promise<void>;
  onSendChatVoice: (
    conversationId: number,
    voice: { mimeType: string; audioDataBase64: string; durationSeconds: number },
  ) => Promise<void>;
  onPurgeChat: (conversationId: number) => Promise<void>;
  onFetchRequestImage: (requestId: number) => Promise<string | null>;
}

export function SupplierDashboard({
  supplierProfile,
  trustScore,
  requests,
  transactions,
  onMarkViewed,
  onRespondParchi,
  onSubmitOffer,
  onConfirmReservation,
  onAgreeGatePass,
  onVerifyGatePass,
  onOpenChat,
  onLoadChatMessages,
  onSendChatText,
  onSendChatVoice,
  onPurgeChat,
  onFetchRequestImage,
}: SupplierDashboardProps) {
  const { t, tStatus } = useLanguage();
  const [tab, setTab] = useState<'inbox' | 'verify_qr' | 'trust' | 'profile'>('inbox');
  const [selectedReqId, setSelectedReqId] = useState<number | null>(requests[0]?.request.id ?? null);
  const [parchiUrl, setParchiUrl] = useState<string | null>(null);

  // Parchi check & availability form
  const [parchiCheck, setParchiCheck] = useState<
    'verified_match' | 'mismatch_flagged' | 'clarification_needed'
  >('verified_match');
  const [mismatchNote, setMismatchNote] = useState('');
  const [availabilityStatus, setAvailabilityStatus] = useState<
    'confirmed_available' | 'declined' | 'clarifying'
  >('confirmed_available');

  // Offer submission form
  const [confirmedPartDetails, setConfirmedPartDetails] = useState('');
  const [compatibilityType, setCompatibilityType] = useState<
    'exact_match' | 'verified_alternative' | 'needs_verification'
  >('exact_match');
  const [availableQty, setAvailableQty] = useState('4');
  const [unitPrice, setUnitPrice] = useState('');
  const [pickupLocation, setPickupLocation] = useState(supplierProfile.address);
  const [etaMinutes, setEtaMinutes] = useState('20');
  const [remarks, setRemarks] = useState('');

  // QR Pass Verifier
  const [verifyCode, setVerifyCode] = useState('');
  const [verifyToken, setVerifyToken] = useState('');
  const [qrRawJson, setQrRawJson] = useState('');
  const [verifyResult, setVerifyResult] = useState<string | null>(null);
  const [verifyError, setVerifyError] = useState<string | null>(null);

  // Chat
  const [activeConvId, setActiveConvId] = useState<number | null>(null);
  const [chatMessages, setChatMessages] = useState<ChatMessageItem[]>([]);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const selected =
    requests.find((r) => r.request.id === selectedReqId) ?? requests[0] ?? null;

  useEffect(() => {
    let active = true;
    setActiveConvId(null);
    setChatMessages([]);
    if (!selected) {
      setParchiUrl(null);
      return;
    }

    onMarkViewed(selected.request.id).catch(() => {});

    const existingResp = selected.responses.find(
      (r) => r.supplierProfileId === supplierProfile.id,
    );
    if (existingResp) {
      setParchiCheck(existingResp.parchiVerificationStatus);
      setMismatchNote(existingResp.mismatchNote ?? '');
      setAvailabilityStatus(existingResp.availabilityStatus);
    } else {
      setParchiCheck('verified_match');
      setMismatchNote('');
      setAvailabilityStatus('confirmed_available');
    }

    const spec = selected.approvedSpecs;
    if (spec) {
      setConfirmedPartDetails(
        [spec.manufacturer, spec.partNumber, spec.partName].filter(Boolean).join(' '),
      );
      setAvailableQty(String(spec.quantity || 1));
    }

    if (selected.demoImageDataUrl) {
      setParchiUrl(selected.demoImageDataUrl);
    } else if (selected.hasImage) {
      onFetchRequestImage(selected.request.id)
        .then((u) => {
          if (active) setParchiUrl(u);
        })
        .catch(() => {
          if (active) setParchiUrl(null);
        });
    } else {
      setParchiUrl(null);
    }

    return () => {
      active = false;
    };
  }, [selected?.request.id]);

  const myResponse = selected?.responses.find(
    (r) => r.supplierProfileId === supplierProfile.id,
  );
  const isAvailabilityConfirmed = myResponse?.availabilityStatus === 'confirmed_available';

  const myReservations =
    selected?.reservations.filter((r) => r.supplierProfileId === supplierProfile.id) ?? [];

  const handleOpenChat = async () => {
    if (!selected) return;
    const convId = await onOpenChat(selected.request.id, supplierProfile.id);
    setActiveConvId(convId);
    const msgs = await onLoadChatMessages(convId);
    setChatMessages(msgs);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-200/70 p-1">
          <button
            type="button"
            onClick={() => setTab('inbox')}
            className={`rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              tab === 'inbox' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            {t('sup.tabInbox', { count: requests.length })}
          </button>
          <button
            type="button"
            onClick={() => setTab('verify_qr')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              tab === 'verify_qr' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            <QrCode className="h-3.5 w-3.5" />
            {t('sup.tabVerifyQr')}
          </button>
          <button
            type="button"
            onClick={() => setTab('trust')}
            className={`rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              tab === 'trust' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            {t('sup.tabTrust', { count: transactions.length })}
          </button>
          <button
            type="button"
            onClick={() => setTab('profile')}
            className={`rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              tab === 'profile' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            {t('sup.tabProfile')}
          </button>
        </div>

        <div className="text-xs text-slate-600">
          {supplierProfile.businessName} ·{' '}
          <span className="font-mono font-semibold text-slate-900 tabular-nums">
            {trustScore?.score !== null && trustScore?.score !== undefined
              ? t('buyer.trustScore', { score: trustScore.score })
              : t('sup.newSupplierRating')}
          </span>
        </div>
      </div>

      {statusMessage && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-900">
          {statusMessage}
        </div>
      )}
      {errorMsg && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium text-red-800">
          {errorMsg}
        </div>
      )}

      {tab === 'verify_qr' ? (
        <div className="mx-auto max-w-xl rounded-xl border border-slate-200 bg-white p-6">
          <h3 className="text-base font-bold text-slate-900">{t('sup.qrTitle')}</h3>
          <p className="mt-1 text-xs text-slate-600">{t('sup.qrSubtitle')}</p>

          <div className="mt-4 space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                {t('sup.qrJsonLabel')}
              </label>
              <input
                value={qrRawJson}
                onChange={(e) => {
                  const val = e.target.value;
                  setQrRawJson(val);
                  try {
                    const parsed = JSON.parse(val);
                    if (parsed.passCode) setVerifyCode(String(parsed.passCode));
                    if (parsed.token) setVerifyToken(String(parsed.token));
                  } catch {
                    // ignore partial input
                  }
                }}
                placeholder='{"passCode":"GP-2026-...","token":"..."}'
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs"
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  {t('sup.qrCodeLabel')}
                </label>
                <input
                  value={verifyCode}
                  onChange={(e) => setVerifyCode(e.target.value)}
                  placeholder="GP-2026-12345"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  {t('sup.qrTokenLabel')}
                </label>
                <input
                  value={verifyToken}
                  onChange={(e) => setVerifyToken(e.target.value)}
                  placeholder={t('sup.qrTokenPh')}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
                />
              </div>
            </div>

            <button
              type="button"
              onClick={async () => {
                setVerifyError(null);
                setVerifyResult(null);
                try {
                  const msg = await onVerifyGatePass(verifyCode, verifyToken);
                  setVerifyResult(msg);
                } catch (err) {
                  setVerifyError(err instanceof Error ? err.message : t('sup.qrVerifyFailed'));
                }
              }}
              className="inline-flex items-center gap-2 rounded-lg bg-sky-700 px-5 py-2.5 text-xs font-semibold text-white hover:bg-sky-800"
            >
              <ShieldCheck className="h-4 w-4" />
              {t('sup.qrVerifyCta')}
            </button>

            {verifyResult && (
              <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs font-medium text-emerald-900">
                {verifyResult}
              </div>
            )}
            {verifyError && (
              <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-800">
                {verifyError}
              </div>
            )}
          </div>
        </div>
      ) : tab === 'trust' ? (
        <div className="space-y-5">
          <div className="rounded-xl border border-slate-200 bg-white p-6">
            <h3 className="text-base font-bold text-slate-900">{t('sup.trustTitle')}</h3>
            <p className="mt-1 text-xs text-slate-500">{t('sup.trustSubtitle')}</p>

            <div className="mt-5 grid gap-4 sm:grid-cols-5">
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                <span className="text-xs text-slate-500">{t('sup.metricOverall')}</span>
                <p className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums">
                  {trustScore?.score !== null && trustScore?.score !== undefined
                    ? `${trustScore.score}/100`
                    : 'N/A'}
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                <span className="text-xs text-slate-500">{t('sup.metricResponseRate')}</span>
                <p className="mt-1 font-mono text-xl font-bold text-slate-900 tabular-nums">
                  {trustScore?.responseRatePct !== null && trustScore?.responseRatePct !== undefined
                    ? `${trustScore.responseRatePct}%`
                    : '—'}
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                <span className="text-xs text-slate-500">{t('sup.metricAvgResponse')}</span>
                <p className="mt-1 font-mono text-xl font-bold text-slate-900 tabular-nums">
                  {trustScore?.avgResponseMinutes !== null &&
                  trustScore?.avgResponseMinutes !== undefined
                    ? `${trustScore.avgResponseMinutes}m`
                    : '—'}
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                <span className="text-xs text-slate-500">{t('sup.metricStockAccuracy')}</span>
                <p className="mt-1 font-mono text-xl font-bold text-slate-900 tabular-nums">
                  {trustScore?.stockAccuracyPct !== null &&
                  trustScore?.stockAccuracyPct !== undefined
                    ? `${trustScore.stockAccuracyPct}%`
                    : '—'}
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                <span className="text-xs text-slate-500">{t('sup.metricFulfilment')}</span>
                <p className="mt-1 font-mono text-xl font-bold text-slate-900 tabular-nums">
                  {trustScore?.fulfilmentRatePct !== null &&
                  trustScore?.fulfilmentRatePct !== undefined
                    ? `${trustScore.fulfilmentRatePct}%`
                    : '—'}
                </p>
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-6">
            <h3 className="text-base font-bold text-slate-900">{t('sup.fulfilledTitle')}</h3>
            {transactions.length === 0 ? (
              <p className="mt-3 text-xs text-slate-500">{t('sup.fulfilledEmpty')}</p>
            ) : (
              <div className="mt-3 divide-y divide-slate-100 text-sm">
                {transactions.map((txn) => (
                  <div key={txn.id} className="flex items-center justify-between py-2.5">
                    <div>
                      <span className="font-mono text-xs font-semibold text-slate-800">
                        {txn.transactionCode}
                      </span>
                      <p className="text-slate-700">{txn.partSummary}</p>
                    </div>
                    <div className="text-right font-mono tabular-nums">
                      <p className="font-semibold text-slate-900">
                        INR {txn.totalPrice.toLocaleString()}
                      </p>
                      <p className="text-xs text-slate-500">
                        {t('common.qty')} {txn.quantity}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : tab === 'profile' ? (
        <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-3 text-sm">
          <h3 className="text-base font-bold text-slate-900">{t('sup.profileTitle')}</h3>
          <p className="text-xs text-slate-500">{t('sup.profilePrivacy')}</p>
          <div className="grid gap-4 pt-2 sm:grid-cols-2">
            <div>
              <span className="text-xs text-slate-500">{t('sup.profileBusinessName')}</span>
              <p className="font-semibold text-slate-900">{supplierProfile.businessName}</p>
            </div>
            <div>
              <span className="text-xs text-slate-500">{t('sup.profileBusinessType')}</span>
              <p className="font-semibold text-slate-900">{supplierProfile.businessType}</p>
            </div>
            <div>
              <span className="text-xs text-slate-500">{t('sup.profileAddress')}</span>
              <p className="text-slate-800">
                {supplierProfile.address}, {supplierProfile.city}
              </p>
            </div>
            <div>
              <span className="text-xs text-slate-500">{t('sup.profileMaxRadius')}</span>
              <p className="font-mono text-slate-800 tabular-nums">
                {supplierProfile.maxAlertRadiusKm} {t('common.km')}
              </p>
            </div>
          </div>
          <div>
            <span className="text-xs text-slate-500">{t('sup.profileParts')}</span>
            <p className="mt-1 text-slate-800">{supplierProfile.generalPartsText}</p>
          </div>
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Request Inbox */}
          <div className="space-y-2.5 lg:col-span-4">
            {requests.length === 0 ? (
              <div className="rounded-xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500">
                {t('sup.inboxEmpty')}
              </div>
            ) : (
              requests.map((item) => {
                const isSelected = selected?.request.id === item.request.id;
                return (
                  <button
                    key={item.request.id}
                    type="button"
                    onClick={() => setSelectedReqId(item.request.id)}
                    className={`w-full rounded-xl border p-4 text-left transition-colors ${
                      isSelected
                        ? 'border-sky-600 bg-white ring-1 ring-sky-600'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs text-slate-500">
                      <span className="font-mono font-semibold text-slate-800">
                        {item.request.requestCode}
                      </span>
                      <span className="font-mono tabular-nums">
                        {item.myNotification?.distanceKm ?? '—'} {t('common.km')}
                      </span>
                    </div>
                    <p className="mt-1 text-sm font-semibold text-slate-900">
                      {item.approvedSpecs?.partName}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      {item.approvedSpecs?.partNumber || t('common.noPartNo')} · {t('common.qty')}{' '}
                      {item.approvedSpecs?.quantity} · <span>{tStatus(item.request.status)}</span>
                    </p>
                  </button>
                );
              })
            )}
          </div>

          {/* Supplier Request Inspection & Response */}
          <div className="space-y-5 lg:col-span-8">
            {!selected ? (
              <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
                {t('sup.selectPrompt')}
              </div>
            ) : (
              <>
                {/* Specs + Original Parchi Side-by-Side */}
                <div className="rounded-xl border border-slate-200 bg-white p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
                    <div>
                      <p className="font-mono text-xs font-semibold text-slate-500">
                        {selected.request.requestCode} ·{' '}
                        {t('sup.matchedDistance', {
                          dist: selected.myNotification?.distanceKm ?? '—',
                        })}
                      </p>
                      <h2 className="mt-0.5 text-xl font-bold text-slate-900">
                        {selected.approvedSpecs?.partName}
                      </h2>
                    </div>
                    <button
                      type="button"
                      onClick={handleOpenChat}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                    >
                      <MessageSquare className="h-3.5 w-3.5" />
                      {t('sup.messageBuyer')}
                    </button>
                  </div>

                  <div className="mt-4 grid gap-5 md:grid-cols-2">
                    <div className="space-y-2 text-sm">
                      <h4 className="text-xs font-semibold text-slate-500">
                        {t('sup.buyerApprovedSpecs')}
                      </h4>
                      <dl className="grid grid-cols-2 gap-x-3 gap-y-2 text-xs">
                        <dt className="text-slate-500">{t('sup.specManufacturer')}</dt>
                        <dd className="font-medium text-slate-900">
                          {selected.approvedSpecs?.manufacturer || '—'}
                        </dd>
                        <dt className="text-slate-500">{t('sup.specPartNumber')}</dt>
                        <dd className="font-mono font-semibold text-slate-900">
                          {selected.approvedSpecs?.partNumber || '—'}
                        </dd>
                        <dt className="text-slate-500">{t('sup.specModel')}</dt>
                        <dd className="text-slate-800">{selected.approvedSpecs?.model || '—'}</dd>
                        <dt className="text-slate-500">{t('sup.specQty')}</dt>
                        <dd className="font-mono font-semibold text-slate-900 tabular-nums">
                          {selected.approvedSpecs?.quantity}
                        </dd>
                        <dt className="text-slate-500">{t('sup.specDimensions')}</dt>
                        <dd className="text-slate-800">
                          {selected.approvedSpecs?.dimensions || '—'}
                        </dd>
                        <dt className="text-slate-500">{t('sup.specVoltage')}</dt>
                        <dd className="text-slate-800">
                          {selected.approvedSpecs?.voltagePower || '—'}
                        </dd>
                      </dl>
                    </div>

                    <div>
                      <h4 className="text-xs font-semibold text-slate-500">
                        {t('sup.originalParchiAuthorized')}
                      </h4>
                      {parchiUrl ? (
                        <img
                          src={parchiUrl}
                          alt={t('sup.buyerSlipAlt')}
                          referrerPolicy="no-referrer"
                          className="mt-2 max-h-56 w-full rounded-lg border border-slate-200 bg-slate-950 object-contain"
                        />
                      ) : (
                        <div className="mt-2 flex h-40 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-xs text-slate-500">
                          {t('sup.manualNoSlip')}
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Pending Reservation Action */}
                {myReservations
                  .filter((r) => r.status === 'pending_supplier_confirm')
                  .map((r) => (
                    <div
                      key={r.id}
                      className="rounded-xl border border-sky-300 bg-sky-50 p-5 space-y-3"
                    >
                      <h4 className="text-sm font-bold text-sky-950">
                        {t('sup.pendingResvTitle')}
                      </h4>
                      <p className="text-xs text-sky-900">{t('sup.pendingResvBody')}</p>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={async () => {
                            await onConfirmReservation(r.id, true);
                            setStatusMessage(t('sup.msgReserved'));
                          }}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-sky-700 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-800 whitespace-nowrap"
                        >
                          <CheckCircle2 className="h-4 w-4" />
                          {t('sup.confirmReserved')}
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await onConfirmReservation(
                              r.id,
                              false,
                              'Stock sold out at counter before reservation lock',
                            );
                            setStatusMessage(t('sup.msgDeclinedResv'));
                          }}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-red-300 bg-white px-4 py-2 text-xs font-semibold text-red-700 hover:bg-red-50 whitespace-nowrap"
                        >
                          <XCircle className="h-4 w-4" />
                          {t('sup.markUnavailable')}
                        </button>
                      </div>
                    </div>
                  ))}

                {/* Active Gate Pass for Supplier */}
                {selected.gatePasses.map((gp) => (
                  <QrCodeDisplay
                    key={gp.id}
                    gatePass={gp}
                    viewerRole="supplier"
                    onAgreeCollection={onAgreeGatePass}
                  />
                ))}

                {/* Step 1: Parchi Verification & Availability Confirmation */}
                {['searching', 'offers_received'].includes(selected.request.status) && (
                  <div className="grid gap-5 md:grid-cols-2">
                    <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
                      <h3 className="text-sm font-bold text-slate-900">
                        {t('sup.step1Title')}
                      </h3>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700">
                          {t('sup.slipCheckLabel')}
                        </label>
                        <select
                          value={parchiCheck}
                          onChange={(e) => setParchiCheck(e.target.value as any)}
                          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                        >
                          <option value="verified_match">{t('sup.slipMatch')}</option>
                          <option value="mismatch_flagged">{t('sup.slipMismatch')}</option>
                          <option value="clarification_needed">{t('sup.slipClarify')}</option>
                        </select>
                      </div>

                      {parchiCheck !== 'verified_match' && (
                        <div>
                          <label className="block text-xs font-semibold text-amber-800">
                            {t('sup.mismatchLabel')}
                          </label>
                          <textarea
                            rows={2}
                            value={mismatchNote}
                            onChange={(e) => setMismatchNote(e.target.value)}
                            className="mt-1 w-full rounded-lg border border-amber-300 bg-amber-50/40 px-3 py-2 text-xs"
                          />
                        </div>
                      )}

                      <div>
                        <label className="block text-xs font-semibold text-slate-700">
                          {t('sup.stockAvailLabel')}
                        </label>
                        <select
                          value={availabilityStatus}
                          onChange={(e) => setAvailabilityStatus(e.target.value as any)}
                          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                        >
                          <option value="confirmed_available">{t('sup.availConfirmed')}</option>
                          <option value="clarifying">{t('sup.availClarifying')}</option>
                          <option value="declined">{t('sup.availDeclined')}</option>
                        </select>
                      </div>

                      <button
                        type="button"
                        onClick={async () => {
                          setErrorMsg(null);
                          try {
                            await onRespondParchi(selected.request.id, {
                              parchiVerificationStatus: parchiCheck,
                              mismatchNote: mismatchNote.trim() || undefined,
                              availabilityStatus,
                            });
                            setStatusMessage(t('sup.msgVerificationSaved'));
                          } catch (err) {
                            setErrorMsg(err instanceof Error ? err.message : t('sup.errRespond'));
                          }
                        }}
                        className="w-full rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                      >
                        {t('sup.saveVerification')}
                      </button>
                    </div>

                    {/* Step 2: Submit Verified Offer */}
                    <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
                      <h3 className="text-sm font-bold text-slate-900">{t('sup.step2Title')}</h3>
                      {!isAvailabilityConfirmed ? (
                        <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                          <span>{t('sup.step2Blocked')}</span>
                        </div>
                      ) : (
                        <form
                          className="space-y-3"
                          onSubmit={async (e) => {
                            e.preventDefault();
                            setErrorMsg(null);
                            try {
                              await onSubmitOffer(selected.request.id, {
                                confirmedPartDetails,
                                compatibilityType,
                                availableQuantity: Number(availableQty),
                                unitPrice: Number(unitPrice),
                                pickupLocation,
                                estimatedEtaMinutes: Number(etaMinutes),
                                remarks,
                              });
                              setStatusMessage(t('sup.msgOfferSubmitted'));
                              setUnitPrice('');
                              setRemarks('');
                            } catch (err) {
                              setErrorMsg(err instanceof Error ? err.message : t('sup.errOffer'));
                            }
                          }}
                        >
                          <input
                            required
                            value={confirmedPartDetails}
                            onChange={(e) => setConfirmedPartDetails(e.target.value)}
                            placeholder={t('sup.offerPartDetailsPh')}
                            className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                          />
                          <div className="grid grid-cols-2 gap-2">
                            <select
                              value={compatibilityType}
                              onChange={(e) => setCompatibilityType(e.target.value as any)}
                              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                            >
                              <option value="exact_match">{t('sup.compatExact')}</option>
                              <option value="verified_alternative">{t('sup.compatAlt')}</option>
                              <option value="needs_verification">{t('sup.compatVerify')}</option>
                            </select>
                            <input
                              required
                              type="number"
                              min={1}
                              value={availableQty}
                              onChange={(e) => setAvailableQty(e.target.value)}
                              placeholder={t('sup.offerQtyPh')}
                              className="rounded-lg border border-slate-300 px-3 py-1.5 font-mono text-xs"
                            />
                          </div>
                          <div className="grid grid-cols-2 gap-2">
                            <input
                              required
                              type="number"
                              min={1}
                              step="any"
                              value={unitPrice}
                              onChange={(e) => setUnitPrice(e.target.value)}
                              placeholder={t('sup.offerUnitPricePh')}
                              className="rounded-lg border border-slate-300 px-3 py-1.5 font-mono text-xs"
                            />
                            <input
                              required
                              type="number"
                              min={1}
                              value={etaMinutes}
                              onChange={(e) => setEtaMinutes(e.target.value)}
                              placeholder={t('sup.offerEtaPh')}
                              className="rounded-lg border border-slate-300 px-3 py-1.5 font-mono text-xs"
                            />
                          </div>
                          <input
                            required
                            value={pickupLocation}
                            onChange={(e) => setPickupLocation(e.target.value)}
                            placeholder={t('sup.offerPickupPh')}
                            className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                          />
                          <input
                            value={remarks}
                            onChange={(e) => setRemarks(e.target.value)}
                            placeholder={t('sup.offerRemarksPh')}
                            className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                          />
                          <button
                            type="submit"
                            className="w-full rounded-lg bg-sky-700 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-800"
                          >
                            {t('sup.submitOffer')}
                          </button>
                        </form>
                      )}
                    </div>
                  </div>
                )}

                {activeConvId !== null && (
                  <ChatPanel
                    conversation={
                      selected.conversations.find((c) => c.id === activeConvId) ?? {
                        id: activeConvId,
                        requestId: selected.request.id,
                        buyerId: selected.request.buyerId,
                        supplierProfileId: supplierProfile.id,
                        status: 'open',
                        closedAt: null,
                        scheduledDeleteAt: null,
                        deletedAt: null,
                      }
                    }
                    messages={chatMessages}
                    currentRole="supplier"
                    counterpartLabel={t('sup.chatCounterpartBuyer')}
                    onSendText={async (cid, text) => {
                      await onSendChatText(cid, text);
                      setChatMessages(await onLoadChatMessages(cid));
                    }}
                    onSendVoice={async (cid, voice) => {
                      await onSendChatVoice(cid, voice);
                      setChatMessages(await onLoadChatMessages(cid));
                    }}
                    onPurgeChat={async (cid) => {
                      await onPurgeChat(cid);
                      setChatMessages(await onLoadChatMessages(cid));
                    }}
                  />
                )}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
