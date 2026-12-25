export interface StructuredSpecs {
  partName: string;
  manufacturer: string;
  model: string;
  partNumber: string;
  quantity: number;
  dimensions: string;
  material: string;
  voltagePower: string;
  otherSpecs: string;
}

export interface SupplierCandidate {
  id: number;
  businessName: string;
  latitude: number;
  longitude: number;
  categoryIds: number[];
  generalPartsText: string;
  maxAlertRadiusKm: number;
  notifyInApp: boolean;
  isSuspended?: boolean;
  trustScore: number | null; // null if no measurable history yet
}

export interface RankedSupplierMatch {
  supplierId: number;
  distanceKm: number;
  matchScore: number;
  waveNumber: 1 | 2;
  matchReasons: string[];
}

export function haversineDistanceKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
}

export function rankAndFilterSuppliers(params: {
  buyerLat: number;
  buyerLng: number;
  searchRadiusKm: number;
  categoryId: number | null;
  specs: Pick<StructuredSpecs, 'partName' | 'manufacturer' | 'partNumber' | 'model' | 'otherSpecs'>;
  suppliers: SupplierCandidate[];
}): RankedSupplierMatch[] {
  const { buyerLat, buyerLng, searchRadiusKm, categoryId, specs, suppliers } = params;

  const tokens = [specs.partNumber, specs.manufacturer, specs.model, specs.partName, specs.otherSpecs]
    .join(' ')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length >= 2);

  const partNumberNorm = specs.partNumber.trim().toLowerCase();
  const manufacturerNorm = specs.manufacturer.trim().toLowerCase();

  const eligible: RankedSupplierMatch[] = [];

  for (const s of suppliers) {
    if (!s.notifyInApp || s.isSuspended) continue;

    const distanceKm = haversineDistanceKm(buyerLat, buyerLng, s.latitude, s.longitude);
    const effectiveRadius = Math.min(searchRadiusKm, s.maxAlertRadiusKm);
    if (distanceKm > effectiveRadius) continue;

    const reasons: string[] = [];
    let score = 0;

    const partsLower = s.generalPartsText.toLowerCase();
    const categoryMatch = categoryId !== null && s.categoryIds.includes(categoryId);
    if (categoryMatch) {
      score += 40;
      reasons.push('Category match');
    }

    if (partNumberNorm && partsLower.includes(partNumberNorm)) {
      score += 35;
      reasons.push(`Part # keyword (${specs.partNumber})`);
    } else if (manufacturerNorm && partsLower.includes(manufacturerNorm)) {
      score += 20;
      reasons.push(`Brand (${specs.manufacturer})`);
    }

    const tokenHits = tokens.filter((tok) => partsLower.includes(tok));
    if (tokenHits.length > 0) {
      score += Math.min(20, tokenHits.length * 5);
      reasons.push(`Specs overlap (${tokenHits.slice(0, 2).join(', ')})`);
    }

    // Must have either category overlap or keyword overlap so we do not broadcast indiscriminately
    if (!categoryMatch && tokenHits.length === 0 && !(partNumberNorm && partsLower.includes(partNumberNorm))) {
      continue;
    }

    // Distance bonus (up to +15 pts for nearby suppliers)
    const proximityRatio = Math.max(0, 1 - distanceKm / Math.max(1, effectiveRadius));
    score += Math.round(proximityRatio * 15);
    reasons.push(`${distanceKm} km away`);

    // Reliability bonus if measurable trust exists (never penalize unmeasured suppliers)
    if (s.trustScore !== null) {
      score += Math.round((s.trustScore / 100) * 10);
    }

    eligible.push({
      supplierId: s.id,
      distanceKm,
      matchScore: Math.min(100, score),
      waveNumber: 1,
      matchReasons: reasons,
    });
  }

  eligible.sort((a, b) => b.matchScore - a.matchScore || a.distanceKm - b.distanceKm);

  // Progressive wave assignment: Wave 1 = top 3 highest-scoring matches; Wave 2 = expanded pool
  return eligible.map((item, idx) => ({
    ...item,
    waveNumber: idx < 3 ? 1 : 2,
  }));
}

export interface SupplierActivityInput {
  deliveredCount: number;
  respondedCount: number;
  avgResponseMinutes: number | null;
  confirmedStockCount: number;
  accurateStockCount: number;
  reservedCount: number;
  fulfilledCount: number;
  cancelledAfterAcceptCount: number;
}

export interface TrustScoreResult {
  score: number | null;
  hasEnoughData: boolean;
  responseRatePct: number | null;
  fulfilmentRatePct: number | null;
  stockAccuracyPct: number | null;
  cancellationRatePct: number | null;
  avgResponseMinutes: number | null;
}

