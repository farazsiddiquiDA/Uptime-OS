import { useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Image as ImageIcon,
  MapPin,
  Phone,
  ShieldCheck,
  Upload,
  Wrench,
  X,
} from 'lucide-react';
import type { TechnicianRequestItem } from '../types/uptime';
import { TECH_ALLOWED_IMAGE_MIMES, TECH_IMAGE_MAX_BYTES } from '../lib/uptimeLogic';
import { useLanguage } from '../lib/i18nContext';

interface EmergencyTechnicianSectionProps {
  linkedRequestId: number;
  linkedRequestCode: string;
  defaultFactoryLocation: string;
  defaultDescriptionHint?: string;
  isEligible: boolean;
  latestTechRequest: TechnicianRequestItem | null;
  onSubmitTechRequest: (payload: {
    linkedRequestId: number;
    problemDescription: string;
    factoryLocation: string;
    imageMimeType: string | null;
    imageDataBase64: string | null;
  }) => Promise<void>;
  onFetchTechImage: (techRequestId: number) => Promise<string | null>;
}

export function EmergencyTechnicianSection({
  linkedRequestId,
  linkedRequestCode,
  defaultFactoryLocation,
  defaultDescriptionHint,
  isEligible,
  latestTechRequest,
  onSubmitTechRequest,
  onFetchTechImage,
}: EmergencyTechnicianSectionProps) {
  const { t, tStatus } = useLanguage();
  const [modalOpen, setModalOpen] = useState(false);
  const [description, setDescription] = useState('');
  const [location, setLocation] = useState(defaultFactoryLocation);
  const [imageMimeType, setImageMimeType] = useState<string | null>(null);
  const [imageBase64, setImageBase64] = useState<string | null>(null);
  const [imagePreviewUrl, setImagePreviewUrl] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [showPhoto, setShowPhoto] = useState(false);
  const [loadedPhotoUrl, setLoadedPhotoUrl] = useState<string | null>(null);
  const [loadingPhoto, setLoadingPhoto] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const openModal = () => {
    setError(null);
    setNotice(null);
    setDescription(defaultDescriptionHint || '');
    setLocation(defaultFactoryLocation);
    setImageMimeType(null);
    setImageBase64(null);
    setImagePreviewUrl(null);
    setModalOpen(true);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setError(null);
    const file = e.target.files?.[0];
    if (!file) return;
    if (!(TECH_ALLOWED_IMAGE_MIMES as readonly string[]).includes(file.type.toLowerCase())) {
      setError(t('tech.errImageType'));
      e.target.value = '';
      return;
    }
    if (file.size > TECH_IMAGE_MAX_BYTES) {
      setError(t('tech.errImageSize'));
      e.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result ?? '');
      const commaIdx = result.indexOf(',');
      const pureBase64 = commaIdx >= 0 ? result.slice(commaIdx + 1) : result;
      setImageMimeType(file.type.toLowerCase());
      setImageBase64(pureBase64);
      setImagePreviewUrl(result);
    };
    reader.readAsDataURL(file);
  };

  const clearImage = () => {
    setImageMimeType(null);
    setImageBase64(null);
    setImagePreviewUrl(null);
    if (fileRef.current) fileRef.current.value = '';
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!description.trim() || !location.trim()) {
      setError(t('tech.errRequired'));
      return;
    }
    setSubmitting(true);
    try {
      await onSubmitTechRequest({
        linkedRequestId,
        problemDescription: description.trim(),
        factoryLocation: location.trim(),
        imageMimeType,
        imageDataBase64: imageBase64,
      });
      setModalOpen(false);
      setNotice(t('tech.msgSubmitted'));
    } catch (err) {
      setError(err instanceof Error ? err.message : t('tech.errRequired'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleTogglePhoto = async () => {
    if (!latestTechRequest) return;
    if (showPhoto) {
      setShowPhoto(false);
      return;
    }
    setShowPhoto(true);
    if (latestTechRequest.demoImageDataUrl || loadedPhotoUrl || !latestTechRequest.hasImage) return;
    setLoadingPhoto(true);
    try {
      const url = await onFetchTechImage(latestTechRequest.id);
      if (url) setLoadedPhotoUrl(url);
    } finally {
      setLoadingPhoto(false);
    }
  };

  if (!isEligible && !latestTechRequest) {
    return null;
  }

  const photoSrc = latestTechRequest?.demoImageDataUrl || loadedPhotoUrl || null;

  return (
    <div className="space-y-3">
      {notice && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-800">
          {notice}
        </div>
      )}

      {/* Existing Technician Request Status Card */}
      {latestTechRequest && (
        <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
              <Wrench className="h-4 w-4 text-sky-700 shrink-0" />
              <span>{t('tech.cardTitle')}</span>
              <span aria-hidden="true" className="text-slate-400">
                ·
              </span>
              <span className="font-mono text-slate-600 tabular-nums">
                {latestTechRequest.requestCode}
              </span>
            </div>
            <span
              className={`text-xs font-semibold whitespace-nowrap shrink-0 ${
                latestTechRequest.status === 'accepted'
                  ? 'text-emerald-700'
                  : latestTechRequest.status === 'all_rejected'
                  ? 'text-red-700'
                  : 'text-amber-800'
              }`}
            >
              {tStatus(latestTechRequest.status)}
            </span>
          </div>

          {latestTechRequest.status === 'open' && (
            <p className="text-xs text-slate-600">{t('tech.waitingBody')}</p>
          )}

          {latestTechRequest.status === 'all_rejected' && (
            <div className="space-y-2">
              <p className="text-xs font-semibold text-red-800">{t('tech.allRejectedTitle')}</p>
              <p className="text-xs text-slate-600">{t('tech.allRejectedBody')}</p>
              {isEligible && (
                <button
                  type="button"
                  onClick={openModal}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-sky-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-sky-800 whitespace-nowrap shrink-0"
                >
                  <Wrench className="h-3.5 w-3.5" />
                  {t('tech.requestAgainCta')}
                </button>
              )}
            </div>
          )}

          {latestTechRequest.status === 'accepted' && latestTechRequest.acceptedTechnician && (
            <div className="rounded-lg border border-emerald-200 bg-white p-3.5 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-800">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  <span>{t('tech.acceptedTitle')}</span>
                </div>
                {latestTechRequest.acceptedTechnician.isVerified ? (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 whitespace-nowrap shrink-0">
                    <ShieldCheck className="h-3.5 w-3.5" />
                    {t('tech.verifiedLabel')}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-800 whitespace-nowrap shrink-0">
                    <AlertTriangle className="h-3.5 w-3.5" />
                    {t('tech.unverifiedLabel')}
                  </span>
                )}
              </div>

              <div className="text-sm font-semibold text-slate-900">
                {latestTechRequest.acceptedTechnician.fullName}
              </div>

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-600">
                <span>
                  {t('tech.specialtyLabel')}: {latestTechRequest.acceptedTechnician.specialty}
                </span>
                <span aria-hidden="true">·</span>
                <span>{latestTechRequest.acceptedTechnician.city}</span>
              </div>

              <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 pt-1 text-xs text-slate-800">
                {latestTechRequest.etaMinutes !== null && (
                  <span className="inline-flex items-center gap-1.5 font-semibold tabular-nums">
                    <Clock className="h-3.5 w-3.5 text-emerald-700" />
                    {t('tech.etaLabel')}: {t('tech.etaValue', { min: latestTechRequest.etaMinutes })}
                  </span>
                )}
                {(latestTechRequest.technicianPhone ||
                  latestTechRequest.acceptedTechnician.phone) && (
                  <span className="inline-flex items-center gap-1.5 tabular-nums">
                    <Phone className="h-3.5 w-3.5 text-slate-400" />
                    {t('tech.phoneLabel')}:{' '}
                    {latestTechRequest.technicianPhone ||
                      latestTechRequest.acceptedTechnician.phone}
                  </span>
                )}
              </div>

              {latestTechRequest.technicianNote && (
                <p className="text-xs text-slate-600 pt-1">
                  {t('tech.noteLabel')}: {latestTechRequest.technicianNote}
                </p>
              )}
            </div>
          )}

          <div className="space-y-1 text-xs text-slate-700 border-t border-slate-200 pt-2.5">
            <p>{latestTechRequest.problemDescription}</p>
            <p className="inline-flex items-center gap-1 text-slate-500">
              <MapPin className="h-3.5 w-3.5 shrink-0" />
              {t('tech.locationPrefix')} {latestTechRequest.factoryLocation}
            </p>
            {latestTechRequest.hasImage && (
              <div className="pt-1">
                <button
                  type="button"
                  onClick={handleTogglePhoto}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-sky-700 hover:text-sky-800"
                >
                  <ImageIcon className="h-3.5 w-3.5" />
                  {showPhoto ? t('tech.hidePhoto') : t('tech.viewPhoto')}
                </button>
                {showPhoto && (
                  <div className="mt-2">
                    {loadingPhoto ? (
                      <p className="text-xs text-slate-500">{t('tech.loadingPhoto')}</p>
                    ) : photoSrc ? (
                      <img
                        src={photoSrc}
                        alt={latestTechRequest.problemDescription}
                        referrerPolicy="no-referrer"
                        className="max-h-60 rounded-lg border border-slate-200 object-contain"
                      />
                    ) : null}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Primary Expired Trigger Banner (only when eligible & no active request) */}
      {isEligible && !latestTechRequest && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-amber-900">
                {t('tech.expiredBannerTitle')}
              </p>
              <p className="mt-0.5 text-xs text-amber-800">{t('tech.expiredBannerBody')}</p>
            </div>
            <button
              type="button"
              onClick={openModal}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-sky-700 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-800 whitespace-nowrap shrink-0 self-start sm:self-center"
            >
              <Wrench className="h-3.5 w-3.5" />
              {t('tech.findCta')}
            </button>
          </div>
        </div>
      )}

      {/* Request Emergency Technician Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="tech-modal-title"
        >
          <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-5 sm:p-6 shadow-lg max-h-[92vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 id="tech-modal-title" className="text-base font-bold text-slate-900">
                  {t('tech.modalTitle')}
                </h3>
                <p className="mt-0.5 text-xs text-slate-600">{t('tech.modalSubtitle')}</p>
                <p className="mt-1 text-xs font-mono text-slate-500">
                  {t('tech.linkedRequestPrefix')} {linkedRequestCode}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label={t('common.cancel')}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {error && (
              <div className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2 text-xs text-red-700">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  {t('tech.descLabel')}
                </label>
                <textarea
                  required
                  rows={3}
                  maxLength={1000}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder={t('tech.descPh')}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  {t('tech.locationLabel')}
                </label>
                <input
                  required
                  type="text"
                  maxLength={300}
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder={t('tech.locationPh')}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  {t('tech.imageLabel')}
                </label>
                <div className="mt-1.5 flex flex-wrap items-center gap-3">
                  <input
                    ref={fileRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handleFileChange}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    {t('tech.imagePick')}
                  </button>
                  {imagePreviewUrl && (
                    <button
                      type="button"
                      onClick={clearImage}
                      className="text-xs font-medium text-red-700 hover:underline"
                    >
                      {t('tech.imageRemove')}
                    </button>
                  )}
                </div>
                {imagePreviewUrl && (
                  <img
                    src={imagePreviewUrl}
                    alt="Preview"
                    className="mt-2 max-h-40 rounded-lg border border-slate-200 object-contain"
                  />
                )}
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                >
                  {t('common.cancel')}
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-lg bg-sky-700 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-800 disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  {submitting ? t('tech.submitting') : t('tech.submitRequest')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
