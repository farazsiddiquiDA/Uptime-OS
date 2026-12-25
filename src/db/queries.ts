import crypto from 'node:crypto';
import { and, desc, eq, inArray, sql } from 'drizzle-orm';
import { db } from './index.ts';
import {
  approvedSpecifications,
  auditLogs,
  buyerProfiles,
  conversations,
  extractedSpecifications,
  gatePasses,
  messages,
  offers,
  requestImages,
  requests,
  reservations,
  sparePartCategories,
  supplierCategories,
  supplierNotifications,
  supplierProfiles,
  supplierResponses,
  technicianProfiles,
  technicianRequestRejections,
  technicianRequests,
  transactions,
  users,
  voiceAttachments,
} from './schema.ts';
import {
  computeBuyerCorrectedFields,
  computeSupplierTrustScore,
  evaluateGatePassVerification,
  hashVerificationSecret,
  isRequestEligibleForTechnician,
  rankAndFilterSuppliers,
  shouldTransitionToAllRejected,
  type StructuredSpecs,
  validateOfferSubmission,
  validateTechnicianAcceptInput,
  validateTechnicianImageBase64,
  validateVoiceDuration,
} from '../lib/uptimeLogic.ts';

const INITIAL_ADMIN_EMAIL = 'faraz.ammar2012@gmail.com';
const GATE_PASS_SERVER_SECRET =
  process.env['GATE_PASS_SECRET'] || crypto.randomBytes(32).toString('hex');

const DEFAULT_CATEGORIES = [
  {
    name: 'Bearings & Power Transmission',
    slug: 'bearings-power-transmission',
    description: 'Ball bearings, roller bearings, pillow blocks, couplings, belts, pulleys',
  },
  {
    name: 'Electrical & Switchgear',
    slug: 'electrical-switchgear',
    description: 'Contactors, relays, MCCBs, fuses, VFDs, industrial starters, terminal blocks',
  },
  {
    name: 'Pneumatics & Hydraulics',
    slug: 'pneumatics-hydraulics',
    description: 'Solenoid valves, cylinders, FRL units, hydraulic hoses, fittings, manifolds',
  },
  {
    name: 'Seals, Gaskets & O-Rings',
    slug: 'seals-gaskets-orings',
    description: 'Oil seals, mechanical shaft seals, Viton/NBR O-rings, flange gaskets',
  },
  {
    name: 'Motors, Pumps & Valves',
    slug: 'motors-pumps-valves',
    description: 'Induction motors, centrifugal pumps, gear pumps, ball/gate/check valves',
  },
  {
    name: 'Sensors, PLC & Automation',
    slug: 'sensors-plc-automation',
    description: 'Proximity sensors, encoders, limit switches, PLC I/O modules, HMIs',
  },
  {
    name: 'Fasteners, Belting & Conveyors',
    slug: 'fasteners-belting-conveyors',
    description: 'High-tensile bolts, conveyor rollers, timing belts, chains, sprockets',
  },
];

function wrapDbError(context: string, error: unknown): never {
  console.error(`[DB Error] ${context}:`, error);
  throw new Error('Database operation failed. Please try again later.', { cause: error });
}

export function deriveGatePassToken(passCode: string, reservationId: number): string {
  return crypto
    .createHmac('sha256', GATE_PASS_SERVER_SECRET)
    .update(`${passCode}:${reservationId}`)
    .digest('hex')
    .slice(0, 24);
}

export async function ensureSeedCategories() {
  try {
    const existing = await db.select().from(sparePartCategories);
    if (existing.length === 0) {
      await db
        .insert(sparePartCategories)
        .values(DEFAULT_CATEGORIES)
        .onConflictDoNothing();
      return await db.select().from(sparePartCategories);
    }
    return existing;
  } catch (error) {
    wrapDbError('ensureSeedCategories', error);
  }
}

export async function logAuditEvent(params: {
  actorUserId?: number | null;
  actorRole?: string | null;
  action: string;
  entityType: string;
  entityId?: string | number | null;
  details?: Record<string, unknown>;
}) {
  try {
    await db.insert(auditLogs).values({
      actorUserId: params.actorUserId ?? null,
      actorRole: params.actorRole ?? null,
      action: params.action,
      entityType: params.entityType,
      entityId: params.entityId !== undefined && params.entityId !== null ? String(params.entityId) : null,
      detailsJson: JSON.stringify(params.details ?? {}),
    });
  } catch (error) {
    console.error('[Audit Log Error]:', error);
  }
}

export async function getOrCreateUser(uid: string, email: string, displayName = '') {
  try {
    const isInitialAdmin = email.trim().toLowerCase() === INITIAL_ADMIN_EMAIL;
    const result = await db
      .insert(users)
      .values({
        uid,
        email,
        displayName,
        role: isInitialAdmin ? 'admin' : 'buyer',
        status: 'active',
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email,
          displayName: displayName || undefined,
          updatedAt: new Date(),
        },
      })
      .returning();
    return result[0];
  } catch (error) {
    wrapDbError('getOrCreateUser', error);
  }
}

export async function getUserFullState(userId: number) {
  try {
    const [user] = await db.select().from(users).where(eq(users.id, userId));
    if (!user) return null;

    const [buyerProfile] = await db
      .select()
      .from(buyerProfiles)
      .where(eq(buyerProfiles.userId, userId));

    const [supplierProfile] = await db
      .select()
      .from(supplierProfiles)
      .where(eq(supplierProfiles.userId, userId));

    let supplierCategoryIds: number[] = [];
    if (supplierProfile) {
      const catRows = await db
        .select()
        .from(supplierCategories)
        .where(eq(supplierCategories.supplierId, supplierProfile.id));
      supplierCategoryIds = catRows.map((c) => c.categoryId);
    }

    const [technicianProfile] = await db
      .select()
      .from(technicianProfiles)
      .where(eq(technicianProfiles.userId, userId));

    return {
      user,
      buyerProfile: buyerProfile ?? null,
      supplierProfile: supplierProfile
        ? { ...supplierProfile, categoryIds: supplierCategoryIds }
        : null,
      technicianProfile: technicianProfile ?? null,
    };
  } catch (error) {
    wrapDbError('getUserFullState', error);
  }
}

export async function upsertBuyerProfile(
  userId: number,
  input: {
    companyName: string;
    plantLocation: string;
    city: string;
    latitude: number;
    longitude: number;
    contactPerson: string;
    hourlyDowntimeCostInr?: number;
  },
) {
  try {
    const [currentUser] = await db.select().from(users).where(eq(users.id, userId));
    if (currentUser && currentUser.role !== 'admin') {
      await db
        .update(users)
        .set({ role: 'buyer', updatedAt: new Date() })
        .where(eq(users.id, userId));
    }

    const [profile] = await db
      .insert(buyerProfiles)
      .values({
        userId,
        companyName: input.companyName.trim(),
        plantLocation: input.plantLocation.trim(),
        city: input.city.trim(),
        latitude: input.latitude,
        longitude: input.longitude,
        contactPerson: input.contactPerson.trim(),
        hourlyDowntimeCostInr: input.hourlyDowntimeCostInr ?? 25000,
      })
      .onConflictDoUpdate({
        target: buyerProfiles.userId,
        set: {
          companyName: input.companyName.trim(),
          plantLocation: input.plantLocation.trim(),
          city: input.city.trim(),
          latitude: input.latitude,
          longitude: input.longitude,
          contactPerson: input.contactPerson.trim(),
          hourlyDowntimeCostInr: input.hourlyDowntimeCostInr ?? 25000,
        },
      })
      .returning();

    await logAuditEvent({
      actorUserId: userId,
      actorRole: 'buyer',
      action: 'BUYER_PROFILE_SAVED',
      entityType: 'buyer_profile',
      entityId: profile.id,
    });

    return profile;
  } catch (error) {
    wrapDbError('upsertBuyerProfile', error);
  }
}

