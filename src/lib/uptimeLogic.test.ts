import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildIndiaMartFallbackUrl,
  computeBuyerCorrectedFields,
  computeDowntimeCostEstimate,
  computeSupplierTrustScore,
  evaluateGatePassVerification,
  hashVerificationSecret,
  haversineDistanceKm,
  isRequestEligibleForTechnician,
  rankAndFilterSuppliers,
  shouldTransitionToAllRejected,
  TECH_IMAGE_MAX_BYTES,
  validateOfferSubmission,
  validateTechnicianAcceptInput,
  validateTechnicianImageBase64,
  validateVoiceDuration,
} from './uptimeLogic';

test('haversineDistanceKm calculates realistic distance between industrial hubs', () => {
  const dist = haversineDistanceKm(18.6298, 73.7997, 18.65, 73.84); // Pimpri to Bhosari (~4.8 km)
  assert.ok(dist > 3 && dist < 7, `Expected ~4.8km, got ${dist}`);
});

test('progressive supplier matching filters by radius, category/keywords, and assigns waves 1 and 2', () => {
  const matches = rankAndFilterSuppliers({
    buyerLat: 18.6298,
    buyerLng: 73.7997,
    searchRadiusKm: 20,
    categoryId: 1,
    specs: {
      partName: 'Deep Groove Ball Bearing',
      manufacturer: 'SKF',
      partNumber: '6205-2RS',
      model: '6205',
      otherSpecs: '25x52x15mm',
    },
    suppliers: [
      {
        id: 101,
        businessName: 'Chakan Bearing Co',
        latitude: 18.7606,
        longitude: 73.8636, // ~16km
        categoryIds: [1],
        generalPartsText: 'SKF FAG bearings 6205-2RS 6206',
        maxAlertRadiusKm: 25,
        notifyInApp: true,
        trustScore: 92,
      },
      {
        id: 102,
        businessName: 'Pimpri Industrial Bearings',
        latitude: 18.635,
        longitude: 73.805, // ~0.8km
        categoryIds: [1],
        generalPartsText: 'SKF 6205-2RS industrial bearings',
        maxAlertRadiusKm: 15,
        notifyInApp: true,
        trustScore: 95,
      },
      {
        id: 103,
        businessName: 'Bhosari Switchgear',
        latitude: 18.64,
        longitude: 73.83,
        categoryIds: [2],
        generalPartsText: 'Schneider contactors relays MCCB',
        maxAlertRadiusKm: 20,
        notifyInApp: true,
        trustScore: 90,
      },
      {
        id: 104,
        businessName: 'Far Away Bearings',
        latitude: 19.076,
        longitude: 72.8777, // Mumbai ~110km
        categoryIds: [1],
        generalPartsText: 'SKF 6205-2RS',
        maxAlertRadiusKm: 50,
        notifyInApp: true,
        trustScore: 98,
      },
      {
        id: 105,
        businessName: 'Midway Bearings A',
        latitude: 18.65,
        longitude: 73.82,
        categoryIds: [1],
        generalPartsText: 'SKF NTN bearings',
        maxAlertRadiusKm: 20,
        notifyInApp: true,
        trustScore: 80,
      },
      {
        id: 106,
        businessName: 'Midway Bearings B',
        latitude: 18.67,
        longitude: 73.83,
        categoryIds: [1],
        generalPartsText: 'Bearings and seals',
        maxAlertRadiusKm: 25,
        notifyInApp: true,
        trustScore: null,
      },
    ],
  });

  // 103 (wrong category/keywords) and 104 (outside 20km radius) must be excluded
  assert.equal(matches.length, 4);
  assert.equal(matches[0].supplierId, 102);
  assert.equal(matches[0].waveNumber, 1);
  assert.equal(matches[3].waveNumber, 2);
});

test('unavailable suppliers cannot submit confirmed offers', () => {
  const rejected = validateOfferSubmission({
    availabilityStatus: 'declined',
    confirmedPartDetails: 'SKF 6205-2RS',
    availableQuantity: 4,
    unitPrice: 450,
    pickupLocation: 'Pimpri MIDC',
    estimatedEtaMinutes: 25,
  });
  assert.equal(rejected.valid, false);

  const accepted = validateOfferSubmission({
    availabilityStatus: 'confirmed_available',
    confirmedPartDetails: 'SKF 6205-2RS',
    availableQuantity: 4,
    unitPrice: 450,
    pickupLocation: 'Pimpri MIDC',
    estimatedEtaMinutes: 25,
  });
  assert.equal(accepted.valid, true);
  if (accepted.valid) {
    assert.equal(accepted.totalPrice, 1800);
  }
});

