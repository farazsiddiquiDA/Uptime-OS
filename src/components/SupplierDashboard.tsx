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
            Targeted Requests ({requests.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('verify_qr')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              tab === 'verify_qr' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            <QrCode className="h-3.5 w-3.5" />
            Verify Gate Pass
          </button>
          <button
            type="button"
            onClick={() => setTab('trust')}
            className={`rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              tab === 'trust' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            Trust & Fulfilment ({transactions.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('profile')}
            className={`rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              tab === 'profile' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            Business Profile
          </button>
        </div>

        <div className="text-xs text-slate-600">
          {supplierProfile.businessName} ·{' '}
          <span className="font-mono font-semibold text-slate-900 tabular-nums">
            {trustScore?.score !== null && trustScore?.score !== undefined
              ? `Trust ${trustScore.score}/100`
              : 'New Supplier (No rating history yet)'}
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
          <h3 className="text-base font-bold text-slate-900">
            Verify Buyer QR Digital Gate Pass
          </h3>
          <p className="mt-1 text-xs text-slate-600">
            Paste scanned QR JSON payload or enter the pass code and token below. Verification runs strictly on the server before authorizing release.
          </p>

          <div className="mt-4 space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Paste Scanned QR Payload (JSON, optional)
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
                  Gate Pass Code *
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
                  Verification Token *
                </label>
                <input
                  value={verifyToken}
                  onChange={(e) => setVerifyToken(e.target.value)}
                  placeholder="24-char security token"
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
                  setVerifyError(err instanceof Error ? err.message : 'Verification failed');
                }
              }}
              className="inline-flex items-center gap-2 rounded-lg bg-sky-700 px-5 py-2.5 text-xs font-semibold text-white hover:bg-sky-800"
            >
              <ShieldCheck className="h-4 w-4" />
              Verify Pass & Complete Collection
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
            <h3 className="text-base font-bold text-slate-900">
              Measurable Supplier Trust Score
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              Calculated solely from delivered alerts, response times, stock accuracy, and fulfilled reservations. Undelivered alerts are never penalized.
            </p>

            <div className="mt-5 grid gap-4 sm:grid-cols-5">
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                <span className="text-xs text-slate-500">Overall Score</span>
                <p className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums">
                  {trustScore?.score !== null && trustScore?.score !== undefined
                    ? `${trustScore.score}/100`
                    : 'N/A'}
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                <span className="text-xs text-slate-500">Response Rate</span>
                <p className="mt-1 font-mono text-xl font-bold text-slate-900 tabular-nums">
                  {trustScore?.responseRatePct !== null && trustScore?.responseRatePct !== undefined
                    ? `${trustScore.responseRatePct}%`
                    : '—'}
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                <span className="text-xs text-slate-500">Avg Response</span>
                <p className="mt-1 font-mono text-xl font-bold text-slate-900 tabular-nums">
                  {trustScore?.avgResponseMinutes !== null &&
                  trustScore?.avgResponseMinutes !== undefined
                    ? `${trustScore.avgResponseMinutes}m`
                    : '—'}
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                <span className="text-xs text-slate-500">Stock Accuracy</span>
                <p className="mt-1 font-mono text-xl font-bold text-slate-900 tabular-nums">
                  {trustScore?.stockAccuracyPct !== null &&
                  trustScore?.stockAccuracyPct !== undefined
                    ? `${trustScore.stockAccuracyPct}%`
                    : '—'}
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                <span className="text-xs text-slate-500">Fulfilment Rate</span>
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
            <h3 className="text-base font-bold text-slate-900">Fulfilled Collections</h3>
            {transactions.length === 0 ? (
              <p className="mt-3 text-xs text-slate-500">No fulfilled transactions recorded yet.</p>
            ) : (
              <div className="mt-3 divide-y divide-slate-100 text-sm">
                {transactions.map((t) => (
                  <div key={t.id} className="flex items-center justify-between py-2.5">
                    <div>
                      <span className="font-mono text-xs font-semibold text-slate-800">
                        {t.transactionCode}
                      </span>
                      <p className="text-slate-700">{t.partSummary}</p>
                    </div>
                    <div className="text-right font-mono tabular-nums">
                      <p className="font-semibold text-slate-900">
                        INR {t.totalPrice.toLocaleString()}
                      </p>
                      <p className="text-xs text-slate-500">Qty {t.quantity}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : tab === 'profile' ? (
        <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-3 text-sm">
          <h3 className="text-base font-bold text-slate-900">Supplier Profile Summary</h3>
          <p className="text-xs text-slate-500">
            Privacy guarantee: UptimeOS never asks for or exposes your complete inventory counts.
          </p>
          <div className="grid gap-4 pt-2 sm:grid-cols-2">
            <div>
              <span className="text-xs text-slate-500">Business Name</span>
              <p className="font-semibold text-slate-900">{supplierProfile.businessName}</p>
            </div>
            <div>
              <span className="text-xs text-slate-500">Business Type</span>
              <p className="font-semibold text-slate-900">{supplierProfile.businessType}</p>
            </div>
            <div>
              <span className="text-xs text-slate-500">Address & City</span>
              <p className="text-slate-800">
                {supplierProfile.address}, {supplierProfile.city}
              </p>
            </div>
            <div>
              <span className="text-xs text-slate-500">Max Alert Radius</span>
              <p className="font-mono text-slate-800 tabular-nums">
                {supplierProfile.maxAlertRadiusKm} km
              </p>
            </div>
          </div>
          <div>
            <span className="text-xs text-slate-500">General Parts Handled</span>
            <p className="mt-1 text-slate-800">{supplierProfile.generalPartsText}</p>
          </div>
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Request Inbox */}
          <div className="space-y-2.5 lg:col-span-4">
            {requests.length === 0 ? (
              <div className="rounded-xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500">
                No targeted buyer requests match your categories and radius yet.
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
                        {item.myNotification?.distanceKm ?? '—'} km
                      </span>
                    </div>
                    <p className="mt-1 text-sm font-semibold text-slate-900">
                      {item.approvedSpecs?.partName}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      {item.approvedSpecs?.partNumber || 'No Part #'} · Qty{' '}
                      {item.approvedSpecs?.quantity} ·{' '}
                      <span className="capitalize">{item.request.status.replace(/_/g, ' ')}</span>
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
                Select a targeted request to inspect the original maintenance slip and submit availability.
              </div>
            ) : (
              <>
                {/* Specs + Original Parchi Side-by-Side */}
                <div className="rounded-xl border border-slate-200 bg-white p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
                    <div>
                      <p className="font-mono text-xs font-semibold text-slate-500">
                        {selected.request.requestCode} · Matched Distance:{' '}
                        {selected.myNotification?.distanceKm ?? '—'} km
                      </p>
                      <h2 className="mt-0.5 text-xl font-bold text-slate-900">
                        {selected.approvedSpecs?.partName}
                      </h2>
                    </div>
                    <button
                      type="button"
                      onClick={handleOpenChat}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <MessageSquare className="h-3.5 w-3.5" />
                      Message Buyer
                    </button>
                  </div>

                  <div className="mt-4 grid gap-5 md:grid-cols-2">
                    <div className="space-y-2 text-sm">
                      <h4 className="text-xs font-semibold text-slate-500">
                        Buyer-Approved Specifications
                      </h4>
                      <dl className="grid grid-cols-2 gap-x-3 gap-y-2 text-xs">
                        <dt className="text-slate-500">Manufacturer</dt>
                        <dd className="font-medium text-slate-900">
                          {selected.approvedSpecs?.manufacturer || '—'}
                        </dd>
                        <dt className="text-slate-500">Part Number</dt>
                        <dd className="font-mono font-semibold text-slate-900">
                          {selected.approvedSpecs?.partNumber || '—'}
                        </dd>
                        <dt className="text-slate-500">Model</dt>
                        <dd className="text-slate-800">{selected.approvedSpecs?.model || '—'}</dd>
                        <dt className="text-slate-500">Required Qty</dt>
                        <dd className="font-mono font-semibold text-slate-900 tabular-nums">
                          {selected.approvedSpecs?.quantity}
                        </dd>
                        <dt className="text-slate-500">Dimensions</dt>
                        <dd className="text-slate-800">
                          {selected.approvedSpecs?.dimensions || '—'}
                        </dd>
                        <dt className="text-slate-500">Voltage / Power</dt>
                        <dd className="text-slate-800">
                          {selected.approvedSpecs?.voltagePower || '—'}
                        </dd>
                      </dl>
                    </div>

                    <div>
                      <h4 className="text-xs font-semibold text-slate-500">
                        Original Parchi Image (Authorized View)
                      </h4>
                      {parchiUrl ? (
                        <img
                          src={parchiUrl}
                          alt="Buyer maintenance slip"
                          referrerPolicy="no-referrer"
                          className="mt-2 max-h-56 w-full rounded-lg border border-slate-200 bg-slate-950 object-contain"
                        />
                      ) : (
                        <div className="mt-2 flex h-40 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-xs text-slate-500">
                          Manual entry request (no slip image attached)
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
                        Buyer Selected Your Offer — Confirm Stock Reservation
                      </h4>
                      <p className="text-xs text-sky-900">
                        Physically set aside the requested parts before confirming. Confirming locks this request and issues a Digital Gate Pass.
                      </p>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={async () => {
                            await onConfirmReservation(r.id, true);
                            setStatusMessage('Reservation confirmed and Digital Gate Pass generated.');
                          }}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-sky-700 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-800"
                        >
                          <CheckCircle2 className="h-4 w-4" />
                          Confirm Stock Reserved
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await onConfirmReservation(
                              r.id,
                              false,
                              'Stock sold out at counter before reservation lock',
                            );
                            setStatusMessage('Reservation declined — buyer returned to remaining offers.');
                          }}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-red-300 bg-white px-4 py-2 text-xs font-semibold text-red-700 hover:bg-red-50"
                        >
                          <XCircle className="h-4 w-4" />
                          Mark Stock Unavailable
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
                        1. Verify Parchi & Stock Availability
                      </h3>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700">
                          Original Slip Check
                        </label>
                        <select
                          value={parchiCheck}
                          onChange={(e) => setParchiCheck(e.target.value as any)}
                          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                        >
                          <option value="verified_match">Specs Match Original Parchi</option>
                          <option value="mismatch_flagged">Flag Mismatch on Slip</option>
                          <option value="clarification_needed">Request Buyer Clarification</option>
                        </select>
                      </div>

                      {parchiCheck !== 'verified_match' && (
                        <div>
                          <label className="block text-xs font-semibold text-amber-800">
                            Describe Discrepancy (e.g. Slip reads 6205, extracted 6206)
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
                          Stock Availability
                        </label>
                        <select
                          value={availabilityStatus}
                          onChange={(e) => setAvailabilityStatus(e.target.value as any)}
                          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                        >
                          <option value="confirmed_available">Confirmed In Stock</option>
                          <option value="clarifying">Need Clarification First</option>
                          <option value="declined">Not Available / Decline</option>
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
                            setStatusMessage('Verification and availability status saved.');
                          } catch (err) {
                            setErrorMsg(err instanceof Error ? err.message : 'Failed to respond');
                          }
                        }}
                        className="w-full rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                      >
                        Save Verification & Availability
                      </button>
                    </div>

                    {/* Step 2: Submit Verified Offer */}
                    <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
                      <h3 className="text-sm font-bold text-slate-900">
                        2. Submit Offer
                      </h3>
                      {!isAvailabilityConfirmed ? (
                        <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                          <span>
                            Confirm physical stock availability in Step 1 before submitting an offer. Declined or unverified suppliers cannot quote.
                          </span>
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
                              setStatusMessage('Offer submitted to buyer.');
                              setUnitPrice('');
                              setRemarks('');
                            } catch (err) {
                              setErrorMsg(err instanceof Error ? err.message : 'Offer error');
                            }
                          }}
                        >
                          <input
                            required
                            value={confirmedPartDetails}
                            onChange={(e) => setConfirmedPartDetails(e.target.value)}
                            placeholder="Confirmed Part & Brand Details"
                            className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                          />
                          <div className="grid grid-cols-2 gap-2">
                            <select
                              value={compatibilityType}
                              onChange={(e) => setCompatibilityType(e.target.value as any)}
                              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                            >
                              <option value="exact_match">Exact Part Match</option>
                              <option value="verified_alternative">Verified Alternative</option>
                              <option value="needs_verification">Needs Buyer Verification</option>
                            </select>
                            <input
                              required
                              type="number"
                              min={1}
                              value={availableQty}
                              onChange={(e) => setAvailableQty(e.target.value)}
                              placeholder="Qty"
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
                              placeholder="Unit Price (INR)"
                              className="rounded-lg border border-slate-300 px-3 py-1.5 font-mono text-xs"
                            />
                            <input
                              required
                              type="number"
                              min={1}
                              value={etaMinutes}
                              onChange={(e) => setEtaMinutes(e.target.value)}
                              placeholder="Ready / ETA (min)"
                              className="rounded-lg border border-slate-300 px-3 py-1.5 font-mono text-xs"
                            />
                          </div>
                          <input
                            required
                            value={pickupLocation}
                            onChange={(e) => setPickupLocation(e.target.value)}
                            placeholder="Pickup Counter / Location"
                            className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                          />
                          <input
                            value={remarks}
                            onChange={(e) => setRemarks(e.target.value)}
                            placeholder="Remarks (seals, packaging, counter hours)"
                            className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                          />
                          <button
                            type="submit"
                            className="w-full rounded-lg bg-sky-700 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-800"
                          >
                            Submit Verified Offer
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
                    counterpartLabel="Factory Buyer"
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