export async function upsertSupplierProfile(
  userId: number,
  input: {
    businessName: string;
    businessType: string;
    address: string;
    city: string;
    latitude: number;
    longitude: number;
    generalPartsText: string;
    categoryIds: number[];
    notifyInApp: boolean;
    notifyHighUrgencyOnly: boolean;
    maxAlertRadiusKm: number;
  },
) {
  try {
    const [currentUser] = await db.select().from(users).where(eq(users.id, userId));
    if (currentUser && currentUser.role !== 'admin') {
      await db
        .update(users)
        .set({ role: 'supplier', updatedAt: new Date() })
        .where(eq(users.id, userId));
    }

    const [profile] = await db
      .insert(supplierProfiles)
      .values({
        userId,
        businessName: input.businessName.trim(),
        businessType: input.businessType.trim(),
        address: input.address.trim(),
        city: input.city.trim(),
        latitude: input.latitude,
        longitude: input.longitude,
        generalPartsText: input.generalPartsText.trim(),
        notifyInApp: input.notifyInApp,
        notifyHighUrgencyOnly: input.notifyHighUrgencyOnly,
        maxAlertRadiusKm: input.maxAlertRadiusKm,
      })
      .onConflictDoUpdate({
        target: supplierProfiles.userId,
        set: {
          businessName: input.businessName.trim(),
          businessType: input.businessType.trim(),
          address: input.address.trim(),
          city: input.city.trim(),
          latitude: input.latitude,
          longitude: input.longitude,
          generalPartsText: input.generalPartsText.trim(),
          notifyInApp: input.notifyInApp,
          notifyHighUrgencyOnly: input.notifyHighUrgencyOnly,
          maxAlertRadiusKm: input.maxAlertRadiusKm,
        },
      })
      .returning();

    await db.delete(supplierCategories).where(eq(supplierCategories.supplierId, profile.id));
    if (input.categoryIds.length > 0) {
      await db
        .insert(supplierCategories)
        .values(
          input.categoryIds.map((categoryId) => ({
            supplierId: profile.id,
            categoryId,
          })),
        )
        .onConflictDoNothing();
    }

    await logAuditEvent({
      actorUserId: userId,
      actorRole: 'supplier',
      action: 'SUPPLIER_PROFILE_SAVED',
      entityType: 'supplier_profile',
      entityId: profile.id,
    });

    return { ...profile, categoryIds: input.categoryIds };
  } catch (error) {
    wrapDbError('upsertSupplierProfile', error);
  }
}

export async function getTrustScoreForSupplier(supplierProfileId: number) {
  try {
    const notifs = await db
      .select()
      .from(supplierNotifications)
      .where(eq(supplierNotifications.supplierProfileId, supplierProfileId));

    const delivered = notifs.filter((n) => n.deliveredAt !== null || n.viewedAt !== null || n.respondedAt !== null);
    const responded = notifs.filter((n) => n.respondedAt !== null);

    let avgResponseMinutes: number | null = null;
    const responseDurations = responded
      .filter((n) => n.respondedAt && n.notifiedAt)
      .map((n) => (n.respondedAt!.getTime() - n.notifiedAt.getTime()) / 60000);
    if (responseDurations.length > 0) {
      avgResponseMinutes =
        Math.round(
          (responseDurations.reduce((acc, v) => acc + v, 0) / responseDurations.length) * 10,
        ) / 10;
    }

    const resps = await db
      .select()
      .from(supplierResponses)
      .where(eq(supplierResponses.supplierProfileId, supplierProfileId));
    const confirmedStock = resps.filter((r) => r.availabilityStatus === 'confirmed_available');

    const resv = await db
      .select()
      .from(reservations)
      .where(eq(reservations.supplierProfileId, supplierProfileId));

    const failedReservations = resv.filter((r) => r.status === 'failed').length;
    const fulfilledReservations = resv.filter((r) => r.status === 'fulfilled').length;
    const cancelledAfterAccept = resv.filter((r) => r.status === 'cancelled').length;

    return computeSupplierTrustScore({
      deliveredCount: delivered.length,
      respondedCount: responded.length,
      avgResponseMinutes,
      confirmedStockCount: confirmedStock.length,
      accurateStockCount: Math.max(0, confirmedStock.length - failedReservations),
      reservedCount: resv.length,
      fulfilledCount: fulfilledReservations,
      cancelledAfterAcceptCount: cancelledAfterAccept,
    });
  } catch (error) {
    wrapDbError('getTrustScoreForSupplier', error);
  }
}

export async function createBuyerRequest(params: {
  buyerUserId: number;
  categoryId: number | null;
  entryMode: 'parchi_scan' | 'manual';
  searchRadiusKm: number;
  deadlineMinutes: number;
  hourlyDowntimeCost: number | null;
  estimatedDowntimeHours: number | null;
  buyerLat: number;
  buyerLng: number;
  buyerLocationLabel: string;
  image?: {
    mimeType: string;
    imageDataBase64: string;
    rotationDeg: number;
    cropRectJson?: string | null;
  } | null;
  extractedSpecs?: (Partial<StructuredSpecs> & {
    uncertainFields?: string[];
    confidenceNotes?: string;
    rawModel?: string;
  }) | null;
  approvedSpecs: StructuredSpecs;
}) {
  try {
    const requestCode = `REQ-${new Date().getFullYear()}-${String(Math.floor(1000 + Math.random() * 9000))}`;
    const expiresAt = new Date(Date.now() + params.deadlineMinutes * 60 * 1000);

    const correctedFields = computeBuyerCorrectedFields(
      params.extractedSpecs ?? null,
      params.approvedSpecs,
    );

    const [created] = await db
      .insert(requests)
      .values({
        requestCode,
        buyerId: params.buyerUserId,
        categoryId: params.categoryId,
        status: 'searching',
        entryMode: params.entryMode,
        searchRadiusKm: params.searchRadiusKm,
        deadlineMinutes: params.deadlineMinutes,
        expiresAt,
        hourlyDowntimeCost: params.hourlyDowntimeCost,
        estimatedDowntimeHours: params.estimatedDowntimeHours,
        buyerLat: params.buyerLat,
        buyerLng: params.buyerLng,
        buyerLocationLabel: params.buyerLocationLabel,
        waveNumber: 1,
      })
      .returning();

    if (params.image) {
      await db.insert(requestImages).values({
        requestId: created.id,
        mimeType: params.image.mimeType,
        imageDataBase64: params.image.imageDataBase64,
        rotationDeg: params.image.rotationDeg ?? 0,
        cropRectJson: params.image.cropRectJson ?? null,
      });
    }

    if (params.extractedSpecs) {
      await db.insert(extractedSpecifications).values({
        requestId: created.id,
        partName: params.extractedSpecs.partName ?? '',
        manufacturer: params.extractedSpecs.manufacturer ?? '',
        model: params.extractedSpecs.model ?? '',
        partNumber: params.extractedSpecs.partNumber ?? '',
        quantity: params.extractedSpecs.quantity ?? 1,
        dimensions: params.extractedSpecs.dimensions ?? '',
        material: params.extractedSpecs.material ?? '',
        voltagePower: params.extractedSpecs.voltagePower ?? '',
        otherSpecs: params.extractedSpecs.otherSpecs ?? '',
        uncertainFieldsJson: JSON.stringify(params.extractedSpecs.uncertainFields ?? []),
        confidenceNotes: params.extractedSpecs.confidenceNotes ?? '',
        rawModel: params.extractedSpecs.rawModel ?? 'gemini-4-hydrogen',
      });
    }

    await db.insert(approvedSpecifications).values({
      requestId: created.id,
      partName: params.approvedSpecs.partName.trim(),
      manufacturer: params.approvedSpecs.manufacturer.trim(),
      model: params.approvedSpecs.model.trim(),
      partNumber: params.approvedSpecs.partNumber.trim(),
      quantity: params.approvedSpecs.quantity,
      dimensions: params.approvedSpecs.dimensions.trim(),
      material: params.approvedSpecs.material.trim(),
      voltagePower: params.approvedSpecs.voltagePower.trim(),
      otherSpecs: params.approvedSpecs.otherSpecs.trim(),
      buyerCorrectedFieldsJson: JSON.stringify(correctedFields),
    });

    // Progressive Supplier Matching (Wave 1 notified immediately)
    const allSuppliers = await db
      .select({
        profile: supplierProfiles,
        userStatus: users.status,
      })
      .from(supplierProfiles)
      .innerJoin(users, eq(supplierProfiles.userId, users.id));

    const allLinks = await db.select().from(supplierCategories);
    const catMap = new Map<number, number[]>();
    for (const row of allLinks) {
      const list = catMap.get(row.supplierId) ?? [];
      list.push(row.categoryId);
      catMap.set(row.supplierId, list);
    }

    const candidates = await Promise.all(
      allSuppliers.map(async ({ profile, userStatus }) => {
        const trust = await getTrustScoreForSupplier(profile.id);
        return {
          id: profile.id,
          businessName: profile.businessName,
          latitude: profile.latitude,
          longitude: profile.longitude,
          categoryIds: catMap.get(profile.id) ?? [],
          generalPartsText: profile.generalPartsText,
          maxAlertRadiusKm: profile.maxAlertRadiusKm,
          notifyInApp: profile.notifyInApp,
          isSuspended: userStatus === 'suspended',
          trustScore: trust.score,
        };
      }),
    );

    const ranked = rankAndFilterSuppliers({
      buyerLat: params.buyerLat,
      buyerLng: params.buyerLng,
      searchRadiusKm: params.searchRadiusKm,
      categoryId: params.categoryId,
      specs: params.approvedSpecs,
      suppliers: candidates,
    });

    const wave1 = ranked.filter((r) => r.waveNumber === 1);
    const now = new Date();
    if (wave1.length > 0) {
      await db.insert(supplierNotifications).values(
        wave1.map((m) => ({
          requestId: created.id,
          supplierProfileId: m.supplierId,
          matchScore: m.matchScore,
          distanceKm: m.distanceKm,
          waveNumber: 1,
          status: 'delivered',
          notifiedAt: now,
          deliveredAt: now,
        })),
      );
    }

    await logAuditEvent({
      actorUserId: params.buyerUserId,
      actorRole: 'buyer',
      action: 'REQUEST_CREATED',
      entityType: 'request',
      entityId: created.id,
      details: {
        requestCode,
        wave1NotifiedCount: wave1.length,
        totalEligibleCount: ranked.length,
      },
    });

    return {
      request: created,
      notifiedWave1Count: wave1.length,
      totalEligibleCount: ranked.length,
    };
  } catch (error) {
    wrapDbError('createBuyerRequest', error);
  }
}

