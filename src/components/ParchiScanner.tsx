import { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  Check,
  Crop,
  FileText,
  RotateCw,
  Sparkles,
  Upload,
} from 'lucide-react';
import type { Category, ExtractedSpecs } from '../types/uptime';
import {
  computeBuyerCorrectedFields,
  computeDowntimeCostEstimate,
  type StructuredSpecs,
} from '../lib/uptimeLogic';
import { SAMPLE_PARCHI_BEARING_URL, SAMPLE_PARCHI_CONTACTOR_URL } from '../lib/demoStore';

interface ParchiScannerProps {
  categories: Category[];
  defaultHourlyDowntimeCost: number;
  defaultLocationLabel: string;
  defaultLat: number;
  defaultLng: number;
  isDemoMode: boolean;
  onExtractImage: (imageBase64: string, mimeType: string) => Promise<{
    extracted: ExtractedSpecs;
    model: string;
  }>;
  onSubmitRequest: (payload: {
    categoryId: number | null;
    entryMode: 'parchi_scan' | 'manual';
    searchRadiusKm: number;
    deadlineMinutes: number;
    hourlyDowntimeCost: number | null;
    estimatedDowntimeHours: number | null;
    buyerLat: number;
    buyerLng: number;
    buyerLocationLabel: string;
    image: {
      mimeType: string;
      imageDataBase64: string;
      rotationDeg: number;
      cropRectJson: string | null;
    } | null;
    extractedSpecs: ExtractedSpecs | null;
    approvedSpecs: StructuredSpecs;
  }) => Promise<void>;
  onCancel: () => void;
}

const EMPTY_SPECS: StructuredSpecs = {
  partName: '',
  manufacturer: '',
  model: '',
  partNumber: '',
  quantity: 1,
  dimensions: '',
  material: '',
  voltagePower: '',
  otherSpecs: '',
};

