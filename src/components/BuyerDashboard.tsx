import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  ExternalLink,
  MessageSquare,
  Plus,
  RefreshCw,
  ShieldAlert,
} from 'lucide-react';
import type {
  ApprovedSpecs,
  Category,
  ChatMessageItem,
  RequestBundle,
  TechnicianRequestItem,
  TransactionItem,
} from '../types/uptime';
import {
  buildIndiaMartFallbackUrl,
  computeDowntimeCostEstimate,
  isRequestEligibleForTechnician,
  type StructuredSpecs,
} from '../lib/uptimeLogic';
import { ParchiScanner } from './ParchiScanner';
import { ChatPanel } from './ChatPanel';
import { QrCodeDisplay } from './QrCodeDisplay';
import { EmergencyTechnicianSection } from './EmergencyTechnicianSection';
import { useLanguage } from '../lib/i18nContext';

interface BuyerDashboardProps {
  requests: RequestBundle[];
  transactions: TransactionItem[];
  categories: Category[];
  buyerLocationLabel: string;
  buyerLat: number;
  buyerLng: number;
  defaultHourlyDowntimeCost: number;
  isDemoMode: boolean;
  onExtractImage: (imageBase64: string, mimeType: string) => Promise<{ extracted: any; model: string }>;
  onCreateRequest: (payload: any) => Promise<void>;
  onExpandWave2: (requestId: number) => Promise<void>;
  onCancelRequest: (requestId: number) => Promise<void>;
  onResolveMismatchSpecs: (requestId: number, specs: StructuredSpecs) => Promise<void>;
  onSelectOffer: (requestId: number, offerId: number) => Promise<void>;
  onAgreeGatePass: (gatePassId: number) => Promise<void>;
  onOpenChat: (requestId: number, supplierProfileId: number) => Promise<number>;
  onLoadChatMessages: (conversationId: number) => Promise<ChatMessageItem[]>;
  onSendChatText: (conversationId: number, text: string) => Promise<void>;
  onSendChatVoice: (
    conversationId: number,
    voice: { mimeType: string; audioDataBase64: string; durationSeconds: number },
  ) => Promise<void>;
  onPurgeChat: (conversationId: number) => Promise<void>;
  onFetchRequestImage: (requestId: number) => Promise<string | null>;
  technicianRequests: TechnicianRequestItem[];
  onCreateTechRequest: (payload: {
    linkedRequestId: number;
    problemDescription: string;
    factoryLocation: string;
    imageMimeType: string | null;
    imageDataBase64: string | null;
  }) => Promise<void>;
  onFetchTechImage: (techRequestId: number) => Promise<string | null>;
}