export async function expandMatchingWave2(requestId: number, buyerUserId: number) {
  try {
    const [reqRow] = await db.select().from(requests).where(eq(requests.id, requestId));
    if (!reqRow || reqRow.buyerId !== buyerUserId) {
      return null;
    }

    const [approved] = await db
      .select()
      .from(approvedSpecifications)
      .where(eq(approvedSpecifications.requestId, requestId));
    if (!approved) return null;

    const existingNotifs = await db
      .select()
      .from(supplierNotifications)
      .where(eq(supplierNotifications.requestId, requestId));
    const alreadyNotified = new Set(existingNotifs.map((n) => n.supplierProfileId));

    const allSuppliers = await db
      .select({ profile: supplierProfiles, userStatus: users.status })
      .from(supplierProfiles)
      .innerJoin(users, eq(supplierProfiles.userId, users.id));
    const allLinks = await db.select().from(supplierCategories);
    const catMap = new Map<number, number[]>();
    for (const row of allLinks) {
      const list = catMap.get(row.supplierId) ?? [];
      list.push(row.categoryId);
      catMap.set(row.supplierId, list);
    }

    const candidates = await Promise.all(
      allSuppliers.map(async ({ profile, userStatus }) => {
        const trust = await getTrustScoreForSupplier(profile.id);
        return {
          id: profile.id,
          businessName: profile.businessName,
          latitude: profile.latitude,
          longitude: profile.longitude,
          categoryIds: catMap.get(profile.id) ?? [],
          generalPartsText: profile.generalPartsText,
          maxAlertRadiusKm: profile.maxAlertRadiusKm,
          notifyInApp: profile.notifyInApp,
          isSuspended: userStatus === 'suspended',
          trustScore: trust.score,
        };
      }),
    );

    const ranked = rankAndFilterSuppliers({
      buyerLat: reqRow.buyerLat,
      buyerLng: reqRow.buyerLng,
      searchRadiusKm: reqRow.searchRadiusKm,
      categoryId: reqRow.categoryId,
      specs: {
        partName: approved.partName,
        manufacturer: approved.manufacturer ?? '',
        model: approved.model ?? '',
        partNumber: approved.partNumber ?? '',
        otherSpecs: approved.otherSpecs ?? '',
      },
      suppliers: candidates,
    });

    const newWave = ranked.filter((m) => !alreadyNotified.has(m.supplierId));
    const now = new Date();
    if (newWave.length > 0) {
      await db.insert(supplierNotifications).values(
        newWave.map((m) => ({
          requestId: reqRow.id,
          supplierProfileId: m.supplierId,
          matchScore: m.matchScore,
          distanceKm: m.distanceKm,
          waveNumber: 2,
          status: 'delivered',
          notifiedAt: now,
          deliveredAt: now,
        })),
      );
      await db
        .update(requests)
        .set({ waveNumber: 2, updatedAt: now })
        .where(eq(requests.id, requestId));
    }

    return { newlyNotified: newWave.length };
  } catch (error) {
    wrapDbError('expandMatchingWave2', error);
  }
}

export async function listBuyerRequests(buyerUserId: number) {
  try {
    const reqs = await db
      .select()
      .from(requests)
      .where(eq(requests.buyerId, buyerUserId))
      .orderBy(desc(requests.createdAt));

    return await hydrateRequests(reqs);
  } catch (error) {
    wrapDbError('listBuyerRequests', error);
  }
}

export async function listSupplierRequests(supplierProfileId: number) {
  try {
    const notifs = await db
      .select()
      .from(supplierNotifications)
      .where(eq(supplierNotifications.supplierProfileId, supplierProfileId))
      .orderBy(desc(supplierNotifications.notifiedAt));

    if (notifs.length === 0) return [];

    const reqIds = notifs.map((n) => n.requestId);
    const reqRows = await db.select().from(requests).where(inArray(requests.id, reqIds));
    const hydrated = await hydrateRequests(reqRows);

    const notifByReq = new Map(notifs.map((n) => [n.requestId, n]));
    return hydrated
      .map((item) => ({
        ...item,
        myNotification: notifByReq.get(item.request.id) ?? null,
      }))
      .sort((a, b) => b.request.createdAt.getTime() - a.request.createdAt.getTime());
  } catch (error) {
    wrapDbError('listSupplierRequests', error);
  }
}

async function hydrateRequests(reqRows: (typeof requests.$inferSelect)[]) {
  if (reqRows.length === 0) return [];
  const ids = reqRows.map((r) => r.id);

  const [
    approvedRows,
    extractedRows,
    imageRows,
    notifRows,
    respRows,
    offerRows,
    resvRows,
    passRows,
    convRows,
    catRows,
  ] = await Promise.all([
    db.select().from(approvedSpecifications).where(inArray(approvedSpecifications.requestId, ids)),
    db.select().from(extractedSpecifications).where(inArray(extractedSpecifications.requestId, ids)),
    db
      .select({
        id: requestImages.id,
        requestId: requestImages.requestId,
        mimeType: requestImages.mimeType,
        rotationDeg: requestImages.rotationDeg,
      })
      .from(requestImages)
      .where(inArray(requestImages.requestId, ids)),
    db
      .select({
        notif: supplierNotifications,
        supplier: supplierProfiles,
      })
      .from(supplierNotifications)
      .innerJoin(supplierProfiles, eq(supplierNotifications.supplierProfileId, supplierProfiles.id))
      .where(inArray(supplierNotifications.requestId, ids)),
    db.select().from(supplierResponses).where(inArray(supplierResponses.requestId, ids)),
    db
      .select({
        offer: offers,
        supplier: supplierProfiles,
      })
      .from(offers)
      .innerJoin(supplierProfiles, eq(offers.supplierProfileId, supplierProfiles.id))
      .where(inArray(offers.requestId, ids)),
    db.select().from(reservations).where(inArray(reservations.requestId, ids)),
    db.select().from(gatePasses).where(inArray(gatePasses.requestId, ids)),
    db.select().from(conversations).where(inArray(conversations.requestId, ids)),
    db.select().from(sparePartCategories),
  ]);

  const catMap = new Map(catRows.map((c) => [c.id, c]));
  const trustCache = new Map<number, Awaited<ReturnType<typeof getTrustScoreForSupplier>>>();

  const getTrustCached = async (supplierId: number) => {
    if (!trustCache.has(supplierId)) {
      trustCache.set(supplierId, await getTrustScoreForSupplier(supplierId));
    }
    return trustCache.get(supplierId)!;
  };

  return await Promise.all(
    reqRows.map(async (req) => {
      const approved = approvedRows.find((a) => a.requestId === req.id) ?? null;
      const extracted = extractedRows.find((e) => e.requestId === req.id) ?? null;
      const hasImage = imageRows.some((i) => i.requestId === req.id);
      const reqNotifs = notifRows.filter((n) => n.notif.requestId === req.id);
      const reqResps = respRows.filter((r) => r.requestId === req.id);
      const reqOffersRaw = offerRows.filter((o) => o.offer.requestId === req.id);
      const reqOffers = await Promise.all(
        reqOffersRaw.map(async ({ offer, supplier }) => {
          const notif = reqNotifs.find((n) => n.supplier.id === supplier.id);
          const trust = await getTrustCached(supplier.id);
          return {
            ...offer,
            supplierName: supplier.businessName,
            supplierCity: supplier.city,
            supplierBusinessType: supplier.businessType,
            distanceKm: notif?.notif.distanceKm ?? null,
            trustScore: trust,
          };
        }),
      );
      const activeResv = resvRows.filter((r) => r.requestId === req.id);
      const passes = passRows
        .filter((p) => p.requestId === req.id)
        .map((p) => ({
          id: p.id,
          passCode: p.passCode,
          requestId: p.requestId,
          reservationId: p.reservationId,
          buyerAgreed: p.buyerAgreed,
          supplierAgreed: p.supplierAgreed,
          partSummary: p.partSummary,
          quantity: p.quantity,
          buyerLabel: p.buyerLabel,
          supplierLabel: p.supplierLabel,
          collectionLocation: p.collectionLocation,
          validUntil: p.validUntil,
          status: p.status,
          verifiedAt: p.verifiedAt,
          qrToken:
            p.status === 'active'
              ? deriveGatePassToken(p.passCode, p.reservationId)
              : null,
        }));
      const reqConvs = convRows.filter((c) => c.requestId === req.id);

      return {
        request: req,
        category: req.categoryId ? catMap.get(req.categoryId) ?? null : null,
        approvedSpecs: approved,
        extractedSpecs: extracted,
        hasImage,
        notifications: reqNotifs.map((n) => ({
          ...n.notif,
          supplierName: n.supplier.businessName,
          supplierCity: n.supplier.city,
        })),
        responses: reqResps,
        offers: reqOffers,
        reservations: activeResv,
        gatePasses: passes,
        conversations: reqConvs,
      };
    }),
  );
}

