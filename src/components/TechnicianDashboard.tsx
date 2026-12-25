import { useState } from 'react';
import { AlertTriangle, CheckCircle2, Clock, Image as ImageIcon, MapPin, Phone, ShieldCheck, XCircle } from 'lucide-react';
import type { TechnicianProfile, TechnicianRequestItem } from '../types/uptime';
import { validateTechnicianAcceptInput } from '../lib/uptimeLogic';
import { useLanguage } from '../lib/i18nContext';

interface TechnicianDashboardProps {
  profile: TechnicianProfile;
  openRequests: TechnicianRequestItem[];
  acceptedRequests: TechnicianRequestItem[];
  rejectedRequests: TechnicianRequestItem[];
  isDemoMode: boolean;
  onAcceptRequest: (
    techRequestId: number,
    payload: { etaMinutes: number; phone: string | null; note: string | null },
  ) => Promise<void>;
  onRejectRequest: (techRequestId: number) => Promise<void>;
  onFetchTechImage: (techRequestId: number) => Promise<string | null>;
}

export function TechnicianDashboard({
  profile,
  openRequests,
  acceptedRequests,
  rejectedRequests,
  isDemoMode,
  onAcceptRequest,
  onRejectRequest,
  onFetchTechImage,
}: TechnicianDashboardProps) {
  const { t, tStatus } = useLanguage();
  const [tab, setTab] = useState<'open' | 'accepted' | 'rejected'>('open');
  const [acceptingId, setAcceptingId] = useState<number | null>(null);
  const [etaInput, setEtaInput] = useState('45');
  const [phoneInput, setPhoneInput] = useState(profile.phone ?? '');
  const [noteInput, setNoteInput] = useState('');
  const [submittingId, setSubmittingId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [photoUrls, setPhotoUrls] = useState<Record<number, string>>({});
  const [photoLoadingId, setPhotoLoadingId] = useState<number | null>(null);
  const [openPhotoIds, setOpenPhotoIds] = useState<Record<number, boolean>>({});

  const togglePhoto = async (item: TechnicianRequestItem) => {
    const isOpen = Boolean(openPhotoIds[item.id]);
    if (isOpen) {
      setOpenPhotoIds((prev) => ({ ...prev, [item.id]: false }));
      return;
    }
    setOpenPhotoIds((prev) => ({ ...prev, [item.id]: true }));
    if (item.demoImageDataUrl || photoUrls[item.id] || !item.hasImage) return;
    setPhotoLoadingId(item.id);
    try {
      const url = await onFetchTechImage(item.id);
      if (url) setPhotoUrls((prev) => ({ ...prev, [item.id]: url }));
    } finally {
      setPhotoLoadingId(null);
    }
  };

  const openAcceptForm = (item: TechnicianRequestItem) => {
    setError(null);
    setNotice(null);
    setAcceptingId(item.id);
    setEtaInput('45');
    setPhoneInput(profile.phone ?? '');
    setNoteInput('');
  };

  const handleConfirmAccept = async (techRequestId: number) => {
    setError(null);
    setNotice(null);
    const check = validateTechnicianAcceptInput({
      etaMinutes: etaInput,
      phone: phoneInput,
      note: noteInput,
    });
    if (!check.ok) {
      setError(check.error);
      return;
    }
    setSubmittingId(techRequestId);
    try {
      await onAcceptRequest(techRequestId, {
        etaMinutes: check.etaMinutes,
        phone: check.phone,
        note: check.note,
      });
      setAcceptingId(null);
      setNotice(t('tech.msgAccepted'));
      setTab('accepted');
    } catch (err) {
      setError(err instanceof Error ? err.message : t('tech.errEtaInvalid'));
    } finally {
      setSubmittingId(null);
    }
  };

  const handleReject = async (techRequestId: number) => {
    setError(null);
    setNotice(null);
    setSubmittingId(techRequestId);
    try {
      await onRejectRequest(techRequestId);
      setAcceptingId((prev) => (prev === techRequestId ? null : prev));
      setNotice(t('tech.msgRejected'));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to reject request');
    } finally {
      setSubmittingId(null);
    }
  };

  const activeList =
    tab === 'open' ? openRequests : tab === 'accepted' ? acceptedRequests : rejectedRequests;

  return (
    <div className="space-y-5">
      {/* Technician Identity & Verification Notice */}
      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-lg font-bold tracking-tight text-slate-900">{profile.fullName}</h1>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span>{profile.specialty}</span>
              <span aria-hidden="true">·</span>
              <span>{profile.city}</span>
              {profile.phone && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">{profile.phone}</span>
                </>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5 text-xs font-semibold">
            {profile.isVerified ? (
              <span className="inline-flex items-center gap-1.5 text-emerald-700 whitespace-nowrap shrink-0">
                <ShieldCheck className="h-4 w-4" />
                {t('tech.verifiedLabel')}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-amber-800 whitespace-nowrap shrink-0">
                <AlertTriangle className="h-4 w-4" />
                {t('tech.unverifiedLabel')}
              </span>
            )}
          </div>
        </div>

        {!profile.isVerified && (
          <p className="mt-3 border-t border-slate-100 pt-3 text-xs text-amber-800">
            {t('tech.unverifiedBanner')}
          </p>
        )}
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => {
              setTab('open');
              setError(null);
            }}
            className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              tab === 'open'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {t('tech.tabOpen', { count: openRequests.length })}
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('accepted');
              setError(null);
            }}
            className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              tab === 'accepted'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {t('tech.tabAccepted', { count: acceptedRequests.length })}
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('rejected');
              setError(null);
            }}
            className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              tab === 'rejected'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {t('tech.tabRejected', { count: rejectedRequests.length })}
          </button>
        </div>
      </div>

      {notice && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800">
          {notice}
        </div>
      )}

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-800">
          {error}
        </div>
      )}

      {/* Queue */}
      {activeList.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center">
          <p className="text-sm text-slate-600">
            {tab === 'open'
              ? t('tech.emptyOpen')
              : tab === 'accepted'
              ? t('tech.emptyAccepted')
              : t('tech.emptyRejected')}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {activeList.map((item) => {
            const imgSrc = item.demoImageDataUrl || photoUrls[item.id] || null;
            const photoOpen = Boolean(openPhotoIds[item.id]);
            const isAcceptOpen = acceptingId === item.id;
            const busy = submittingId === item.id;

            return (
              <div
                key={item.id}
                className="rounded-xl border border-slate-200 bg-white p-5 space-y-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 tabular-nums">
                      <span className="font-mono font-semibold text-slate-800">
                        {item.requestCode}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{tStatus(item.status)}</span>
                      {item.linkedRequestCode && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>
                            {t('tech.linkedRequestPrefix')} {item.linkedRequestCode}
                          </span>
                        </>
                      )}
                    </div>
                    <h2 className="text-base font-semibold text-slate-900">
                      {item.linkedPartName || t('tech.cardTitle')}
                      {item.linkedPartNumber ? ` (${item.linkedPartNumber})` : ''}
                    </h2>
                    <p className="text-sm text-slate-700 leading-relaxed">
                      {item.problemDescription}
                    </p>
                    <div className="flex flex-wrap items-center gap-3 pt-1 text-xs text-slate-600">
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                        {item.factoryLocation}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">
                        {new Date(item.createdAt).toLocaleString()}
                      </span>
                    </div>
                  </div>

                  {tab === 'accepted' && (
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 whitespace-nowrap shrink-0">
                      <CheckCircle2 className="h-4 w-4" />
                      {t('tech.acceptedBadge')}
                    </span>
                  )}
                  {tab === 'rejected' && (
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-700 whitespace-nowrap shrink-0">
                      <XCircle className="h-4 w-4" />
                      {t('tech.rejectedBadge')}
                    </span>
                  )}
                </div>

                {/* Optional Photo Viewer */}
                {item.hasImage && (
                  <div>
                    <button
                      type="button"
                      onClick={() => togglePhoto(item)}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-700 hover:text-sky-800 whitespace-nowrap"
                    >
                      <ImageIcon className="h-3.5 w-3.5" />
                      {photoOpen ? t('tech.hidePhoto') : t('tech.viewPhoto')}
                    </button>
                    {photoOpen && (
                      <div className="mt-2">
                        {photoLoadingId === item.id ? (
                          <p className="text-xs text-slate-500">{t('tech.loadingPhoto')}</p>
                        ) : imgSrc ? (
                          <img
                            src={imgSrc}
                            alt={item.problemDescription}
                            referrerPolicy="no-referrer"
                            className="max-h-72 rounded-lg border border-slate-200 object-contain"
                          />
                        ) : null}
                      </div>
                    )}
                  </div>
                )}

                {/* Accepted Summary */}
                {tab === 'accepted' && item.etaMinutes && (
                  <div className="border-t border-slate-100 pt-3 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-slate-700">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-slate-900 tabular-nums">
                      <Clock className="h-3.5 w-3.5 text-emerald-700" />
                      {t('tech.etaLabel')}: {t('tech.etaValue', { min: item.etaMinutes })}
                    </span>
                    {item.technicianPhone && (
                      <span className="inline-flex items-center gap-1.5 tabular-nums">
                        <Phone className="h-3.5 w-3.5 text-slate-400" />
                        {item.technicianPhone}
                      </span>
                    )}
                    {item.technicianNote && (
                      <span className="text-slate-600">
                        {t('tech.noteLabel')}: {item.technicianNote}
                      </span>
                    )}
                  </div>
                )}

                {/* Open Actions */}
                {tab === 'open' && !isAcceptOpen && (
                  <div className="flex flex-wrap items-center gap-2.5 border-t border-slate-100 pt-3">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => openAcceptForm(item)}
                      className="rounded-lg bg-sky-700 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-800 disabled:opacity-50 whitespace-nowrap shrink-0"
                    >
                      {t('tech.acceptBtn')}
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleReject(item.id)}
                      className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0"
                    >
                      {t('tech.rejectBtn')}
                    </button>
                  </div>
                )}

                {/* Inline Accept Form (Required ETA + Optional Phone & Note) */}
                {tab === 'open' && isAcceptOpen && (
                  <div className="border-t border-slate-200 pt-4 space-y-3">
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700">
                          {t('tech.acceptEtaLabel')}
                        </label>
                        <input
                          type="number"
                          min={1}
                          max={1440}
                          required
                          value={etaInput}
                          onChange={(e) => setEtaInput(e.target.value)}
                          placeholder={t('tech.acceptEtaPh')}
                          className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700">
                          {t('tech.acceptPhoneLabel')}
                        </label>
                        <input
                          type="text"
                          maxLength={30}
                          value={phoneInput}
                          onChange={(e) => setPhoneInput(e.target.value)}
                          placeholder={t('tech.acceptPhonePh')}
                          className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700">
                        {t('tech.acceptNoteLabel')}
                      </label>
                      <input
                        type="text"
                        maxLength={500}
                        value={noteInput}
                        onChange={(e) => setNoteInput(e.target.value)}
                        placeholder={t('tech.acceptNotePh')}
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      />
                    </div>
                    <div className="flex flex-wrap items-center gap-2.5">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleConfirmAccept(item.id)}
                        className="rounded-lg bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50 whitespace-nowrap shrink-0"
                      >
                        {t('tech.confirmAcceptBtn')}
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          setAcceptingId(null);
                          setError(null);
                        }}
                        className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                      >
                        {t('common.cancel')}
                      </button>
                    </div>
                    {isDemoMode && (
                      <p className="text-[11px] text-slate-500">
                        {t('app.demoLabel')} {t('tech.unverifiedBanner')}
                      </p>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