test('computeBuyerCorrectedFields tracks human overrides separately from AI extraction', () => {
  const corrected = computeBuyerCorrectedFields(
    {
      partName: 'Ball Bearing',
      manufacturer: 'SKF',
      model: '6206',
      partNumber: '6206',
      quantity: 2,
      dimensions: '25x52x15mm',
      material: 'Steel',
      voltagePower: '',
      otherSpecs: '',
    },
    {
      partName: 'Ball Bearing',
      manufacturer: 'SKF',
      model: '6205-2RS',
      partNumber: '6205-2RS',
      quantity: 4,
      dimensions: '25x52x15mm',
      material: 'Steel',
      voltagePower: '',
      otherSpecs: '',
    },
  );
  assert.deepEqual(corrected, ['model', 'partNumber', 'quantity']);
});

test('supplier trust score never fabricates score with zero delivered requests', () => {
  const unmeasured = computeSupplierTrustScore({
    deliveredCount: 0,
    respondedCount: 0,
    avgResponseMinutes: null,
    confirmedStockCount: 0,
    accurateStockCount: 0,
    reservedCount: 0,
    fulfilledCount: 0,
    cancelledAfterAcceptCount: 0,
  });
  assert.equal(unmeasured.score, null);
  assert.equal(unmeasured.hasEnoughData, false);

  const reliable = computeSupplierTrustScore({
    deliveredCount: 10,
    respondedCount: 9,
    avgResponseMinutes: 4,
    confirmedStockCount: 8,
    accurateStockCount: 8,
    reservedCount: 6,
    fulfilledCount: 6,
    cancelledAfterAcceptCount: 0,
  });
  assert.ok(reliable.score !== null && reliable.score >= 90);
});

test('downtime cost estimator and voice duration and IndiaMART fallback work accurately', () => {
  const est = computeDowntimeCostEstimate(45000, 3.5);
  assert.equal(est.estimatedCost, 157500);
  assert.equal(est.isEstimate, true);

  assert.equal(validateVoiceDuration(45), true);
  assert.equal(validateVoiceDuration(60), true);
  assert.equal(validateVoiceDuration(61), false);
  assert.equal(validateVoiceDuration(0), false);

  const url = buildIndiaMartFallbackUrl({
    manufacturer: 'SKF',
    partNumber: '6205-2RS',
    partName: 'Bearing',
  });
  assert.equal(url, 'https://dir.indiamart.com/search.mp?ss=SKF%206205-2RS%20Bearing');
});

test('QR digital gate pass server verification enforces code, secret, dual agreement, status, and expiry', () => {
  const secret = 'tok_abc123secure';
  const hash = hashVerificationSecret(secret);
  const future = new Date(Date.now() + 60 * 60 * 1000);
  const past = new Date(Date.now() - 60 * 1000);

  const valid = evaluateGatePassVerification({
    passCode: 'GP-2026-001',
    providedCode: 'gp-2026-001',
    providedSecret: secret,
    expectedSecretHash: hash,
    status: 'active',
    buyerAgreed: true,
    supplierAgreed: true,
    validUntil: future,
  });
  assert.equal(valid.ok, true);

  const wrongSecret = evaluateGatePassVerification({
    passCode: 'GP-2026-001',
    providedCode: 'GP-2026-001',
    providedSecret: 'wrong',
    expectedSecretHash: hash,
    status: 'active',
    buyerAgreed: true,
    supplierAgreed: true,
    validUntil: future,
  });
  assert.equal(wrongSecret.ok, false);

  const expired = evaluateGatePassVerification({
    passCode: 'GP-2026-001',
    providedCode: 'GP-2026-001',
    providedSecret: secret,
    expectedSecretHash: hash,
    status: 'active',
    buyerAgreed: true,
    supplierAgreed: true,
    validUntil: past,
  });
  assert.equal(expired.ok, false);
});