export async function getAuthorizedRequestImage(
  requestId: number,
  userId: number,
  role: string,
) {
  try {
    const [reqRow] = await db.select().from(requests).where(eq(requests.id, requestId));
    if (!reqRow) return { allowed: false as const, reason: 'Not found' };

    let authorized = role === 'admin' || reqRow.buyerId === userId;
    if (!authorized) {
      const [sup] = await db
        .select()
        .from(supplierProfiles)
        .where(eq(supplierProfiles.userId, userId));
      if (sup) {
        const [notif] = await db
          .select()
          .from(supplierNotifications)
          .where(
            and(
              eq(supplierNotifications.requestId, requestId),
              eq(supplierNotifications.supplierProfileId, sup.id),
            ),
          );
        if (notif) authorized = true;
      }
    }

    if (!authorized) {
      return { allowed: false as const, reason: 'Forbidden' };
    }

    const [img] = await db
      .select()
      .from(requestImages)
      .where(eq(requestImages.requestId, requestId));
    if (!img) return { allowed: true as const, image: null };
    return { allowed: true as const, image: img };
  } catch (error) {
    wrapDbError('getAuthorizedRequestImage', error);
  }
}

export async function markRequestViewedBySupplier(requestId: number, supplierProfileId: number) {
  try {
    const [notif] = await db
      .select()
      .from(supplierNotifications)
      .where(
        and(
          eq(supplierNotifications.requestId, requestId),
          eq(supplierNotifications.supplierProfileId, supplierProfileId),
        ),
      );
    if (!notif) return null;
    if (!notif.viewedAt) {
      const [updated] = await db
        .update(supplierNotifications)
        .set({
          viewedAt: new Date(),
          status: notif.status === 'delivered' || notif.status === 'notified' ? 'viewed' : notif.status,
        })
        .where(eq(supplierNotifications.id, notif.id))
        .returning();
      return updated;
    }
    return notif;
  } catch (error) {
    wrapDbError('markRequestViewedBySupplier', error);
  }
}

export async function submitSupplierParchiCheck(params: {
  requestId: number;
  supplierProfileId: number;
  supplierUserId: number;
  parchiVerificationStatus: 'verified_match' | 'mismatch_flagged' | 'clarification_needed';
  mismatchNote?: string;
  availabilityStatus: 'confirmed_available' | 'declined' | 'clarifying';
}) {
  try {
    const [notif] = await db
      .select()
      .from(supplierNotifications)
      .where(
        and(
          eq(supplierNotifications.requestId, params.requestId),
          eq(supplierNotifications.supplierProfileId, params.supplierProfileId),
        ),
      );
    if (!notif) {
      throw new Error('Unauthorized: You were not matched to this request.');
    }

    const [resp] = await db
      .insert(supplierResponses)
      .values({
        requestId: params.requestId,
        supplierProfileId: params.supplierProfileId,
        parchiVerificationStatus: params.parchiVerificationStatus,
        mismatchNote: params.mismatchNote ?? null,
        availabilityStatus: params.availabilityStatus,
      })
      .onConflictDoUpdate({
        target: [supplierResponses.requestId, supplierResponses.supplierProfileId],
        set: {
          parchiVerificationStatus: params.parchiVerificationStatus,
          mismatchNote: params.mismatchNote ?? null,
          availabilityStatus: params.availabilityStatus,
        },
      })
      .returning();

    await db
      .update(supplierNotifications)
      .set({
        respondedAt: notif.respondedAt ?? new Date(),
        status: params.availabilityStatus === 'declined' ? 'declined' : 'responded',
      })
      .where(eq(supplierNotifications.id, notif.id));

    await logAuditEvent({
      actorUserId: params.supplierUserId,
      actorRole: 'supplier',
      action: 'SUPPLIER_RESPONSE_UPDATED',
      entityType: 'request',
      entityId: params.requestId,
      details: {
        parchiVerificationStatus: params.parchiVerificationStatus,
        availabilityStatus: params.availabilityStatus,
      },
    });

    return resp;
  } catch (error) {
    wrapDbError('submitSupplierParchiCheck', error);
  }
}

export async function buyerUpdateApprovedSpecs(params: {
  requestId: number;
  buyerUserId: number;
  approvedSpecs: StructuredSpecs;
}) {
  try {
    const [reqRow] = await db.select().from(requests).where(eq(requests.id, params.requestId));
    if (!reqRow || reqRow.buyerId !== params.buyerUserId) {
      throw new Error('Unauthorized: Only the buyer can modify approved specifications.');
    }

    const [extracted] = await db
      .select()
      .from(extractedSpecifications)
      .where(eq(extractedSpecifications.requestId, params.requestId));

    const correctedFields = computeBuyerCorrectedFields(
      extracted
        ? {
            partName: extracted.partName ?? '',
            manufacturer: extracted.manufacturer ?? '',
            model: extracted.model ?? '',
            partNumber: extracted.partNumber ?? '',
            quantity: extracted.quantity ?? 1,
            dimensions: extracted.dimensions ?? '',
            material: extracted.material ?? '',
            voltagePower: extracted.voltagePower ?? '',
            otherSpecs: extracted.otherSpecs ?? '',
          }
        : null,
      params.approvedSpecs,
    );

    const [updated] = await db
      .update(approvedSpecifications)
      .set({
        partName: params.approvedSpecs.partName.trim(),
        manufacturer: params.approvedSpecs.manufacturer.trim(),
        model: params.approvedSpecs.model.trim(),
        partNumber: params.approvedSpecs.partNumber.trim(),
        quantity: params.approvedSpecs.quantity,
        dimensions: params.approvedSpecs.dimensions.trim(),
        material: params.approvedSpecs.material.trim(),
        voltagePower: params.approvedSpecs.voltagePower.trim(),
        otherSpecs: params.approvedSpecs.otherSpecs.trim(),
        buyerCorrectedFieldsJson: JSON.stringify(correctedFields),
        approvedAt: new Date(),
      })
      .where(eq(approvedSpecifications.requestId, params.requestId))
      .returning();

    await db
      .update(supplierResponses)
      .set({ mismatchResolvedByBuyer: true })
      .where(eq(supplierResponses.requestId, params.requestId));

    await logAuditEvent({
      actorUserId: params.buyerUserId,
      actorRole: 'buyer',
      action: 'BUYER_RESOLVED_SPECS',
      entityType: 'request',
      entityId: params.requestId,
      details: { correctedFields },
    });

    return updated;
  } catch (error) {
    wrapDbError('buyerUpdateApprovedSpecs', error);
  }
}