export function ParchiScanner({
  categories,
  defaultHourlyDowntimeCost,
  defaultLocationLabel,
  defaultLat,
  defaultLng,
  isDemoMode,
  onExtractImage,
  onSubmitRequest,
  onCancel,
}: ParchiScannerProps) {
  const [entryMode, setEntryMode] = useState<'parchi_scan' | 'manual'>('parchi_scan');
  const [rawImageUrl, setRawImageUrl] = useState<string | null>(null);
  const [rawMimeType, setRawMimeType] = useState<string>('image/jpeg');
  const [rotationDeg, setRotationDeg] = useState(0);
  const [cropTight, setCropTight] = useState(false);

  const [extracting, setExtracting] = useState(false);
  const [extractError, setExtractError] = useState<string | null>(null);
  const [extractedSpecs, setExtractedSpecs] = useState<ExtractedSpecs | null>(null);
  const [approvedSpecs, setApprovedSpecs] = useState<StructuredSpecs>(EMPTY_SPECS);
  const [humanReviewed, setHumanReviewed] = useState(false);

  const [categoryId, setCategoryId] = useState<number>(categories[0]?.id ?? 1);
  const [searchRadiusKm, setSearchRadiusKm] = useState(20);
  const [deadlineMinutes, setDeadlineMinutes] = useState(30);
  const [hourlyLoss, setHourlyLoss] = useState(String(defaultHourlyDowntimeCost || 25000));
  const [downtimeHours, setDowntimeHours] = useState('2');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const uncertainSet = useMemo(
    () => new Set(extractedSpecs?.uncertainFields ?? []),
    [extractedSpecs],
  );

  const correctedFields = useMemo(
    () => computeBuyerCorrectedFields(extractedSpecs, approvedSpecs),
    [extractedSpecs, approvedSpecs],
  );

  const downtimeEstimate = useMemo(
    () => computeDowntimeCostEstimate(Number(hourlyLoss) || 0, Number(downtimeHours) || 0),
    [hourlyLoss, downtimeHours],
  );

  const renderTransformedBase64 = async (
    imgUrl: string,
    deg: number,
    tightCrop: boolean,
  ): Promise<{ base64: string; mimeType: string }> => {
    return await new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        const cropFactor = tightCrop ? 0.82 : 1;
        const sx = Math.round((img.width * (1 - cropFactor)) / 2);
        const sy = Math.round((img.height * (1 - cropFactor)) / 2);
        const sw = Math.round(img.width * cropFactor);
        const sh = Math.round(img.height * cropFactor);

        const swap = deg % 180 !== 0;
        const canvas = document.createElement('canvas');
        canvas.width = swap ? sh : sw;
        canvas.height = swap ? sw : sh;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas unavailable'));
          return;
        }
        ctx.translate(canvas.width / 2, canvas.height / 2);
        ctx.rotate((deg * Math.PI) / 180);
        ctx.drawImage(img, sx, sy, sw, sh, -sw / 2, -sh / 2, sw, sh);

        const mime = rawMimeType === 'image/png' ? 'image/png' : 'image/jpeg';
        const dataUrl = canvas.toDataURL(mime, 0.9);
        resolve({ base64: dataUrl.split(',')[1], mimeType: mime });
      };
      img.onerror = () => reject(new Error('Failed to load parchi image for processing'));
      img.src = imgUrl;
    });
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setExtractError(null);
    setExtractedSpecs(null);
    setHumanReviewed(false);
    setRotationDeg(0);
    setCropTight(false);
    setRawMimeType(file.type || 'image/jpeg');

    const reader = new FileReader();
    reader.onload = () => {
      setRawImageUrl(String(reader.result));
    };
    reader.readAsDataURL(file);
  };

  const loadSampleSlip = (url: string, sampleKind: 'bearing' | 'contactor') => {
    setEntryMode('parchi_scan');
    setRawImageUrl(url);
    setRawMimeType('image/jpeg');
    setRotationDeg(0);
    setCropTight(false);
    setExtractError(null);
    setExtractedSpecs(null);
    setHumanReviewed(false);

    if (isDemoMode) {
      // Immediately showcase realistic sample extraction in Demo Sandbox
      if (sampleKind === 'bearing') {
        const ext: ExtractedSpecs = {
          partName: 'Deep Groove Ball Bearing',
          manufacturer: 'SKF',
          model: '6205-2RS',
          partNumber: '6205-2RS',
          quantity: 4,
          dimensions: '25x52x15 mm',
          material: 'Chrome Steel',
          voltagePower: '',
          otherSpecs: 'Line 3 Conveyor — Urgent',
          uncertainFields: ['partNumber'],
          confidenceNotes:
            'Demo Sample OCR: Please verify handwritten "6205-2RS" against the slip before submitting.',
          rawModel: 'demo-sample-ocr',
        };
        setExtractedSpecs(ext);
        setApprovedSpecs({
          partName: ext.partName,
          manufacturer: ext.manufacturer,
          model: ext.model,
          partNumber: ext.partNumber,
          quantity: ext.quantity,
          dimensions: ext.dimensions,
          material: ext.material,
          voltagePower: ext.voltagePower,
          otherSpecs: ext.otherSpecs,
        });
        setCategoryId(categories[0]?.id ?? 1);
      } else {
        const ext: ExtractedSpecs = {
          partName: 'Power Contactor',
          manufacturer: 'Schneider Electric',
          model: 'LC1D25M7',
          partNumber: 'LC1D25M7',
          quantity: 2,
          dimensions: '',
          material: '',
          voltagePower: '220V AC Coil, 25A',
          otherSpecs: 'Main Drive Unit (Panel B)',
          uncertainFields: ['voltagePower'],
          confidenceNotes:
            'Demo Sample OCR: Confirm coil voltage "220V AC" matches Panel B contactor.',
          rawModel: 'demo-sample-ocr',
        };
        setExtractedSpecs(ext);
        setApprovedSpecs({
          partName: ext.partName,
          manufacturer: ext.manufacturer,
          model: ext.model,
          partNumber: ext.partNumber,
          quantity: ext.quantity,
          dimensions: ext.dimensions,
          material: ext.material,
          voltagePower: ext.voltagePower,
          otherSpecs: ext.otherSpecs,
        });
        const elec = categories.find((c) => c.slug.includes('electrical'));
        if (elec) setCategoryId(elec.id);
      }
    }
  };

  const handleRunExtraction = async () => {
    if (!rawImageUrl) return;
    setExtractError(null);
    setExtracting(true);
    try {
      const { base64, mimeType } = await renderTransformedBase64(
        rawImageUrl,
        rotationDeg,
        cropTight,
      );
      const result = await onExtractImage(base64, mimeType);
      const ext = result.extracted;
      setExtractedSpecs({ ...ext, rawModel: result.model });
      setApprovedSpecs({
        partName: ext.partName ?? '',
        manufacturer: ext.manufacturer ?? '',
        model: ext.model ?? '',
        partNumber: ext.partNumber ?? '',
        quantity: Math.max(1, Number(ext.quantity) || 1),
        dimensions: ext.dimensions ?? '',
        material: ext.material ?? '',
        voltagePower: ext.voltagePower ?? '',
        otherSpecs: ext.otherSpecs ?? '',
      });
      if (ext.suggestedCategorySlug) {
        const matchedCat = categories.find((c) => c.slug === ext.suggestedCategorySlug);
        if (matchedCat) setCategoryId(matchedCat.id);
      }
    } catch (err) {
      setExtractError(
        err instanceof Error
          ? err.message
          : 'Extraction failed. You can edit all specifications manually below.',
      );
    } finally {
      setExtracting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    if (!approvedSpecs.partName.trim()) {
      setSubmitError('Part name is required.');
      return;
    }
    if (!humanReviewed) {
      setSubmitError('Please check the confirmation box verifying the approved specifications.');
      return;
    }

    setSubmitting(true);
    try {
      let imagePayload: {
        mimeType: string;
        imageDataBase64: string;
        rotationDeg: number;
        cropRectJson: string | null;
      } | null = null;

      if (entryMode === 'parchi_scan' && rawImageUrl) {
        const { base64, mimeType } = await renderTransformedBase64(
          rawImageUrl,
          rotationDeg,
          cropTight,
        );
        imagePayload = {
          mimeType,
          imageDataBase64: base64,
          rotationDeg,
          cropRectJson: cropTight ? JSON.stringify({ mode: 'center_82pct' }) : null,
        };
      }

      await onSubmitRequest({
        categoryId: categoryId || null,
        entryMode,
        searchRadiusKm,
        deadlineMinutes,
        hourlyDowntimeCost: Number(hourlyLoss) || null,
        estimatedDowntimeHours: Number(downtimeHours) || null,
        buyerLat: defaultLat,
        buyerLng: defaultLng,
        buyerLocationLabel: defaultLocationLabel,
        image: imagePayload,
        extractedSpecs,
        approvedSpecs,
      });
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Failed to create request');
    } finally {
      setSubmitting(false);
    }
  };

  const specFieldClass = (fieldKey: string) =>
    `mt-1 w-full rounded-lg border px-3 py-2 text-sm ${
      uncertainSet.has(fieldKey)
        ? 'border-amber-400 bg-amber-50/60 focus:border-amber-600'
        : 'border-slate-300 bg-white focus:border-sky-600'
    } focus:outline-none`;

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900">
            New Emergency Spare-Part Request
          </h2>
          <p className="text-xs text-slate-600">
            AI extracts. Validation checks. Human approves. Original slip stays linked for supplier verification.
          </p>
        </div>

        <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => setEntryMode('parchi_scan')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              entryMode === 'parchi_scan'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Camera className="h-3.5 w-3.5" />
            Scan Parchi
          </button>
          <button
            type="button"
            onClick={() => setEntryMode('manual')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              entryMode === 'manual'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <FileText className="h-3.5 w-3.5" />
            Manual Entry
          </button>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="mt-6 space-y-6">
        <div className={entryMode === 'parchi_scan' ? 'grid gap-6 lg:grid-cols-12' : 'space-y-6'}>
          {entryMode === 'parchi_scan' && (
            <div className="space-y-3 lg:col-span-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-700">
                  Original Maintenance Slip (Parchi)
                </span>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => loadSampleSlip(SAMPLE_PARCHI_BEARING_URL, 'bearing')}
                    className="rounded border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                  >
                    Sample Bearing Slip
                  </button>
                  <button
                    type="button"
                    onClick={() => loadSampleSlip(SAMPLE_PARCHI_CONTACTOR_URL, 'contactor')}
                    className="rounded border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                  >
                    Sample Contactor Slip
                  </button>
                </div>
              </div>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                capture="environment"
                onChange={handleFileChange}
                className="hidden"
              />

              {!rawImageUrl ? (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex h-64 w-full flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 p-6 text-center hover:border-sky-600 hover:bg-sky-50/30 transition-colors"
                >
                  <Upload className="h-8 w-8 text-slate-400" />
                  <span className="mt-3 text-sm font-semibold text-slate-800">
                    Upload or Capture Maintenance Slip
                  </span>
                  <span className="mt-1 text-xs text-slate-500">
                    JPEG, PNG, or WEBP · Handwritten or printed parchi
                  </span>
                </button>
              ) : (
                <div className="space-y-2.5">
                  <div className="relative flex h-72 items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-slate-950">
                    <img
                      src={rawImageUrl}
                      alt="Uploaded maintenance parchi slip"
                      referrerPolicy="no-referrer"
                      className="max-h-full max-w-full object-contain transition-transform duration-150"
                      style={{
                        transform: `rotate(${rotationDeg}deg) scale(${cropTight ? 1.22 : 1})`,
                      }}
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setRotationDeg((r) => (r + 90) % 360)}
                        className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        <RotateCw className="h-3.5 w-3.5" />
                        Rotate 90°
                      </button>
                      <button
                        type="button"
                        onClick={() => setCropTight((c) => !c)}
                        className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1.5 text-xs font-medium ${
                          cropTight
                            ? 'border-sky-600 bg-sky-50 text-sky-800'
                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <Crop className="h-3.5 w-3.5" />
                        {cropTight ? 'Reset Crop' : 'Tight Crop'}
                      </button>
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        Retake
                      </button>
                    </div>

                    <button
                      type="button"
                      disabled={extracting}
                      onClick={handleRunExtraction}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      {extracting ? 'Extracting...' : 'Extract with ParchiScan'}
                    </button>
                  </div>
                </div>
              )}

              {extractError && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                  {extractError}
                </div>
              )}

              {extractedSpecs?.confidenceNotes && (
                <div className="rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                    <div>
                      <p className="font-semibold">
                        ParchiScan Verification Notice ({extractedSpecs.rawModel || 'AI'})
                      </p>
                      <p className="mt-0.5">{extractedSpecs.confidenceNotes}</p>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Structured Specifications Form */}
          <div className={entryMode === 'parchi_scan' ? 'space-y-4 lg:col-span-7' : 'space-y-4'}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-900">
                Approved Part Specifications
              </h3>
              {correctedFields.length > 0 && (
                <span className="text-xs font-medium text-sky-700">
                  Buyer edited: {correctedFields.join(', ')}
                </span>
              )}
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="flex items-center justify-between text-xs font-semibold text-slate-700">
                  <span>Part Name *</span>
                  {uncertainSet.has('partName') && (
                    <span className="text-[11px] font-medium text-amber-700">Verify</span>
                  )}
                </label>
                <input
                  required
                  value={approvedSpecs.partName}
                  onChange={(e) =>
                    setApprovedSpecs((s) => ({ ...s, partName: e.target.value }))
                  }
                  placeholder="e.g. Deep Groove Ball Bearing"
                  className={specFieldClass('partName')}
                />
              </div>

              <div>
                <label className="flex items-center justify-between text-xs font-semibold text-slate-700">
                  <span>Part Number</span>
                  {uncertainSet.has('partNumber') && (
                    <span className="text-[11px] font-medium text-amber-700">Uncertain — Verify</span>
                  )}
                </label>
                <input
                  value={approvedSpecs.partNumber}
                  onChange={(e) =>
                    setApprovedSpecs((s) => ({ ...s, partNumber: e.target.value }))
                  }
                  placeholder="e.g. 6205-2RS"
                  className={`${specFieldClass('partNumber')} font-mono`}
                />
              </div>

              <div>
                <label className="flex items-center justify-between text-xs font-semibold text-slate-700">
                  <span>Manufacturer / Brand</span>
                  {uncertainSet.has('manufacturer') && (
                    <span className="text-[11px] font-medium text-amber-700">Verify</span>
                  )}
                </label>
                <input
                  value={approvedSpecs.manufacturer}
                  onChange={(e) =>
                    setApprovedSpecs((s) => ({ ...s, manufacturer: e.target.value }))
                  }
                  placeholder="e.g. SKF, Schneider, Festo"
                  className={specFieldClass('manufacturer')}
                />
              </div>

              <div>
                <label className="flex items-center justify-between text-xs font-semibold text-slate-700">
                  <span>Model / Series</span>
                  {uncertainSet.has('model') && (
                    <span className="text-[11px] font-medium text-amber-700">Verify</span>
                  )}
                </label>
                <input
                  value={approvedSpecs.model}
                  onChange={(e) =>
                    setApprovedSpecs((s) => ({ ...s, model: e.target.value }))
                  }
                  placeholder="e.g. Explorer 6205"
                  className={specFieldClass('model')}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Required Quantity *
                </label>
                <input
                  required
                  type="number"
                  min={1}
                  value={approvedSpecs.quantity}
                  onChange={(e) =>
                    setApprovedSpecs((s) => ({
                      ...s,
                      quantity: Math.max(1, Number(e.target.value) || 1),
                    }))
                  }
                  className={`${specFieldClass('quantity')} font-mono tabular-nums`}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Spare-Part Category
                </label>
                <select
                  value={categoryId}
                  onChange={(e) => setCategoryId(Number(e.target.value))}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="flex items-center justify-between text-xs font-semibold text-slate-700">
                  <span>Dimensions</span>
                  {uncertainSet.has('dimensions') && (
                    <span className="text-[11px] font-medium text-amber-700">Verify</span>
                  )}
                </label>
                <input
                  value={approvedSpecs.dimensions}
                  onChange={(e) =>
                    setApprovedSpecs((s) => ({ ...s, dimensions: e.target.value }))
                  }
                  placeholder="e.g. 25x52x15 mm"
                  className={specFieldClass('dimensions')}
                />
              </div>

              <div>
                <label className="flex items-center justify-between text-xs font-semibold text-slate-700">
                  <span>Voltage / Power Specs</span>
                  {uncertainSet.has('voltagePower') && (
                    <span className="text-[11px] font-medium text-amber-700">Verify</span>
                  )}
                </label>
                <input
                  value={approvedSpecs.voltagePower}
                  onChange={(e) =>
                    setApprovedSpecs((s) => ({ ...s, voltagePower: e.target.value }))
                  }
                  placeholder="e.g. 220V AC Coil, 25A"
                  className={specFieldClass('voltagePower')}
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-slate-700">Material</label>
                <input
                  value={approvedSpecs.material}
                  onChange={(e) =>
                    setApprovedSpecs((s) => ({ ...s, material: e.target.value }))
                  }
                  placeholder="e.g. Chrome Steel / Brass"
                  className={specFieldClass('material')}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Machine / Other Notes
                </label>
                <input
                  value={approvedSpecs.otherSpecs}
                  onChange={(e) =>
                    setApprovedSpecs((s) => ({ ...s, otherSpecs: e.target.value }))
                  }
                  placeholder="e.g. Line 3 Conveyor Drive"
                  className={specFieldClass('otherSpecs')}
                />
              </div>
            </div>

            {/* Search Window & Downtime Cost Estimator */}
            <div className="grid gap-4 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Search Radius (km)
                </label>
                <input
                  type="number"
                  min={1}
                  max={200}
                  value={searchRadiusKm}
                  onChange={(e) => setSearchRadiusKm(Number(e.target.value) || 15)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-mono text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Max Search Window (minutes)
                </label>
                <input
                  type="number"
                  min={5}
                  max={720}
                  value={deadlineMinutes}
                  onChange={(e) => setDeadlineMinutes(Number(e.target.value) || 30)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-mono text-sm tabular-nums"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Est. Hourly Production Loss (INR/hr)
                </label>
                <input
                  type="number"
                  min={0}
                  value={hourlyLoss}
                  onChange={(e) => setHourlyLoss(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-mono text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Projected Downtime Hours
                </label>
                <input
                  type="number"
                  step="0.5"
                  min={0}
                  value={downtimeHours}
                  onChange={(e) => setDowntimeHours(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-mono text-sm tabular-nums"
                />
              </div>

              <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-2.5 text-xs">
                <span className="text-slate-600">
                  Estimated Downtime Cost (Estimate only — not a guaranteed financial loss):
                </span>
                <span className="font-mono text-sm font-bold text-slate-900 tabular-nums">
                  INR {downtimeEstimate.estimatedCost.toLocaleString()}
                </span>
              </div>
            </div>

            <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-3 text-xs text-slate-800">
              <input
                type="checkbox"
                checked={humanReviewed}
                onChange={(e) => setHumanReviewed(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-sky-700"
              />
              <span>
                I confirm that I have reviewed all extracted or entered specifications (especially part number and dimensions) and approve sending this request to matched nearby suppliers.
              </span>
            </label>

            {submitError && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                {submitError}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={onCancel}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-1.5 rounded-lg bg-sky-700 px-5 py-2.5 text-xs font-semibold text-white hover:bg-sky-800 disabled:opacity-50"
              >
                <Check className="h-4 w-4" />
                {submitting ? 'Matching Suppliers...' : 'Approve & Dispatch Request'}
              </button>
            </div>
          </div>
        </div>
      </form>
    </div>
  );
}