export function computeSupplierTrustScore(input: SupplierActivityInput): TrustScoreResult {
  // Never penalize suppliers for notifications never delivered or opened
  if (input.deliveredCount <= 0) {
    return {
      score: null,
      hasEnoughData: false,
      responseRatePct: null,
      fulfilmentRatePct: null,
      stockAccuracyPct: null,
      cancellationRatePct: null,
      avgResponseMinutes: null,
    };
  }

  const responseRate = Math.min(1, Math.max(0, input.respondedCount / input.deliveredCount));
  const stockAccuracy =
    input.confirmedStockCount > 0
      ? Math.min(1, Math.max(0, input.accurateStockCount / input.confirmedStockCount))
      : 1;
  const fulfilmentRate =
    input.reservedCount > 0
      ? Math.min(1, Math.max(0, input.fulfilledCount / input.reservedCount))
      : 1;
  const cancellationRate =
    input.reservedCount > 0
      ? Math.min(1, Math.max(0, input.cancelledAfterAcceptCount / input.reservedCount))
      : 0;

  let speedScore = 0.75;
  if (input.avgResponseMinutes !== null) {
    if (input.avgResponseMinutes <= 5) speedScore = 1;
    else if (input.avgResponseMinutes <= 15) speedScore = 0.85;
    else if (input.avgResponseMinutes <= 30) speedScore = 0.65;
    else speedScore = 0.45;
  }

  const weighted =
    responseRate * 25 +
    speedScore * 20 +
    stockAccuracy * 25 +
    fulfilmentRate * 20 +
    (1 - cancellationRate) * 10;

  return {
    score: Math.round(weighted),
    hasEnoughData: input.respondedCount > 0,
    responseRatePct: Math.round(responseRate * 100),
    fulfilmentRatePct: input.reservedCount > 0 ? Math.round(fulfilmentRate * 100) : null,
    stockAccuracyPct: input.confirmedStockCount > 0 ? Math.round(stockAccuracy * 100) : null,
    cancellationRatePct: input.reservedCount > 0 ? Math.round(cancellationRate * 100) : null,
    avgResponseMinutes: input.avgResponseMinutes,
  };
}

export function computeDowntimeCostEstimate(
  hourlyLoss: number,
  downtimeHours: number,
): { estimatedCost: number; isEstimate: true } {
  const safeHourly = Number.isFinite(hourlyLoss) && hourlyLoss > 0 ? hourlyLoss : 0;
  const safeHours = Number.isFinite(downtimeHours) && downtimeHours > 0 ? downtimeHours : 0;
  return {
    estimatedCost: Math.round(safeHourly * safeHours * 100) / 100,
    isEstimate: true,
  };
}

export function computeBuyerCorrectedFields(
  extracted: Partial<StructuredSpecs> | null,
  approved: StructuredSpecs,
): string[] {
  if (!extracted) return [];
  const keys: (keyof StructuredSpecs)[] = [
    'partName',
    'manufacturer',
    'model',
    'partNumber',
    'quantity',
    'dimensions',
    'material',
    'voltagePower',
    'otherSpecs',
  ];
  const changed: string[] = [];
  for (const key of keys) {
    const extVal = String(extracted[key] ?? '').trim();
    const appVal = String(approved[key] ?? '').trim();
    if (extVal !== appVal) {
      changed.push(key);
    }
  }
  return changed;
}

export function validateOfferSubmission(params: {
  availabilityStatus: string;
  confirmedPartDetails: string;
  availableQuantity: number;
  unitPrice: number;
  pickupLocation: string;
  estimatedEtaMinutes: number;
}): { valid: true; totalPrice: number } | { valid: false; error: string } {
  if (params.availabilityStatus !== 'confirmed_available') {
    return {
      valid: false,
      error: 'Availability must be confirmed before submitting an offer.',
    };
  }
  if (!params.confirmedPartDetails.trim()) {
    return { valid: false, error: 'Confirmed part details are required.' };
  }
  if (!Number.isInteger(params.availableQuantity) || params.availableQuantity <= 0) {
    return { valid: false, error: 'Available quantity must be a positive whole number.' };
  }
  if (!Number.isFinite(params.unitPrice) || params.unitPrice <= 0) {
    return { valid: false, error: 'Unit price must be greater than zero.' };
  }
  if (!params.pickupLocation.trim()) {
    return { valid: false, error: 'Pickup location is required.' };
  }
  if (!Number.isFinite(params.estimatedEtaMinutes) || params.estimatedEtaMinutes <= 0) {
    return { valid: false, error: 'Estimated pickup/delivery time must be positive.' };
  }
  return {
    valid: true,
    totalPrice: Math.round(params.availableQuantity * params.unitPrice * 100) / 100,
  };
}