export async function submitSupplierOffer(params: {
  requestId: number;
  supplierProfileId: number;
  supplierUserId: number;
  confirmedPartDetails: string;
  compatibilityType: 'exact_match' | 'verified_alternative' | 'needs_verification';
  availableQuantity: number;
  unitPrice: number;
  pickupLocation: string;
  estimatedEtaMinutes: number;
  remarks?: string;
}) {
  try {
    const [reqRow] = await db.select().from(requests).where(eq(requests.id, params.requestId));
    if (!reqRow) throw new Error('Request not found.');
    if (!['searching', 'offers_received'].includes(reqRow.status)) {
      throw new Error(`Request is currently ${reqRow.status} and not accepting new offers.`);
    }

    const [resp] = await db
      .select()
      .from(supplierResponses)
      .where(
        and(
          eq(supplierResponses.requestId, params.requestId),
          eq(supplierResponses.supplierProfileId, params.supplierProfileId),
        ),
      );

    if (!resp || resp.availabilityStatus !== 'confirmed_available') {
      throw new Error('Confirm availability before submitting an offer.');
    }

    const validation = validateOfferSubmission({
      availabilityStatus: resp.availabilityStatus,
      confirmedPartDetails: params.confirmedPartDetails,
      availableQuantity: params.availableQuantity,
      unitPrice: params.unitPrice,
      pickupLocation: params.pickupLocation,
      estimatedEtaMinutes: params.estimatedEtaMinutes,
    });

    if (!validation.valid) {
      throw new Error(validation.error);
    }

    const [createdOffer] = await db
      .insert(offers)
      .values({
        requestId: params.requestId,
        supplierProfileId: params.supplierProfileId,
        confirmedPartDetails: params.confirmedPartDetails.trim(),
        compatibilityType: params.compatibilityType,
        availableQuantity: params.availableQuantity,
        unitPrice: params.unitPrice,
        totalPrice: validation.totalPrice,
        pickupLocation: params.pickupLocation.trim(),
        estimatedEtaMinutes: params.estimatedEtaMinutes,
        remarks: (params.remarks ?? '').trim(),
        status: 'active',
      })
      .returning();

    await db
      .update(requests)
      .set({ status: 'offers_received', updatedAt: new Date() })
      .where(eq(requests.id, params.requestId));

    await logAuditEvent({
      actorUserId: params.supplierUserId,
      actorRole: 'supplier',
      action: 'OFFER_SUBMITTED',
      entityType: 'offer',
      entityId: createdOffer.id,
      details: { requestId: params.requestId, totalPrice: validation.totalPrice },
    });

    return createdOffer;
  } catch (error) {
    if (error instanceof Error && error.message.includes('Confirm availability')) throw error;
    wrapDbError('submitSupplierOffer', error);
  }
}

export async function selectOfferForReservation(
  requestId: number,
  offerId: number,
  buyerUserId: number,
) {
  try {
    return await db.transaction(async (tx) => {
      const [reqRow] = await tx.select().from(requests).where(eq(requests.id, requestId));
      if (!reqRow || reqRow.buyerId !== buyerUserId) {
        throw new Error('Unauthorized request access.');
      }
      if (!['searching', 'offers_received'].includes(reqRow.status)) {
        throw new Error(`Cannot select an offer while request status is ${reqRow.status}.`);
      }

      const [offer] = await tx
        .select()
        .from(offers)
        .where(and(eq(offers.id, offerId), eq(offers.requestId, requestId)));
      if (!offer || offer.status !== 'active') {
        throw new Error('Selected offer is not active.');
      }

      await tx.update(offers).set({ status: 'selected' }).where(eq(offers.id, offerId));
      await tx
        .update(requests)
        .set({
          status: 'reservation_pending',
          selectedOfferId: offerId,
          updatedAt: new Date(),
        })
        .where(eq(requests.id, requestId));

      const [resv] = await tx
        .insert(reservations)
        .values({
          requestId,
          offerId,
          buyerId: buyerUserId,
          supplierProfileId: offer.supplierProfileId,
          status: 'pending_supplier_confirm',
        })
        .returning();

      return resv;
    });
  } catch (error) {
    wrapDbError('selectOfferForReservation', error);
  }
}

export async function supplierConfirmOrFailReservation(params: {
  reservationId: number;
  supplierProfileId: number;
  supplierUserId: number;
  confirm: boolean;
  failureReason?: string;
}) {
  try {
    return await db.transaction(async (tx) => {
      const [resv] = await tx
        .select()
        .from(reservations)
        .where(eq(reservations.id, params.reservationId));
      if (!resv || resv.supplierProfileId !== params.supplierProfileId) {
        throw new Error('Unauthorized reservation access.');
      }
      if (resv.status !== 'pending_supplier_confirm') {
        throw new Error('Reservation is no longer pending confirmation.');
      }

      const now = new Date();
      if (!params.confirm) {
        await tx
          .update(reservations)
          .set({
            status: 'failed',
            failureReason: params.failureReason?.trim() || 'Stock unavailable on physical check',
          })
          .where(eq(reservations.id, resv.id));

        await tx
          .update(offers)
          .set({ status: 'withdrawn' })
          .where(eq(offers.id, resv.offerId));

        // Return buyer to remaining valid offers or searching
        const remainingActive = await tx
          .select()
          .from(offers)
          .where(and(eq(offers.requestId, resv.requestId), eq(offers.status, 'active')));

        await tx
          .update(requests)
          .set({
            status: remainingActive.length > 0 ? 'offers_received' : 'searching',
            selectedOfferId: null,
            updatedAt: now,
          })
          .where(eq(requests.id, resv.requestId));

        return { status: 'failed' as const, gatePass: null };
      }

      // Atomic double-booking prevention: ensure no other reserved reservation exists on this request
      const existingReserved = await tx
        .select()
        .from(reservations)
        .where(and(eq(reservations.requestId, resv.requestId), eq(reservations.status, 'reserved')));
      if (existingReserved.length > 0) {
        throw new Error('Request already has an active reservation.');
      }

      const validUntil = new Date(now.getTime() + 4 * 60 * 60 * 1000);
      await tx
        .update(reservations)
        .set({ status: 'reserved', reservedAt: now, expiresAt: validUntil })
        .where(eq(reservations.id, resv.id));

      await tx.update(offers).set({ status: 'reserved' }).where(eq(offers.id, resv.offerId));
      await tx
        .update(offers)
        .set({ status: 'rejected' })
        .where(
          and(
            eq(offers.requestId, resv.requestId),
            eq(offers.status, 'active'),
          ),
        );
      await tx
        .update(supplierNotifications)
        .set({ status: 'closed' })
        .where(eq(supplierNotifications.requestId, resv.requestId));

      await tx
        .update(requests)
        .set({ status: 'reserved', updatedAt: now })
        .where(eq(requests.id, resv.requestId));

      const [offer] = await tx.select().from(offers).where(eq(offers.id, resv.offerId));
      const [buyerProf] = await tx
        .select()
        .from(buyerProfiles)
        .where(eq(buyerProfiles.userId, resv.buyerId));
      const [buyerUser] = await tx.select().from(users).where(eq(users.id, resv.buyerId));
      const [supProf] = await tx
        .select()
        .from(supplierProfiles)
        .where(eq(supplierProfiles.id, resv.supplierProfileId));

      const passCode = `GP-${new Date().getFullYear()}-${String(Math.floor(10000 + Math.random() * 90000))}`;
      const deterministicToken = deriveGatePassToken(passCode, resv.id);
      const storedHash = hashVerificationSecret(deterministicToken);

      const [gatePass] = await tx
        .insert(gatePasses)
        .values({
          passCode,
          verificationSecretHash: storedHash,
          requestId: resv.requestId,
          reservationId: resv.id,
          buyerAgreed: false,
          supplierAgreed: true,
          partSummary: offer.confirmedPartDetails,
          quantity: offer.availableQuantity,
          buyerLabel: buyerProf?.companyName || buyerUser?.email || 'Verified Buyer',
          supplierLabel: supProf.businessName,
          collectionLocation: offer.pickupLocation,
          validUntil,
          status: 'awaiting_agreement',
        })
        .returning();

      return { status: 'reserved' as const, gatePass };
    });
  } catch (error) {
    wrapDbError('supplierConfirmOrFailReservation', error);
  }
}

export async function agreeGatePassCollection(gatePassId: number, userId: number) {
  try {
    const [pass] = await db.select().from(gatePasses).where(eq(gatePasses.id, gatePassId));
    if (!pass) throw new Error('Gate pass not found.');

    const [reqRow] = await db.select().from(requests).where(eq(requests.id, pass.requestId));
    const [resv] = await db
      .select()
      .from(reservations)
      .where(eq(reservations.id, pass.reservationId));
    const [sup] = await db
      .select()
      .from(supplierProfiles)
      .where(eq(supplierProfiles.userId, userId));

    const isBuyer = reqRow?.buyerId === userId;
    const isSupplier = sup && resv?.supplierProfileId === sup.id;

    if (!isBuyer && !isSupplier) {
      throw new Error('Forbidden');
    }

    const buyerAgreed = pass.buyerAgreed || isBuyer;
    const supplierAgreed = pass.supplierAgreed || Boolean(isSupplier);
    const nextStatus =
      buyerAgreed && supplierAgreed && pass.status === 'awaiting_agreement'
        ? 'active'
        : pass.status;

    const [updated] = await db
      .update(gatePasses)
      .set({ buyerAgreed, supplierAgreed, status: nextStatus })
      .where(eq(gatePasses.id, pass.id))
      .returning();

    const deterministicToken =
      updated.status === 'active'
        ? deriveGatePassToken(updated.passCode, updated.reservationId)
        : null;

    return { ...updated, qrToken: deterministicToken };
  } catch (error) {
    wrapDbError('agreeGatePassCollection', error);
  }
}