test('isRequestEligibleForTechnician allows only expired requests with zero confirmed offers and no active tech request', () => {
  const past = new Date(Date.now() - 5 * 60_000).toISOString();
  const future = new Date(Date.now() + 30 * 60_000).toISOString();

  assert.equal(
    isRequestEligibleForTechnician({
      requestStatus: 'searching',
      expiresAtIso: past,
      offers: [],
    }).eligible,
    true,
  );
  assert.equal(
    isRequestEligibleForTechnician({
      requestStatus: 'expired',
      expiresAtIso: past,
      offers: [],
      existingTechRequests: [{ status: 'all_rejected' }],
    }).eligible,
    true,
  );
  assert.equal(
    isRequestEligibleForTechnician({
      requestStatus: 'searching',
      expiresAtIso: future,
      offers: [],
    }).eligible,
    false,
  );
  assert.equal(
    isRequestEligibleForTechnician({
      requestStatus: 'expired',
      expiresAtIso: past,
      offers: [{ status: 'active' }],
    }).eligible,
    false,
  );
  assert.equal(
    isRequestEligibleForTechnician({
      requestStatus: 'expired',
      expiresAtIso: past,
      offers: [],
      existingTechRequests: [{ status: 'open' }],
    }).eligible,
    false,
  );
  assert.equal(
    isRequestEligibleForTechnician({
      requestStatus: 'reserved',
      expiresAtIso: past,
      offers: [],
    }).eligible,
    false,
  );
});

test('validateTechnicianImageBase64 enforces MIME allowlist, valid Base64, and decoded 4 MB limit', () => {
  assert.deepEqual(validateTechnicianImageBase64({}), { ok: true, hasImage: false });

  const badMime = validateTechnicianImageBase64({
    mimeType: 'image/svg+xml',
    base64Data: 'AAAA',
  });
  assert.equal(badMime.ok, false);
  if (!badMime.ok) assert.equal(badMime.status, 400);

  const badBase64 = validateTechnicianImageBase64({
    mimeType: 'image/png',
    base64Data: 'not-valid-base64!!!',
  });
  assert.equal(badBase64.ok, false);
  if (!badBase64.ok) assert.equal(badBase64.status, 400);

  const tinyValid = validateTechnicianImageBase64({
    mimeType: 'image/jpeg',
    base64Data: 'data:image/jpeg;base64,/9j/4AAQ',
  });
  assert.equal(tinyValid.ok, true);
  if (tinyValid.ok && tinyValid.hasImage) {
    assert.equal(tinyValid.byteLength, 6);
  }

  // Exact boundary test with small maxBytes
  const tooLarge = validateTechnicianImageBase64({
    mimeType: 'image/png',
    base64Data: 'AQIDBAU=', // 5 decoded bytes
    maxBytes: 4,
  });
  assert.equal(tooLarge.ok, false);
  if (!tooLarge.ok) assert.equal(tooLarge.status, 413);

  // Confirm 4 MB constant
  assert.equal(TECH_IMAGE_MAX_BYTES, 4 * 1024 * 1024);
});

test('validateTechnicianAcceptInput validates ETA bounds and optional phone/note', () => {
  assert.equal(validateTechnicianAcceptInput({ etaMinutes: 0 }).ok, false);
  assert.equal(validateTechnicianAcceptInput({ etaMinutes: 45.5 }).ok, false);
  assert.equal(validateTechnicianAcceptInput({ etaMinutes: 2000 }).ok, false);

  const ok = validateTechnicianAcceptInput({
    etaMinutes: 45,
    phone: ' +91 98220 12345 ',
    note: ' Carrying bearing puller ',
  });
  assert.deepEqual(ok, {
    ok: true,
    etaMinutes: 45,
    phone: '+91 98220 12345',
    note: 'Carrying bearing puller',
  });
});

test('shouldTransitionToAllRejected transitions only when all active eligible technicians declined', () => {
  assert.equal(
    shouldTransitionToAllRejected({ activeEligibleTechnicianCount: 0, rejectionCount: 0 }),
    false,
  );
  assert.equal(
    shouldTransitionToAllRejected({ activeEligibleTechnicianCount: 2, rejectionCount: 1 }),
    false,
  );
  assert.equal(
    shouldTransitionToAllRejected({ activeEligibleTechnicianCount: 2, rejectionCount: 2 }),
    true,
  );
});