export function validateVoiceDuration(durationSeconds: number): boolean {
  return Number.isFinite(durationSeconds) && durationSeconds >= 1 && durationSeconds <= 60;
}

export function buildIndiaMartFallbackUrl(spec: {
  partNumber?: string;
  manufacturer?: string;
  partName?: string;
}): string {
  const parts = [spec.manufacturer, spec.partNumber, spec.partName]
    .map((s) => (s ?? '').trim())
    .filter(Boolean);
  const query = parts.join(' ').slice(0, 120);
  return `https://dir.indiamart.com/search.mp?ss=${encodeURIComponent(query)}`;
}

function sha256Hex(input: string): string {
  const bytes = new TextEncoder().encode(input);
  const K = new Uint32Array([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ]);
  const H = new Uint32Array([
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
    0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
  ]);

  const bitLen = bytes.length * 8;
  const paddedLen = Math.ceil((bytes.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(bytes);
  padded[bytes.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);

  const W = new Uint32Array(64);
  const rotr = (x: number, n: number) => (x >>> n) | (x << (32 - n));

  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i++) {
      W[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(W[i - 15], 7) ^ rotr(W[i - 15], 18) ^ (W[i - 15] >>> 3);
      const s1 = rotr(W[i - 2], 17) ^ rotr(W[i - 2], 19) ^ (W[i - 2] >>> 10);
      W[i] = (W[i - 16] + s0 + W[i - 7] + s1) >>> 0;
    }

    let [a, b, c, d, e, f, g, h] = H;
    for (let i = 0; i < 64; i++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + K[i] + W[i]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    H[0] = (H[0] + a) >>> 0;
    H[1] = (H[1] + b) >>> 0;
    H[2] = (H[2] + c) >>> 0;
    H[3] = (H[3] + d) >>> 0;
    H[4] = (H[4] + e) >>> 0;
    H[5] = (H[5] + f) >>> 0;
    H[6] = (H[6] + g) >>> 0;
    H[7] = (H[7] + h) >>> 0;
  }

  return Array.from(H)
    .map((word) => word.toString(16).padStart(8, '0'))
    .join('');
}

export function hashVerificationSecret(secret: string): string {
  return sha256Hex(secret);
}

export function verifyGatePassSecret(providedSecret: string, expectedHash: string): boolean {
  const actualHash = hashVerificationSecret(providedSecret);
  if (actualHash.length !== expectedHash.length) return false;
  let diff = 0;
  for (let i = 0; i < actualHash.length; i++) {
    diff |= actualHash.charCodeAt(i) ^ expectedHash.charCodeAt(i);
  }
  return diff === 0;
}

export function evaluateGatePassVerification(params: {
  passCode: string;
  providedCode: string;
  providedSecret: string;
  expectedSecretHash: string;
  status: string;
  buyerAgreed: boolean;
  supplierAgreed: boolean;
  validUntil: Date;
  now?: Date;
}): { ok: true } | { ok: false; reason: string } {
  if (params.passCode.trim().toUpperCase() !== params.providedCode.trim().toUpperCase()) {
    return { ok: false, reason: 'Gate pass code does not match.' };
  }
  if (!verifyGatePassSecret(params.providedSecret.trim(), params.expectedSecretHash)) {
    return { ok: false, reason: 'Invalid verification token.' };
  }
  if (!params.buyerAgreed || !params.supplierAgreed) {
    return { ok: false, reason: 'Both buyer and supplier must confirm collection agreement.' };
  }
  if (params.status === 'verified_collected') {
    return { ok: false, reason: 'Gate pass has already been verified and collected.' };
  }
  if (params.status !== 'active') {
    return { ok: false, reason: `Gate pass is ${params.status} and cannot be used.` };
  }
  const now = params.now ?? new Date();
  if (params.validUntil.getTime() < now.getTime()) {
    return { ok: false, reason: 'Gate pass validity window has expired.' };
  }
  return { ok: true };
}

export const TECH_IMAGE_MAX_BYTES = 4 * 1024 * 1024;
export const TECH_ALLOWED_IMAGE_MIMES = ['image/jpeg', 'image/png', 'image/webp'] as const;

export function isRequestEligibleForTechnician(params: {
  requestStatus: string;
  expiresAtIso: string;
  offers: { status: string }[];
  existingTechRequests?: { status: string }[];
  nowMs?: number;
}): { eligible: boolean; hasActiveTechRequest: boolean; isExpiredNoOffers: boolean } {
  const nowMs = params.nowMs ?? Date.now();
  const closedNonExpiredStatuses = new Set([
    'reserved',
    'fulfilled',
    'cancelled',
    'reservation_pending',
  ]);
  const hasActiveTechRequest = (params.existingTechRequests ?? []).some(
    (tr) => tr.status === 'open' || tr.status === 'accepted',
  );
  if (closedNonExpiredStatuses.has(params.requestStatus)) {
    return { eligible: false, hasActiveTechRequest, isExpiredNoOffers: false };
  }

  const confirmedOfferStatuses = new Set(['active', 'selected', 'reserved']);
  const hasConfirmedOffer = params.offers.some((o) => confirmedOfferStatuses.has(o.status));
  const expiresAtMs = new Date(params.expiresAtIso).getTime();
  const expired =
    params.requestStatus === 'expired' || (Number.isFinite(expiresAtMs) && expiresAtMs <= nowMs);
  const isExpiredNoOffers = expired && !hasConfirmedOffer;

  return {
    eligible: isExpiredNoOffers && !hasActiveTechRequest,
    hasActiveTechRequest,
    isExpiredNoOffers,
  };
}

export function validateTechnicianImageBase64(params: {
  mimeType?: string | null;
  base64Data?: string | null;
  maxBytes?: number;
}):
  | { ok: true; hasImage: false }
  | { ok: true; hasImage: true; mimeType: string; cleanBase64: string; byteLength: number }
  | { ok: false; status: 400 | 413; error: string } {
  const rawMime = (params.mimeType ?? '').trim().toLowerCase();
  const rawData = (params.base64Data ?? '').trim();

  if (!rawMime && !rawData) {
    return { ok: true, hasImage: false };
  }
  if (!rawMime || !rawData) {
    return {
      ok: false,
      status: 400,
      error: 'Both image MIME type and Base64 data are required when uploading an image.',
    };
  }
  if (!(TECH_ALLOWED_IMAGE_MIMES as readonly string[]).includes(rawMime)) {
    return {
      ok: false,
      status: 400,
      error: 'Only JPEG, PNG, and WEBP images are allowed.',
    };
  }

  const stripped = rawData.replace(/^data:[^;]+;base64,/i, '').replace(/\s+/g, '');
  if (!stripped || stripped.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(stripped)) {
    return {
      ok: false,
      status: 400,
      error: 'Invalid Base64 image data.',
    };
  }

  const padding = stripped.endsWith('==') ? 2 : stripped.endsWith('=') ? 1 : 0;
  const byteLength = Math.floor((stripped.length * 3) / 4) - padding;
  const limit = params.maxBytes ?? TECH_IMAGE_MAX_BYTES;
  if (byteLength <= 0) {
    return { ok: false, status: 400, error: 'Image payload is empty.' };
  }
  if (byteLength > limit) {
    return {
      ok: false,
      status: 413,
      error: `Image exceeds the ${Math.round(limit / (1024 * 1024))} MB size limit.`,
    };
  }

  return {
    ok: true,
    hasImage: true,
    mimeType: rawMime,
    cleanBase64: stripped,
    byteLength,
  };
}

export function validateTechnicianAcceptInput(params: {
  etaMinutes: unknown;
  phone?: unknown;
  note?: unknown;
}):
  | { ok: true; etaMinutes: number; phone: string | null; note: string | null }
  | { ok: false; error: string } {
  const eta = Number(params.etaMinutes);
  if (!Number.isInteger(eta) || eta < 1 || eta > 1440) {
    return { ok: false, error: 'ETA must be a whole number between 1 and 1440 minutes.' };
  }
  const phoneStr = typeof params.phone === 'string' ? params.phone.trim() : '';
  if (phoneStr.length > 30) {
    return { ok: false, error: 'Phone number must be 30 characters or fewer.' };
  }
  const noteStr = typeof params.note === 'string' ? params.note.trim() : '';
  if (noteStr.length > 500) {
    return { ok: false, error: 'Arrival note must be 500 characters or fewer.' };
  }
  return {
    ok: true,
    etaMinutes: eta,
    phone: phoneStr || null,
    note: noteStr || null,
  };
}

export function shouldTransitionToAllRejected(params: {
  activeEligibleTechnicianCount: number;
  rejectionCount: number;
}): boolean {
  return (
    params.activeEligibleTechnicianCount > 0 &&
    params.rejectionCount >= params.activeEligibleTechnicianCount
  );
}