export async function verifyGatePassAndCompleteTransaction(params: {
  passCode: string;
  token: string;
  verifierUserId: number;
  verifierRole: string;
}) {
  try {
    return await db.transaction(async (tx) => {
      const [pass] = await tx
        .select()
        .from(gatePasses)
        .where(eq(gatePasses.passCode, params.passCode.trim().toUpperCase()));
      if (!pass) {
        return { ok: false as const, reason: 'Gate pass code not found.' };
      }

      const [resv] = await tx
        .select()
        .from(reservations)
        .where(eq(reservations.id, pass.reservationId));
      if (!resv) return { ok: false as const, reason: 'Reservation not found.' };

      if (params.verifierRole !== 'admin') {
        const [sup] = await tx
          .select()
          .from(supplierProfiles)
          .where(eq(supplierProfiles.userId, params.verifierUserId));
        if (!sup || sup.id !== resv.supplierProfileId) {
          return { ok: false as const, reason: 'Only the assigned supplier can verify this pass.' };
        }
      }

      const check = evaluateGatePassVerification({
        passCode: pass.passCode,
        providedCode: params.passCode,
        providedSecret: params.token,
        expectedSecretHash: pass.verificationSecretHash,
        status: pass.status,
        buyerAgreed: pass.buyerAgreed,
        supplierAgreed: pass.supplierAgreed,
        validUntil: pass.validUntil,
      });

      if (!check.ok) {
        return { ok: false as const, reason: check.reason };
      }

      const now = new Date();
      await tx
        .update(gatePasses)
        .set({
          status: 'verified_collected',
          verifiedAt: now,
          verifiedByUserId: params.verifierUserId,
        })
        .where(eq(gatePasses.id, pass.id));

      await tx
        .update(reservations)
        .set({ status: 'fulfilled', fulfilledAt: now })
        .where(eq(reservations.id, resv.id));

      await tx
        .update(requests)
        .set({ status: 'fulfilled', updatedAt: now })
        .where(eq(requests.id, pass.requestId));

      const [offer] = await tx.select().from(offers).where(eq(offers.id, resv.offerId));
      const txnCode = `TXN-${new Date().getFullYear()}-${String(Math.floor(10000 + Math.random() * 90000))}`;
      const [txn] = await tx
        .insert(transactions)
        .values({
          transactionCode: txnCode,
          requestId: pass.requestId,
          reservationId: resv.id,
          offerId: resv.offerId,
          buyerId: resv.buyerId,
          supplierProfileId: resv.supplierProfileId,
          partSummary: pass.partSummary,
          quantity: pass.quantity,
          totalPrice: offer?.totalPrice ?? 0,
          status: 'completed',
          completedAt: now,
        })
        .returning();

      // Close all conversations for this request and schedule permanent deletion
      const scheduledDeleteAt = new Date(now.getTime() + 24 * 60 * 60 * 1000);
      await tx
        .update(conversations)
        .set({
          status: 'closed_pending_deletion',
          closedAt: now,
          scheduledDeleteAt,
        })
        .where(
          and(
            eq(conversations.requestId, pass.requestId),
            eq(conversations.status, 'open'),
          ),
        );

      return { ok: true as const, transaction: txn };
    });
  } catch (error) {
    wrapDbError('verifyGatePassAndCompleteTransaction', error);
  }
}

export async function getOrCreateAuthorizedConversation(
  requestId: number,
  supplierProfileId: number,
  requesterUserId: number,
) {
  try {
    const [reqRow] = await db.select().from(requests).where(eq(requests.id, requestId));
    if (!reqRow) throw new Error('Request not found.');

    const [sup] = await db
      .select()
      .from(supplierProfiles)
      .where(eq(supplierProfiles.id, supplierProfileId));
    if (!sup) throw new Error('Supplier not found.');

    const isBuyer = reqRow.buyerId === requesterUserId;
    const isSupplier = sup.userId === requesterUserId;
    if (!isBuyer && !isSupplier) {
      throw new Error('Forbidden: Private chat access denied.');
    }

    const [existing] = await db
      .select()
      .from(conversations)
      .where(
        and(
          eq(conversations.requestId, requestId),
          eq(conversations.supplierProfileId, supplierProfileId),
        ),
      );
    if (existing) return existing;

    const [created] = await db
      .insert(conversations)
      .values({
        requestId,
        buyerId: reqRow.buyerId,
        supplierProfileId,
        status: 'open',
      })
      .returning();
    return created;
  } catch (error) {
    wrapDbError('getOrCreateAuthorizedConversation', error);
  }
}

export async function listAuthorizedMessages(conversationId: number, requesterUserId: number) {
  try {
    const [conv] = await db
      .select()
      .from(conversations)
      .where(eq(conversations.id, conversationId));
    if (!conv) throw new Error('Conversation not found.');

    const [sup] = await db
      .select()
      .from(supplierProfiles)
      .where(eq(supplierProfiles.id, conv.supplierProfileId));

    if (conv.buyerId !== requesterUserId && sup?.userId !== requesterUserId) {
      throw new Error('Forbidden: Unauthorized conversation access.');
    }

    if (conv.status === 'deleted') {
      return { conversation: conv, messages: [] };
    }

    const msgs = await db
      .select()
      .from(messages)
      .where(eq(messages.conversationId, conversationId))
      .orderBy(messages.createdAt);

    const msgIds = msgs.map((m) => m.id);
    const voices =
      msgIds.length > 0
        ? await db
            .select()
            .from(voiceAttachments)
            .where(inArray(voiceAttachments.messageId, msgIds))
        : [];
    const voiceMap = new Map(voices.map((v) => [v.messageId, v]));

    return {
      conversation: conv,
      messages: msgs.map((m) => ({
        ...m,
        voice: voiceMap.get(m.id) ?? null,
      })),
    };
  } catch (error) {
    wrapDbError('listAuthorizedMessages', error);
  }
}

export async function sendAuthorizedMessage(params: {
  conversationId: number;
  senderUserId: number;
  messageType: 'text' | 'voice';
  bodyText?: string;
  voice?: {
    mimeType: string;
    audioDataBase64: string;
    durationSeconds: number;
  };
}) {
  try {
    const [conv] = await db
      .select()
      .from(conversations)
      .where(eq(conversations.id, params.conversationId));
    if (!conv) throw new Error('Conversation not found.');
    if (conv.status !== 'open') {
      throw new Error('Conversation is closed and no longer accepts messages.');
    }

    const [sup] = await db
      .select()
      .from(supplierProfiles)
      .where(eq(supplierProfiles.id, conv.supplierProfileId));

    let senderRole: 'buyer' | 'supplier';
    if (conv.buyerId === params.senderUserId) senderRole = 'buyer';
    else if (sup?.userId === params.senderUserId) senderRole = 'supplier';
    else throw new Error('Forbidden: Unauthorized conversation access.');

    if (params.messageType === 'voice') {
      if (!params.voice || !validateVoiceDuration(params.voice.durationSeconds)) {
        throw new Error('Voice messages must be between 1 and 60 seconds.');
      }
    } else if (!params.bodyText?.trim()) {
      throw new Error('Message text cannot be empty.');
    }

    const [msg] = await db
      .insert(messages)
      .values({
        conversationId: conv.id,
        senderUserId: params.senderUserId,
        senderRole,
        messageType: params.messageType,
        bodyText: params.bodyText?.trim() ?? '',
      })
      .returning();

    let voiceRow = null;
    if (params.messageType === 'voice' && params.voice) {
      const [insertedVoice] = await db
        .insert(voiceAttachments)
        .values({
          messageId: msg.id,
          mimeType: params.voice.mimeType,
          audioDataBase64: params.voice.audioDataBase64,
          durationSeconds: Math.round(params.voice.durationSeconds),
        })
        .returning();
      voiceRow = insertedVoice;
    }

    return { ...msg, voice: voiceRow };
  } catch (error) {
    wrapDbError('sendAuthorizedMessage', error);
  }
}

export async function purgeConversationData(conversationId: number, requesterUserId: number, role: string) {
  try {
    return await db.transaction(async (tx) => {
      const [conv] = await tx
        .select()
        .from(conversations)
        .where(eq(conversations.id, conversationId));
      if (!conv) throw new Error('Conversation not found.');

      const [sup] = await tx
        .select()
        .from(supplierProfiles)
        .where(eq(supplierProfiles.id, conv.supplierProfileId));

      if (role !== 'admin' && conv.buyerId !== requesterUserId && sup?.userId !== requesterUserId) {
        throw new Error('Forbidden');
      }
      if (conv.status === 'open') {
        throw new Error('Only closed post-transaction chats can be purged.');
      }

      // Cascading delete on messages permanently removes messages & voice_attachments rows
      await tx.delete(messages).where(eq(messages.conversationId, conv.id));
      const [updated] = await tx
        .update(conversations)
        .set({ status: 'deleted', deletedAt: new Date() })
        .where(eq(conversations.id, conv.id))
        .returning();

      await tx.insert(auditLogs).values({
        actorUserId: requesterUserId,
        actorRole: role,
        action: 'CONVERSATION_PURGED',
        entityType: 'conversation',
        entityId: String(conv.id),
        detailsJson: JSON.stringify({ requestId: conv.requestId }),
      });

      return updated;
    });
  } catch (error) {
    wrapDbError('purgeConversationData', error);
  }
}