export function BuyerDashboard({
  requests,
  transactions,
  categories,
  buyerLocationLabel,
  buyerLat,
  buyerLng,
  defaultHourlyDowntimeCost,
  isDemoMode,
  onExtractImage,
  onCreateRequest,
  onExpandWave2,
  onCancelRequest,
  onResolveMismatchSpecs,
  onSelectOffer,
  onAgreeGatePass,
  onOpenChat,
  onLoadChatMessages,
  onSendChatText,
  onSendChatVoice,
  onPurgeChat,
  onFetchRequestImage,
  technicianRequests,
  onCreateTechRequest,
  onFetchTechImage,
}: BuyerDashboardProps) {
  const { t, tStatus } = useLanguage();
  const [tab, setTab] = useState<'requests' | 'new' | 'history'>('requests');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'reserved' | 'closed'>('all');
  const [selectedReqId, setSelectedReqId] = useState<number | null>(requests[0]?.request.id ?? null);
  const [activeConvId, setActiveConvId] = useState<number | null>(null);
  const [activeConvSupplierName, setActiveConvSupplierName] = useState<string>('');
  const [chatMessages, setChatMessages] = useState<ChatMessageItem[]>([]);
  const [parchiPreviewUrl, setParchiPreviewUrl] = useState<string | null>(null);
  const [editingSpecs, setEditingSpecs] = useState<ApprovedSpecs | null>(null);
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const filteredRequests = requests.filter((bundle) => {
    const st = bundle.request.status;
    if (statusFilter === 'active') return ['searching', 'offers_received', 'reservation_pending'].includes(st);
    if (statusFilter === 'reserved') return st === 'reserved';
    if (statusFilter === 'closed') return ['fulfilled', 'expired', 'cancelled'].includes(st);
    return true;
  });

  const selected =
    filteredRequests.find((r) => r.request.id === selectedReqId) ??
    filteredRequests[0] ??
    null;

  useEffect(() => {
    let active = true;
    setActiveConvId(null);
    setChatMessages([]);
    setEditingSpecs(null);
    if (!selected) {
      setParchiPreviewUrl(null);
      return;
    }
    if (selected.demoImageDataUrl) {
      setParchiPreviewUrl(selected.demoImageDataUrl);
    } else if (selected.hasImage) {
      onFetchRequestImage(selected.request.id)
        .then((url) => {
          if (active) setParchiPreviewUrl(url);
        })
        .catch(() => {
          if (active) setParchiPreviewUrl(null);
        });
    } else {
      setParchiPreviewUrl(null);
    }
    return () => {
      active = false;
    };
  }, [selected?.request.id]);

  const openChatWithSupplier = async (requestId: number, supplierProfileId: number, supplierName: string) => {
    setActionError(null);
    try {
      const convId = await onOpenChat(requestId, supplierProfileId);
      setActiveConvId(convId);
      setActiveConvSupplierName(supplierName);
      const msgs = await onLoadChatMessages(convId);
      setChatMessages(msgs);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : t('buyer.errOpenChat'));
    }
  };

  const handleSendText = async (conversationId: number, text: string) => {
    await onSendChatText(conversationId, text);
    const msgs = await onLoadChatMessages(conversationId);
    setChatMessages(msgs);
  };

  const handleSendVoice = async (
    conversationId: number,
    voice: { mimeType: string; audioDataBase64: string; durationSeconds: number },
  ) => {
    await onSendChatVoice(conversationId, voice);
    const msgs = await onLoadChatMessages(conversationId);
    setChatMessages(msgs);
  };

  const handlePurge = async (conversationId: number) => {
    await onPurgeChat(conversationId);
    const msgs = await onLoadChatMessages(conversationId);
    setChatMessages(msgs);
  };

  const filterLabel = (f: 'all' | 'active' | 'reserved' | 'closed') => {
    if (f === 'all') return t('buyer.filterAll');
    if (f === 'active') return t('buyer.filterActive');
    if (f === 'reserved') return t('buyer.filterReserved');
    return t('buyer.filterClosed');
  };

  return (
    <div className="space-y-6">
      {/* Workspace Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-200/70 p-1">
          <button
            type="button"
            onClick={() => setTab('requests')}
            className={`rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              tab === 'requests' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {t('buyer.tabActive', { count: requests.length })}
          </button>
          <button
            type="button"
            onClick={() => setTab('new')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              tab === 'new' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Plus className="h-3.5 w-3.5" />
            {t('buyer.tabNew')}
          </button>
          <button
            type="button"
            onClick={() => setTab('history')}
            className={`rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              tab === 'history' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {t('buyer.tabHistory', { count: transactions.length })}
          </button>
        </div>

        {tab !== 'new' && (
          <button
            type="button"
            onClick={() => setTab('new')}
            className="inline-flex items-center gap-1.5 rounded-lg bg-sky-700 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-800 whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4" />
            {t('buyer.ctaEmergency')}
          </button>
        )}
      </div>

      {actionMsg && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-900">
          {actionMsg}
        </div>
      )}
      {actionError && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium text-red-800">
          {actionError}
        </div>
      )}

      {tab === 'new' ? (
        <ParchiScanner
          categories={categories}
          defaultHourlyDowntimeCost={defaultHourlyDowntimeCost}
          defaultLocationLabel={buyerLocationLabel}
          defaultLat={buyerLat}
          defaultLng={buyerLng}
          isDemoMode={isDemoMode}
          onExtractImage={onExtractImage}
          onSubmitRequest={async (payload) => {
            await onCreateRequest(payload);
            setTab('requests');
            setActionMsg(t('buyer.msgRequestCreated'));
          }}
          onCancel={() => setTab('requests')}
        />
      ) : tab === 'history' ? (
        <div className="rounded-xl border border-slate-200 bg-white">
          <div className="border-b border-slate-200 px-5 py-4">
            <h3 className="text-base font-bold text-slate-900">{t('buyer.historyTitle')}</h3>
            <p className="text-xs text-slate-500">{t('buyer.historySubtitle')}</p>
          </div>
          {transactions.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">
              {t('buyer.historyEmpty')}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <tr>
                    <th className="px-4 py-3">{t('buyer.colTxnId')}</th>
                    <th className="px-4 py-3">{t('buyer.colPartSummary')}</th>
                    <th className="px-4 py-3 text-right">{t('buyer.colQty')}</th>
                    <th className="px-4 py-3 text-right">{t('buyer.colTotal')}</th>
                    <th className="px-4 py-3">{t('buyer.colStatus')}</th>
                    <th className="px-4 py-3">{t('buyer.colCompleted')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {transactions.map((txn) => (
                    <tr key={txn.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-900">
                        {txn.transactionCode}
                      </td>
                      <td className="px-4 py-3 text-slate-800">{txn.partSummary}</td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">{txn.quantity}</td>
                      <td className="px-4 py-3 text-right font-mono font-medium tabular-nums">
                        {txn.totalPrice.toLocaleString()}
                      </td>
                      <td className="px-4 py-3 text-xs font-medium text-emerald-700">
                        {tStatus(txn.status)}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-500 tabular-nums">
                        {new Date(txn.completedAt).toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Request List Sidebar */}
          <div className="space-y-3 lg:col-span-4">
            <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
              {(['all', 'active', 'reserved', 'closed'] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setStatusFilter(f)}
                  className={`flex-1 rounded-md px-2 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    statusFilter === f ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                  }`}
                >
                  {filterLabel(f)}
                </button>
              ))}
            </div>

            {filteredRequests.length === 0 ? (
              <div className="rounded-xl border border-slate-200 bg-white p-6 text-center">
                <p className="text-sm font-medium text-slate-700">{t('buyer.emptyListTitle')}</p>
                <p className="mt-1 text-xs text-slate-500">{t('buyer.emptyListBody')}</p>
                <button
                  type="button"
                  onClick={() => setTab('new')}
                  className="mt-4 rounded-lg bg-sky-700 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-800"
                >
                  {t('buyer.emptyListCta')}
                </button>
              </div>
            ) : (
              <div className="space-y-2.5">
                {filteredRequests.map((item) => {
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
                      <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                        <span className="font-mono font-semibold text-slate-800">
                          {item.request.requestCode}
                        </span>
                        <span className="font-medium text-slate-700">
                          {tStatus(item.request.status)}
                        </span>
                      </div>
                      <p className="mt-1.5 text-sm font-semibold text-slate-900">
                        {item.approvedSpecs?.partName}
                      </p>
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500 tabular-nums">
                        <span>{item.approvedSpecs?.partNumber || t('common.noPartNo')}</span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {t('common.qty')} {item.approvedSpecs?.quantity}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {item.offers.length === 1
                            ? t('buyer.offersCountOne')
                            : t('buyer.offersCount', { count: item.offers.length })}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Selected Request Detail Workspace */}
          <div className="space-y-5 lg:col-span-8">
            {!selected ? (
              <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
                {t('buyer.selectPrompt')}
              </div>
            ) : (
              <>
                {/* Request Header Card */}
                <div className="rounded-xl border border-slate-200 bg-white p-5">
                  <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
                    <div>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                        <span className="font-mono font-semibold text-slate-800">
                          {selected.request.requestCode}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{selected.category?.name ?? t('buyer.generalCategory')}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-medium text-sky-700">
                          {tStatus(selected.request.status)}
                        </span>
                      </div>
                      <h2 className="mt-1 text-xl font-bold text-slate-900">
                        {selected.approvedSpecs?.partName}
                      </h2>
                      <p className="mt-0.5 text-sm text-slate-600">
                        {[
                          selected.approvedSpecs?.manufacturer,
                          selected.approvedSpecs?.partNumber,
                          selected.approvedSpecs?.dimensions,
                          selected.approvedSpecs?.voltagePower,
                        ]
                          .filter(Boolean)
                          .join(' · ')}{' '}
                        · {t('common.qty')}{' '}
                        <span className="font-mono tabular-nums">
                          {selected.approvedSpecs?.quantity}
                        </span>
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {['searching', 'offers_received'].includes(selected.request.status) && (
                        <>
                          {selected.request.waveNumber < 2 && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={async () => {
                                setBusy(true);
                                try {
                                  await onExpandWave2(selected.request.id);
                                  setActionMsg(t('buyer.msgExpandedWave2'));
                                } finally {
                                  setBusy(false);
                                }
                              }}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                            >
                              <RefreshCw className="h-3.5 w-3.5" />
                              {t('buyer.expandWave2')}
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={busy}
                            onClick={async () => {
                              setBusy(true);
                              try {
                                await onCancelRequest(selected.request.id);
                                setActionMsg(t('buyer.msgCancelled'));
                              } finally {
                                setBusy(false);
                              }
                            }}
                            className="rounded-lg border border-red-200 bg-white px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50 whitespace-nowrap"
                          >
                            {t('buyer.cancelRequest')}
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  {/* Key Metrics Row */}
                  <div className="mt-4 grid gap-4 sm:grid-cols-4 text-xs">
                    <div>
                      <span className="text-slate-500">{t('buyer.metricRadius')}</span>
                      <p className="mt-0.5 font-mono text-sm font-semibold text-slate-900 tabular-nums">
                        {selected.request.searchRadiusKm} {t('common.km')}
                      </p>
                    </div>
                    <div>
                      <span className="text-slate-500">{t('buyer.metricWindow')}</span>
                      <p className="mt-0.5 font-mono text-sm font-semibold text-slate-900 tabular-nums">
                        {Math.max(
                          0,
                          Math.round(
                            (new Date(selected.request.expiresAt).getTime() - Date.now()) / 60000,
                          ),
                        )}{' '}
                        {t('common.minLeft')}
                      </p>
                    </div>
                    <div>
                      <span className="text-slate-500">{t('buyer.metricWave')}</span>
                      <p className="mt-0.5 font-mono text-sm font-semibold text-slate-900 tabular-nums">
                        {t('buyer.metricWaveVal', {
                          wave: selected.request.waveNumber,
                          count: selected.notifications.length,
                        })}
                      </p>
                    </div>
                    <div>
                      <span className="text-slate-500">{t('buyer.metricDowntime')}</span>
                      <p className="mt-0.5 font-mono text-sm font-semibold text-amber-800 tabular-nums">
                        {selected.request.hourlyDowntimeCost && selected.request.estimatedDowntimeHours
                          ? `INR ${computeDowntimeCostEstimate(
                              selected.request.hourlyDowntimeCost,
                              selected.request.estimatedDowntimeHours,
                            ).estimatedCost.toLocaleString()} (${t('common.est')})`
                          : t('common.notEntered')}
                      </p>
                    </div>
                  </div>

                  {/* Progressive Supplier Notification Statuses */}
                  {selected.notifications.length > 0 && (
                    <div className="mt-4 border-t border-slate-100 pt-3">
                      <p className="text-xs font-semibold text-slate-700">
                        {t('buyer.dispatchStatusTitle')}
                      </p>
                      <div className="mt-2 divide-y divide-slate-100 text-xs">
                        {selected.notifications.map((n) => (
                          <div
                            key={n.id}
                            className="flex flex-wrap items-center justify-between gap-2 py-1.5"
                          >
                            <span className="font-medium text-slate-800">
                              {n.supplierName}{' '}
                              <span className="text-slate-500 font-normal">
                                · {n.distanceKm} {t('common.km')} · {t('common.wave')} {n.waveNumber}
                              </span>
                            </span>
                            <span className="font-mono text-slate-600">{tStatus(n.status)}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {/* Supplier Mismatch Alert & Resolution */}
                {selected.responses
                  .filter((r) => r.parchiVerificationStatus !== 'verified_match' && !r.mismatchResolvedByBuyer)
                  .map((mismatch) => (
                    <div
                      key={mismatch.id}
                      className="rounded-xl border border-amber-300 bg-amber-50 p-5"
                    >
                      <div className="flex items-start gap-2.5">
                        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
                        <div className="flex-1">
                          <h4 className="text-sm font-bold text-amber-950">
                            {t('buyer.mismatchTitle')}
                          </h4>
                          <p className="mt-1 text-xs text-amber-900">
                            {mismatch.mismatchNote || t('buyer.mismatchDefault')}
                          </p>
                          <button
                            type="button"
                            onClick={() =>
                              setEditingSpecs(
                                selected.approvedSpecs ? { ...selected.approvedSpecs } : null,
                              )
                            }
                            className="mt-3 rounded-lg bg-amber-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-amber-800"
                          >
                            {t('buyer.mismatchBtn')}
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}

                {/* Inline Spec Resolution Editor + Side-by-side Parchi Image */}
                {(editingSpecs || parchiPreviewUrl) && (
                  <div className="grid gap-5 rounded-xl border border-slate-200 bg-white p-5 md:grid-cols-2">
                    {parchiPreviewUrl && (
                      <div>
                        <p className="text-xs font-semibold text-slate-700">
                          {t('buyer.originalSlipLabel')}
                        </p>
                        <img
                          src={parchiPreviewUrl}
                          alt={t('buyer.originalSlipAlt')}
                          referrerPolicy="no-referrer"
                          className="mt-2 max-h-64 w-full rounded-lg border border-slate-200 bg-slate-950 object-contain"
                        />
                      </div>
                    )}
                    {editingSpecs && (
                      <div className="space-y-3">
                        <p className="text-xs font-semibold text-slate-900">
                          {t('buyer.resolveTitle')}
                        </p>
                        <input
                          value={editingSpecs.partNumber}
                          onChange={(e) =>
                            setEditingSpecs({ ...editingSpecs, partNumber: e.target.value })
                          }
                          placeholder={t('buyer.resolvePartNoPlaceholder')}
                          className="w-full rounded-lg border border-slate-300 px-3 py-1.5 font-mono text-sm"
                        />
                        <input
                          value={editingSpecs.partName}
                          onChange={(e) =>
                            setEditingSpecs({ ...editingSpecs, partName: e.target.value })
                          }
                          placeholder={t('buyer.resolvePartNamePlaceholder')}
                          className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                        />
                        <input
                          type="number"
                          min={1}
                          value={editingSpecs.quantity}
                          onChange={(e) =>
                            setEditingSpecs({
                              ...editingSpecs,
                              quantity: Math.max(1, Number(e.target.value) || 1),
                            })
                          }
                          className="w-full rounded-lg border border-slate-300 px-3 py-1.5 font-mono text-sm"
                        />
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={async () => {
                              await onResolveMismatchSpecs(selected.request.id, editingSpecs);
                              setEditingSpecs(null);
                              setActionMsg(t('buyer.msgSpecsResolved'));
                            }}
                            className="rounded-lg bg-sky-700 px-4 py-1.5 text-xs font-semibold text-white hover:bg-sky-800"
                          >
                            {t('buyer.saveApprovedSpecs')}
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingSpecs(null)}
                            className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700"
                          >
                            {t('common.cancel')}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Failed Reservation Recovery Notice */}
                {selected.reservations.some((r) => r.status === 'failed') &&
                  selected.request.status !== 'reserved' &&
                  selected.request.status !== 'fulfilled' && (
                    <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-xs text-red-900">
                      <p className="font-semibold">
                        {t('buyer.failedResvTitle', {
                          reason: selected.reservations.find((r) => r.status === 'failed')?.failureReason ?? '',
                        })}
                      </p>
                      <p className="mt-1">{t('buyer.failedResvBody')}</p>
                    </div>
                  )}

                {/* Pending / Confirmed Reservations & Gate Passes */}
                {selected.reservations
                  .filter((r) => r.status === 'pending_supplier_confirm')
                  .map((r) => (
                    <div
                      key={r.id}
                      className="flex items-center gap-3 rounded-xl border border-sky-200 bg-sky-50 p-4 text-xs text-sky-950"
                    >
                      <Clock className="h-5 w-5 shrink-0 text-sky-700" />
                      <span>{t('buyer.pendingResvNotice')}</span>
                    </div>
                  ))}

                {selected.gatePasses.map((gp) => (
                  <QrCodeDisplay
                    key={gp.id}
                    gatePass={gp}
                    viewerRole="buyer"
                    onAgreeCollection={onAgreeGatePass}
                  />
                ))}

                {/* Emergency Technician Fallback (only when expired w/ no offers or tech request exists) */}
                {(() => {
                  const linkedTechReqs = technicianRequests.filter(
                    (tr) => tr.linkedRequestId === selected.request.id,
                  );
                  const latestTechReq = linkedTechReqs[0] ?? null;
                  const eligibility = isRequestEligibleForTechnician({
                    requestStatus: selected.request.status,
                    expiresAtIso: selected.request.expiresAt,
                    offers: selected.offers,
                    existingTechRequests: linkedTechReqs,
                  });
                  return (
                    <EmergencyTechnicianSection
                      linkedRequestId={selected.request.id}
                      linkedRequestCode={selected.request.requestCode}
                      defaultFactoryLocation={
                        selected.request.buyerLocationLabel || buyerLocationLabel
                      }
                      defaultDescriptionHint={
                        selected.approvedSpecs
                          ? `${selected.approvedSpecs.partName}${
                              selected.approvedSpecs.partNumber
                                ? ` (${selected.approvedSpecs.partNumber})`
                                : ''
                            } — ${selected.approvedSpecs.otherSpecs || ''}`.trim()
                          : ''
                      }
                      isEligible={eligibility.eligible}
                      latestTechRequest={latestTechReq}
                      onSubmitTechRequest={onCreateTechRequest}
                      onFetchTechImage={onFetchTechImage}
                    />
                  );
                })()}

                {/* Offers Comparison */}
                <div className="rounded-xl border border-slate-200 bg-white">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-4">
                    <div>
                      <h3 className="text-base font-bold text-slate-900">
                        {t('buyer.offersTitle', { count: selected.offers.length })}
                      </h3>
                      <p className="text-xs text-slate-500">{t('buyer.offersSubtitle')}</p>
                    </div>
                  </div>

                  {selected.offers.length === 0 ? (
                    <div className="p-6 space-y-4">
                      <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm text-slate-700">
                        <p className="font-semibold text-slate-900">{t('buyer.noOffersTitle')}</p>
                        <p className="mt-1 text-xs text-slate-600">{t('buyer.noOffersBody')}</p>
                      </div>

                      <div className="rounded-lg border border-slate-200 bg-white p-4">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div>
                            <p className="text-xs font-semibold text-slate-900">
                              {t('buyer.indiamartTitle')}
                            </p>
                            <p className="mt-0.5 text-xs text-slate-500">
                              {t('buyer.indiamartBody')}
                            </p>
                          </div>
                          <a
                            href={buildIndiaMartFallbackUrl(selected.approvedSpecs ?? {})}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 whitespace-nowrap shrink-0"
                          >
                            {t('buyer.indiamartCta')}
                            <ExternalLink className="h-3.5 w-3.5" />
                          </a>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-200">
                      {selected.offers.map((offer) => (
                        <div key={offer.id} className="p-5">
                          <div className="flex flex-wrap items-start justify-between gap-4">
                            <div>
                              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                                <span className="font-semibold text-slate-900 text-sm">
                                  {offer.supplierName}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span>{offer.supplierBusinessType}</span>
                                {offer.distanceKm !== null && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span className="font-mono tabular-nums">
                                      {offer.distanceKm} {t('common.km')}
                                    </span>
                                  </>
                                )}
                                <span aria-hidden="true">·</span>
                                <span>
                                  {offer.trustScore?.score !== null && offer.trustScore?.score !== undefined
                                    ? t('buyer.trustScore', { score: offer.trustScore.score })
                                    : t('buyer.noRatingHistory')}
                                </span>
                              </div>
                              <p className="mt-1.5 text-sm font-medium text-slate-800">
                                {offer.confirmedPartDetails}
                              </p>
                              <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-600">
                                <span className="font-medium text-sky-700">
                                  {tStatus(offer.compatibilityType)}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span>
                                  {t('buyer.pickupPrefix')} {offer.pickupLocation}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span className="font-mono tabular-nums">
                                  {t('buyer.etaValue', { min: offer.estimatedEtaMinutes })}
                                </span>
                              </div>
                              {offer.remarks && (
                                <p className="mt-1.5 text-xs text-slate-500">
                                  {t('buyer.notePrefix')} {offer.remarks}
                                </p>
                              )}
                            </div>

                            <div className="text-left md:text-right shrink-0">
                              <p className="font-mono text-lg font-bold text-slate-900 tabular-nums">
                                INR {offer.totalPrice.toLocaleString()}
                              </p>
                              <p className="text-xs text-slate-500 font-mono tabular-nums">
                                {offer.availableQuantity} {t('common.pcs')} × INR{' '}
                                {offer.unitPrice.toLocaleString()}
                              </p>

                              <div className="mt-3 flex flex-wrap justify-start md:justify-end gap-2">
                                <button
                                  type="button"
                                  onClick={() =>
                                    openChatWithSupplier(
                                      selected.request.id,
                                      offer.supplierProfileId,
                                      offer.supplierName,
                                    )
                                  }
                                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                                >
                                  <MessageSquare className="h-3.5 w-3.5" />
                                  {t('common.chat')}
                                </button>

                                {offer.status === 'active' &&
                                  ['searching', 'offers_received'].includes(selected.request.status) && (
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={async () => {
                                        setBusy(true);
                                        setActionError(null);
                                        try {
                                          await onSelectOffer(selected.request.id, offer.id);
                                          setActionMsg(
                                            t('buyer.msgOfferSelected', {
                                              supplier: offer.supplierName,
                                            }),
                                          );
                                        } catch (err) {
                                          setActionError(
                                            err instanceof Error
                                              ? err.message
                                              : t('buyer.errSelectOffer'),
                                          );
                                        } finally {
                                          setBusy(false);
                                        }
                                      }}
                                      className="inline-flex items-center gap-1.5 rounded-lg bg-sky-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-sky-800 disabled:opacity-50 whitespace-nowrap"
                                    >
                                      <CheckCircle2 className="h-3.5 w-3.5" />
                                      {t('buyer.selectOffer')}
                                    </button>
                                  )}

                                {offer.status !== 'active' && (
                                  <span className="inline-flex items-center gap-1 px-2 py-1 text-xs font-semibold text-slate-700">
                                    <ShieldAlert className="h-3.5 w-3.5 text-slate-500" />
                                    {tStatus(offer.status)}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Private Request-Specific Chat Panel */}
                {activeConvId !== null && (
                  <ChatPanel
                    conversation={
                      selected.conversations.find((c) => c.id === activeConvId) ?? {
                        id: activeConvId,
                        requestId: selected.request.id,
                        buyerId: selected.request.buyerId,
                        supplierProfileId: 0,
                        status: 'open',
                        closedAt: null,
                        scheduledDeleteAt: null,
                        deletedAt: null,
                      }
                    }
                    messages={chatMessages}
                    currentRole="buyer"
                    counterpartLabel={activeConvSupplierName}
                    onSendText={handleSendText}
                    onSendVoice={handleSendVoice}
                    onPurgeChat={handlePurge}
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