export async function listTransactionsForUser(userId: number, role: string) {
  try {
    if (role === 'admin') {
      return await db.select().from(transactions).orderBy(desc(transactions.completedAt));
    }
    const [sup] = await db
      .select()
      .from(supplierProfiles)
      .where(eq(supplierProfiles.userId, userId));
    if (sup) {
      return await db
        .select()
        .from(transactions)
        .where(sql`${transactions.buyerId} = ${userId} OR ${transactions.supplierProfileId} = ${sup.id}`)
        .orderBy(desc(transactions.completedAt));
    }
    return await db
      .select()
      .from(transactions)
      .where(eq(transactions.buyerId, userId))
      .orderBy(desc(transactions.completedAt));
  } catch (error) {
    wrapDbError('listTransactionsForUser', error);
  }
}

export async function getAdminOverview() {
  try {
    const [allUsers, allSuppliers, allReqs, allTxns, allCats, allAudits] = await Promise.all([
      db.select().from(users).orderBy(desc(users.createdAt)),
      db.select().from(supplierProfiles).orderBy(desc(supplierProfiles.createdAt)),
      db.select().from(requests).orderBy(desc(requests.createdAt)),
      db.select().from(transactions).orderBy(desc(transactions.completedAt)),
      db.select().from(sparePartCategories).orderBy(sparePartCategories.name),
      db.select().from(auditLogs).orderBy(desc(auditLogs.createdAt)).limit(50),
    ]);

    return {
      users: allUsers,
      suppliers: allSuppliers,
      requests: allReqs,
      transactions: allTxns,
      categories: allCats,
      auditLogs: allAudits,
    };
  } catch (error) {
    wrapDbError('getAdminOverview', error);
  }
}

export class HttpAppError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function isPgUniqueViolation(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const e = error as { code?: string; cause?: { code?: string } };
  return e.code === '23505' || e.cause?.code === '23505';
}

export async function upsertTechnicianProfile(
  userId: number,
  input: {
    fullName: string;
    specialty: string;
    city: string;
    phone?: string | null;
    isAvailable?: boolean;
  },
) {
  try {
    const [currentUser] = await db.select().from(users).where(eq(users.id, userId));
    if (currentUser && currentUser.role !== 'admin') {
      await db
        .update(users)
        .set({ role: 'technician', updatedAt: new Date() })
        .where(eq(users.id, userId));
    }

    const cleanPhone = input.phone?.trim() ? input.phone.trim().slice(0, 30) : null;
    // Onboarding never auto-verifies professional credentials; isVerified is omitted on update too
    const [profile] = await db
      .insert(technicianProfiles)
      .values({
        userId,
        fullName: input.fullName.trim().slice(0, 120),
        specialty: input.specialty.trim().slice(0, 160),
        city: input.city.trim().slice(0, 80),
        phone: cleanPhone,
        isAvailable: input.isAvailable !== false,
        isVerified: false,
      })
      .onConflictDoUpdate({
        target: technicianProfiles.userId,
        set: {
          fullName: input.fullName.trim().slice(0, 120),
          specialty: input.specialty.trim().slice(0, 160),
          city: input.city.trim().slice(0, 80),
          phone: cleanPhone,
          isAvailable: input.isAvailable !== false,
        },
      })
      .returning();

    await logAuditEvent({
      actorUserId: userId,
      actorRole: 'technician',
      action: 'TECHNICIAN_PROFILE_SAVED',
      entityType: 'technician_profile',
      entityId: profile.id,
      details: { isVerified: profile.isVerified },
    });

    return profile;
  } catch (error) {
    wrapDbError('upsertTechnicianProfile', error);
  }
}

async function hydrateTechnicianRequests(
  rows: (typeof technicianRequests.$inferSelect)[],
  viewerTechProfileId?: number,
) {
  if (rows.length === 0) return [];
  const techIds = Array.from(
    new Set(
      rows
        .map((r) => r.acceptedTechnicianProfileId)
        .filter((id): id is number => id !== null && id !== undefined),
    ),
  );
  const linkedReqIds = Array.from(new Set(rows.map((r) => r.linkedRequestId)));
  const trIds = rows.map((r) => r.id);

  const [techRows, reqRows, specRows, rejectionRows] = await Promise.all([
    techIds.length > 0
      ? db.select().from(technicianProfiles).where(inArray(technicianProfiles.id, techIds))
      : Promise.resolve([]),
    linkedReqIds.length > 0
      ? db
          .select({
            id: requests.id,
            requestCode: requests.requestCode,
          })
          .from(requests)
          .where(inArray(requests.id, linkedReqIds))
      : Promise.resolve([]),
    linkedReqIds.length > 0
      ? db
          .select({
            requestId: approvedSpecifications.requestId,
            partName: approvedSpecifications.partName,
            partNumber: approvedSpecifications.partNumber,
          })
          .from(approvedSpecifications)
          .where(inArray(approvedSpecifications.requestId, linkedReqIds))
      : Promise.resolve([]),
    db
      .select()
      .from(technicianRequestRejections)
      .where(inArray(technicianRequestRejections.technicianRequestId, trIds)),
  ]);

  const techMap = new Map(techRows.map((t) => [t.id, t]));
  const reqMap = new Map(reqRows.map((r) => [r.id, r]));
  const specMap = new Map(specRows.map((s) => [s.requestId, s]));
  const rejCountMap = new Map<number, number>();
  const myRejSet = new Set<number>();

  for (const rej of rejectionRows) {
    rejCountMap.set(rej.technicianRequestId, (rejCountMap.get(rej.technicianRequestId) ?? 0) + 1);
    if (viewerTechProfileId && rej.technicianProfileId === viewerTechProfileId) {
      myRejSet.add(rej.technicianRequestId);
    }
  }

  return rows.map((r) => {
    const tech = r.acceptedTechnicianProfileId
      ? techMap.get(r.acceptedTechnicianProfileId) ?? null
      : null;
    const linked = reqMap.get(r.linkedRequestId) ?? null;
    const spec = specMap.get(r.linkedRequestId) ?? null;
    return {
      id: r.id,
      requestCode: r.requestCode,
      linkedRequestId: r.linkedRequestId,
      linkedRequestCode: linked?.requestCode ?? null,
      linkedPartName: spec?.partName ?? null,
      linkedPartNumber: spec?.partNumber ?? null,
      buyerId: r.buyerId,
      problemDescription: r.problemDescription,
      factoryLocation: r.factoryLocation,
      hasImage: Boolean(r.imageDataBase64 && r.imageMimeType),
      status: r.status as 'open' | 'accepted' | 'all_rejected' | 'cancelled',
      acceptedTechnicianProfileId: r.acceptedTechnicianProfileId,
      acceptedTechnician: tech
        ? {
            id: tech.id,
            fullName: tech.fullName,
            specialty: tech.specialty,
            city: tech.city,
            phone: tech.phone,
            isVerified: tech.isVerified,
          }
        : null,
      etaMinutes: r.etaMinutes,
      technicianPhone: r.technicianPhone,
      technicianNote: r.technicianNote,
      acceptedAt: r.acceptedAt ? r.acceptedAt.toISOString() : null,
      rejectedByMe: myRejSet.has(r.id),
      rejectionCount: rejCountMap.get(r.id) ?? 0,
      createdAt: r.createdAt.toISOString(),
      updatedAt: r.updatedAt.toISOString(),
    };
  });
}

export async function createTechnicianRequest(params: {
  linkedRequestId: number;
  buyerUserId: number;
  actorRole: string;
  problemDescription: string;
  factoryLocation: string;
  imageMimeType?: string | null;
  imageDataBase64?: string | null;
}) {
  const description = params.problemDescription.trim();
  const location = params.factoryLocation.trim();
  if (!description || description.length > 1000) {
    throw new HttpAppError(400, 'Machine/problem description is required (max 1000 characters).');
  }
  if (!location || location.length > 300) {
    throw new HttpAppError(400, 'Factory location is required (max 300 characters).');
  }

  // Authoritative server-side image MIME, Base64, and decoded 4 MB byte validation
  const imgCheck = validateTechnicianImageBase64({
    mimeType: params.imageMimeType,
    base64Data: params.imageDataBase64,
  });
  if (!imgCheck.ok) {
    throw new HttpAppError(imgCheck.status, imgCheck.error);
  }

  const [linkedReq] = await db
    .select()
    .from(requests)
    .where(eq(requests.id, params.linkedRequestId));
  if (!linkedReq) {
    throw new HttpAppError(404, 'Linked spare-part request not found.');
  }
  if (linkedReq.buyerId !== params.buyerUserId && params.actorRole !== 'admin') {
    throw new HttpAppError(403, 'You are not authorized to request a technician for this item.');
  }

  const [reqOffers, existingTrs] = await Promise.all([
    db.select({ status: offers.status }).from(offers).where(eq(offers.requestId, linkedReq.id)),
    db
      .select({ status: technicianRequests.status })
      .from(technicianRequests)
      .where(eq(technicianRequests.linkedRequestId, linkedReq.id)),
  ]);

  const eligibility = isRequestEligibleForTechnician({
    requestStatus: linkedReq.status,
    expiresAtIso: linkedReq.expiresAt.toISOString(),
    offers: reqOffers,
    existingTechRequests: existingTrs,
  });

  if (eligibility.hasActiveTechRequest) {
    throw new HttpAppError(
      409,
      'An active emergency technician request already exists for this spare-part request.',
    );
  }
  if (!eligibility.isExpiredNoOffers) {
    throw new HttpAppError(
      400,
      'Emergency technician requests are only available after a spare-part search expires with no confirmed offers.',
    );
  }

  const code = `TECH-${new Date().getFullYear()}-${Math.floor(10000 + Math.random() * 90000)}`;
  try {
    const [inserted] = await db
      .insert(technicianRequests)
      .values({
        requestCode: code,
        linkedRequestId: linkedReq.id,
        buyerId: linkedReq.buyerId,
        problemDescription: description,
        factoryLocation: location,
        imageMimeType: imgCheck.hasImage ? imgCheck.mimeType : null,
        imageDataBase64: imgCheck.hasImage ? imgCheck.cleanBase64 : null,
        status: 'open',
      })
      .returning();

    await logAuditEvent({
      actorUserId: params.buyerUserId,
      actorRole: params.actorRole,
      action: 'TECH_REQUEST_CREATED',
      entityType: 'technician_request',
      entityId: inserted.requestCode,
      details: { linkedRequestId: linkedReq.id, hasImage: imgCheck.hasImage },
    });

    const [hydrated] = await hydrateTechnicianRequests([inserted]);
    return hydrated;
  } catch (error) {
    if (isPgUniqueViolation(error)) {
      throw new HttpAppError(
        409,
        'An active emergency technician request already exists for this spare-part request.',
      );
    }
    wrapDbError('createTechnicianRequest', error);
  }
}

export async function listBuyerTechnicianRequests(buyerUserId: number, role: string) {
  try {
    const rows =
      role === 'admin'
        ? await db.select().from(technicianRequests).orderBy(desc(technicianRequests.createdAt))
        : await db
            .select()
            .from(technicianRequests)
            .where(eq(technicianRequests.buyerId, buyerUserId))
            .orderBy(desc(technicianRequests.createdAt));
    return await hydrateTechnicianRequests(rows);
  } catch (error) {
    wrapDbError('listBuyerTechnicianRequests', error);
  }
}

export async function listTechnicianDashboardRequests(technicianProfileId: number) {
  try {
    const rows = await db
      .select()
      .from(technicianRequests)
      .orderBy(desc(technicianRequests.createdAt));
    const hydrated = await hydrateTechnicianRequests(rows, technicianProfileId);

    const open = hydrated.filter((r) => r.status === 'open' && !r.rejectedByMe);
    const accepted = hydrated.filter(
      (r) => r.status === 'accepted' && r.acceptedTechnicianProfileId === technicianProfileId,
    );
    const rejected = hydrated.filter((r) => r.rejectedByMe);
    return { open, accepted, rejected };
  } catch (error) {
    wrapDbError('listTechnicianDashboardRequests', error);
  }
}

export async function getAuthorizedTechnicianRequestImage(
  techRequestId: number,
  userId: number,
  role: string,
) {
  const [row] = await db
    .select({
      id: technicianRequests.id,
      buyerId: technicianRequests.buyerId,
      imageMimeType: technicianRequests.imageMimeType,
      imageDataBase64: technicianRequests.imageDataBase64,
    })
    .from(technicianRequests)
    .where(eq(technicianRequests.id, techRequestId));

  if (!row || !row.imageDataBase64 || !row.imageMimeType) return null;

  const isAllowed =
    role === 'admin' || row.buyerId === userId || role === 'technician';
  if (!isAllowed) {
    throw new HttpAppError(403, 'Not authorized to view this image.');
  }
  return { mimeType: row.imageMimeType, base64Data: row.imageDataBase64 };
}

export async function acceptTechnicianRequest(params: {
  techRequestId: number;
  technicianProfileId: number;
  actorUserId: number;
  etaMinutes: unknown;
  phone?: unknown;
  note?: unknown;
}) {
  const valid = validateTechnicianAcceptInput({
    etaMinutes: params.etaMinutes,
    phone: params.phone,
    note: params.note,
  });
  if (!valid.ok) {
    throw new HttpAppError(400, valid.error);
  }

  return await db.transaction(async (tx) => {
    const [updated] = await tx
      .update(technicianRequests)
      .set({
        status: 'accepted',
        acceptedTechnicianProfileId: params.technicianProfileId,
        etaMinutes: valid.etaMinutes,
        technicianPhone: valid.phone,
        technicianNote: valid.note,
        acceptedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(
        and(eq(technicianRequests.id, params.techRequestId), eq(technicianRequests.status, 'open')),
      )
      .returning();

    if (!updated) {
      const [existing] = await tx
        .select({ status: technicianRequests.status })
        .from(technicianRequests)
        .where(eq(technicianRequests.id, params.techRequestId));
      if (!existing) {
        throw new HttpAppError(404, 'Emergency technician request not found.');
      }
      throw new HttpAppError(
        409,
        `This request is already ${existing.status} and cannot be accepted.`,
      );
    }

    await tx.insert(auditLogs).values({
      actorUserId: params.actorUserId,
      actorRole: 'technician',
      action: 'TECH_REQUEST_ACCEPTED',
      entityType: 'technician_request',
      entityId: updated.requestCode,
      detailsJson: JSON.stringify({
        technicianProfileId: params.technicianProfileId,
        etaMinutes: valid.etaMinutes,
      }),
    });

    const [hydrated] = await hydrateTechnicianRequests([updated], params.technicianProfileId);
    return hydrated;
  });
}

export async function rejectTechnicianRequest(params: {
  techRequestId: number;
  technicianProfileId: number;
  actorUserId: number;
}) {
  return await db.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(technicianRequests)
      .where(eq(technicianRequests.id, params.techRequestId));
    if (!existing) {
      throw new HttpAppError(404, 'Emergency technician request not found.');
    }
    if (existing.status !== 'open') {
      throw new HttpAppError(
        409,
        `This request is already ${existing.status} and can no longer be rejected.`,
      );
    }

    await tx
      .insert(technicianRequestRejections)
      .values({
        technicianRequestId: existing.id,
        technicianProfileId: params.technicianProfileId,
      })
      .onConflictDoNothing();

    const [eligibleRow] = await tx
      .select({ count: sql<number>`count(*)::int` })
      .from(technicianProfiles)
      .innerJoin(users, eq(technicianProfiles.userId, users.id))
      .where(and(eq(technicianProfiles.isAvailable, true), sql`${users.status} <> 'suspended'`));

    const [rejRow] = await tx
      .select({ count: sql<number>`count(*)::int` })
      .from(technicianRequestRejections)
      .where(eq(technicianRequestRejections.technicianRequestId, existing.id));

    const activeEligibleTechnicianCount = eligibleRow?.count ?? 0;
    const rejectionCount = rejRow?.count ?? 0;
    let finalRow = existing;
    let transitionedToAllRejected = false;

    if (
      shouldTransitionToAllRejected({
        activeEligibleTechnicianCount,
        rejectionCount,
      })
    ) {
      const [updated] = await tx
        .update(technicianRequests)
        .set({ status: 'all_rejected', updatedAt: new Date() })
        .where(
          and(eq(technicianRequests.id, existing.id), eq(technicianRequests.status, 'open')),
        )
        .returning();
      if (updated) {
        finalRow = updated;
        transitionedToAllRejected = true;
      }
    }

    await tx.insert(auditLogs).values({
      actorUserId: params.actorUserId,
      actorRole: 'technician',
      action: transitionedToAllRejected ? 'TECH_REQUEST_ALL_REJECTED' : 'TECH_REQUEST_REJECTED',
      entityType: 'technician_request',
      entityId: existing.requestCode,
      detailsJson: JSON.stringify({
        technicianProfileId: params.technicianProfileId,
        rejectionCount,
        activeEligibleTechnicianCount,
      }),
    });

    const [hydrated] = await hydrateTechnicianRequests([finalRow], params.technicianProfileId);
    return { request: hydrated, transitionedToAllRejected };
  });
}

