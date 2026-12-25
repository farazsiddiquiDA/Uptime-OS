import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { GoogleGenAI } from '@google/genai';
import { createServer as createViteServer } from 'vite';
import { eq } from 'drizzle-orm';
import { requireAuth, type AuthRequest } from './src/middleware/auth.ts';
import { db } from './src/db/index.ts';
import { requests, sparePartCategories, supplierProfiles, users } from './src/db/schema.ts';
import {
  acceptTechnicianRequest,
  agreeGatePassCollection,
  buyerUpdateApprovedSpecs,
  createBuyerRequest,
  createTechnicianRequest,
  ensureSeedCategories,
  expandMatchingWave2,
  getAdminOverview,
  getAuthorizedRequestImage,
  getAuthorizedTechnicianRequestImage,
  getOrCreateAuthorizedConversation,
  getOrCreateUser,
  getTrustScoreForSupplier,
  getUserFullState,
  HttpAppError,
  listAuthorizedMessages,
  listBuyerRequests,
  listBuyerTechnicianRequests,
  listSupplierRequests,
  listTechnicianDashboardRequests,
  listTransactionsForUser,
  logAuditEvent,
  markRequestViewedBySupplier,
  purgeConversationData,
  rejectTechnicianRequest,
  selectOfferForReservation,
  sendAuthorizedMessage,
  submitSupplierOffer,
  submitSupplierParchiCheck,
  supplierConfirmOrFailReservation,
  upsertBuyerProfile,
  upsertSupplierProfile,
  upsertTechnicianProfile,
  verifyGatePassAndCompleteTransaction,
} from './src/db/queries.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ai = new GoogleGenAI({
  apiKey: process.env['GEMINI_API_KEY'],
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const ALLOWED_AUDIO_MIMES = new Set(['audio/webm', 'audio/mp4', 'audio/ogg', 'audio/wav']);

async function attachDbUser(req: AuthRequest, res: express.Response, next: express.NextFunction) {
  try {
    const uid = req.user?.uid;
    const email = req.user?.email ?? '';
    const displayName = (req.user?.name as string | undefined) ?? '';
    if (!uid) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    const dbUser = await getOrCreateUser(uid, email, displayName);
    if (dbUser.status === 'suspended') {
      res.status(403).json({ error: 'Account is suspended. Contact platform administrator.' });
      return;
    }
    req.dbUser = dbUser;
    next();
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'User lookup failed';
    res.status(500).json({ error: msg });
  }
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '10mb' }));

  // Public categories catalog
  app.get('/api/categories', async (_req, res) => {
    try {
      const cats = await ensureSeedCategories();
      res.json({ categories: cats.filter((c) => c.isActive) });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Failed to load categories';
      res.status(500).json({ error: msg });
    }
  });

  // Current authenticated user + Buyer/Supplier profiles
  app.get('/api/me', requireAuth, attachDbUser, async (req: AuthRequest, res) => {
    try {
      const state = await getUserFullState(req.dbUser!.id);
      let trustScore = null;
      if (state?.supplierProfile) {
        trustScore = await getTrustScoreForSupplier(state.supplierProfile.id);
      }
      res.json({ ...state, trustScore });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Failed to load profile';
      res.status(500).json({ error: msg });
    }
  });

  // Save Buyer Profile
  app.post('/api/profiles/buyer', requireAuth, attachDbUser, async (req: AuthRequest, res) => {
    try {
      const { companyName, plantLocation, city, latitude, longitude, contactPerson, hourlyDowntimeCostInr } =
        req.body ?? {};
      if (!companyName?.trim() || !plantLocation?.trim() || !city?.trim() || !contactPerson?.trim()) {
        res.status(400).json({ error: 'Company name, plant location, city, and contact person are required.' });
        return;
      }
      if (!Number.isFinite(Number(latitude)) || !Number.isFinite(Number(longitude))) {
        res.status(400).json({ error: 'Valid latitude and longitude coordinates are required.' });
        return;
      }
      const profile = await upsertBuyerProfile(req.dbUser!.id, {
        companyName,
        plantLocation,
        city,
        latitude: Number(latitude),
        longitude: Number(longitude),
        contactPerson,
        hourlyDowntimeCostInr: hourlyDowntimeCostInr ? Number(hourlyDowntimeCostInr) : 25000,
      });
      res.json({ profile });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Failed to save buyer profile';
      res.status(500).json({ error: msg });
    }
  });

  // Save Supplier Profile (never forces full inventory upload)
  app.post('/api/profiles/supplier', requireAuth, attachDbUser, async (req: AuthRequest, res) => {
    try {
      const {
        businessName,
        businessType,
        address,
        city,
        latitude,
        longitude,
        generalPartsText,
        categoryIds,
        notifyInApp,
        notifyHighUrgencyOnly,
        maxAlertRadiusKm,
      } = req.body ?? {};
      if (!businessName?.trim() || !businessType?.trim() || !address?.trim() || !city?.trim()) {
        res.status(400).json({ error: 'Business name, type, address, and city are required.' });
        return;
      }
      if (!Array.isArray(categoryIds) || categoryIds.length === 0) {
        res.status(400).json({ error: 'Select at least one spare-part category.' });
        return;
      }
      const profile = await upsertSupplierProfile(req.dbUser!.id, {
        businessName,
        businessType,
        address,
        city,
        latitude: Number(latitude),
        longitude: Number(longitude),
        generalPartsText: String(generalPartsText ?? ''),
        categoryIds: categoryIds.map(Number).filter(Number.isInteger),
        notifyInApp: notifyInApp !== false,
        notifyHighUrgencyOnly: Boolean(notifyHighUrgencyOnly),
        maxAlertRadiusKm: Math.max(1, Math.min(200, Number(maxAlertRadiusKm) || 30)),
      });
      res.json({ profile });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Failed to save supplier profile';
      res.status(500).json({ error: msg });
    }
  });

  // ParchiScan AI Extraction via Gemini Interactions API
  app.post('/api/parchi/extract', requireAuth, attachDbUser, async (req: AuthRequest, res) => {
    try {
      if (!process.env['GEMINI_API_KEY']) {
        res.status(503).json({
          error: 'GEMINI_API_KEY is not configured in Settings > Secrets. You can still enter specifications manually.',
        });
        return;
      }

      const { imageBase64, mimeType } = req.body ?? {};
      if (typeof imageBase64 !== 'string' || !imageBase64.trim()) {
        res.status(400).json({ error: 'Parchi image payload is required.' });
        return;
      }
      if (!ALLOWED_IMAGE_MIMES.has(mimeType)) {
        res.status(400).json({ error: 'Unsupported image format. Use JPEG, PNG, or WEBP.' });
        return;
      }
      if (imageBase64.length > 8_500_000) {
        res.status(400).json({ error: 'Image is too large (max ~6MB).' });
        return;
      }

      const cats = await ensureSeedCategories();
      const catSlugs = cats.map((c) => `${c.slug} (${c.name})`).join(', ');

      const interaction = await ai.interactions.create({
        model: 'gemini-4-hydrogen',
        store: false,
        system_instruction:
          'You are an industrial spare-parts requisition slip (parchi) OCR and specification extraction engine. ' +
          'Extract only what is clearly visible on the maintenance slip. ' +
          'CRITICAL SAFETY RULE: Never silently guess or hallucinate an unclear part number, digit, voltage, or dimension. ' +
          'If any handwritten or printed character is smudged, ambiguous (e.g., 5 vs 6, 0 vs O), clipped, or illegible, ' +
          'list that field name inside "uncertainFields" and explain the ambiguity clearly in "confidenceNotes". ' +
          `Available category slugs: ${catSlugs}.`,
        input: [
          {
            type: 'image',
            mime_type: mimeType,
            data: imageBase64,
          },
          {
            type: 'text',
            text: 'Extract all industrial spare-part specifications from this maintenance slip and flag any uncertain fields.',
          },
        ],
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              partName: { type: 'string' },
              manufacturer: { type: 'string' },
              model: { type: 'string' },
              partNumber: { type: 'string' },
              quantity: { type: 'integer' },
              dimensions: { type: 'string' },
              material: { type: 'string' },
              voltagePower: { type: 'string' },
              otherSpecs: { type: 'string' },
              suggestedCategorySlug: { type: 'string' },
              uncertainFields: {
                type: 'array',
                items: { type: 'string' },
              },
              confidenceNotes: { type: 'string' },
            },
            required: [
              'partName',
              'manufacturer',
              'model',
              'partNumber',
              'quantity',
              'dimensions',
              'material',
              'voltagePower',
              'otherSpecs',
              'uncertainFields',
              'confidenceNotes',
            ],
          },
        },
      });

      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        res.status(502).json({ error: 'Gemini did not return structured extraction output.' });
        return;
      }

      const parsed = JSON.parse(rawText);
      res.json({ extracted: parsed, model: 'gemini-4-hydrogen' });
    } catch (error) {
      console.error('[ParchiScan Error]:', error);
      const msg =
        error instanceof Error
          ? error.message
          : 'Failed to process parchi image with Gemini Vision.';
      res.status(502).json({ error: msg });
    }
  });

  // Buyer Request Creation
  app.post('/api/requests', requireAuth, attachDbUser, async (req: AuthRequest, res) => {
    try {
      if (req.dbUser!.role !== 'buyer' && req.dbUser!.role !== 'admin') {
        res.status(403).json({ error: 'Buyer role required to create requests.' });
        return;
      }

      const state = await getUserFullState(req.dbUser!.id);
      const buyerProf = state?.buyerProfile;

      const {
        categoryId,
        entryMode,
        searchRadiusKm,
        deadlineMinutes,
        hourlyDowntimeCost,
        estimatedDowntimeHours,
        buyerLat,
        buyerLng,
        buyerLocationLabel,
        image,
        extractedSpecs,
        approvedSpecs,
      } = req.body ?? {};

      if (!approvedSpecs?.partName?.trim()) {
        res.status(400).json({ error: 'Approved part name is required before submitting.' });
        return;
      }

      if (image) {
        if (!ALLOWED_IMAGE_MIMES.has(image.mimeType) || typeof image.imageDataBase64 !== 'string') {
          res.status(400).json({ error: 'Invalid parchi image attachment.' });
          return;
        }
      }

      const lat = Number(buyerLat ?? buyerProf?.latitude ?? 18.6298);
      const lng = Number(buyerLng ?? buyerProf?.longitude ?? 73.7997);
      const locLabel = String(
        buyerLocationLabel ?? buyerProf?.plantLocation ?? 'Factory Plant Location',
      );

      const created = await createBuyerRequest({
        buyerUserId: req.dbUser!.id,
        categoryId: categoryId ? Number(categoryId) : null,
        entryMode: entryMode === 'parchi_scan' ? 'parchi_scan' : 'manual',
        searchRadiusKm: Math.max(1, Math.min(200, Number(searchRadiusKm) || 15)),
        deadlineMinutes: Math.max(5, Math.min(720, Number(deadlineMinutes) || 30)),
        hourlyDowntimeCost: hourlyDowntimeCost ? Number(hourlyDowntimeCost) : null,
        estimatedDowntimeHours: estimatedDowntimeHours ? Number(estimatedDowntimeHours) : null,
        buyerLat: lat,
        buyerLng: lng,
        buyerLocationLabel: locLabel,
        image: image ?? null,
        extractedSpecs: extractedSpecs ?? null,
        approvedSpecs: {
          partName: String(approvedSpecs.partName),
          manufacturer: String(approvedSpecs.manufacturer ?? ''),
          model: String(approvedSpecs.model ?? ''),
          partNumber: String(approvedSpecs.partNumber ?? ''),
          quantity: Math.max(1, Math.round(Number(approvedSpecs.quantity) || 1)),
          dimensions: String(approvedSpecs.dimensions ?? ''),
          material: String(approvedSpecs.material ?? ''),
          voltagePower: String(approvedSpecs.voltagePower ?? ''),
          otherSpecs: String(approvedSpecs.otherSpecs ?? ''),
        },
      });

      res.status(201).json(created);
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Failed to create request';
      res.status(500).json({ error: msg });
    }
  });

  // Buyer Requests List
  app.get('/api/requests/mine', requireAuth, attachDbUser, async (req: AuthRequest, res) => {
    try {
      const list = await listBuyerRequests(req.dbUser!.id);
      res.json({ requests: list });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Failed to load requests';
      res.status(500).json({ error: msg });
    }
  });

  // Expand Progressive Search to Wave 2
  app.post('/api/requests/:id/expand', requireAuth, attachDbUser, async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      const out = await expandMatchingWave2(id, req.dbUser!.id);
      if (!out) {
        res.status(404).json({ error: 'Request not found or unauthorized.' });
        return;
      }
      res.json(out);
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Failed to expand search';
      res.status(500).json({ error: msg });
    }
  });

  // Cancel Request
  app.post('/api/requests/:id/cancel', requireAuth, attachDbUser, async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      const [row] = await db.select().from(requests).where(eq(requests.id, id));
      if (!row || (row.buyerId !== req.dbUser!.id && req.dbUser!.role !== 'admin')) {
        res.status(403).json({ error: 'Forbidden' });
        return;
      }
      const [updated] = await db
        .update(requests)
        .set({ status: 'cancelled', updatedAt: new Date() })
        .where(eq(requests.id, id))
        .returning();
      await logAuditEvent({
        actorUserId: req.dbUser!.id,
        actorRole: req.dbUser!.role,
        action: 'REQUEST_CANCELLED',
        entityType: 'request',
        entityId: id,
      });
      res.json({ request: updated });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Failed to cancel request';
      res.status(500).json({ error: msg });
    }
  });

  // Authorized Request-Specific Parchi Image Access
  app.get('/api/requests/:id/image', requireAuth, attachDbUser, async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      const result = await getAuthorizedRequestImage(id, req.dbUser!.id, req.dbUser!.role);
      if (!result.allowed) {
        res.status(result.reason === 'Forbidden' ? 403 : 404).json({ error: result.reason });
        return;
      }
      res.json({ image: result.image });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Failed to load image';
      res.status(500).json({ error: msg });
    }
  });

  // Buyer updates approved specifications (e.g. resolving supplier-flagged mismatch)
  app.patch('/api/requests/:id/approved-specs', requireAuth, attachDbUser, async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      const { approvedSpecs } = req.body ?? {};
      if (!approvedSpecs?.partName?.trim()) {
        res.status(400).json({ error: 'Part name is required.' });
        return;
      }
      const updated = await buyerUpdateApprovedSpecs({
        requestId: id,
        buyerUserId: req.dbUser!.id,
        approvedSpecs,
      });
      res.json({ approvedSpecs: updated });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Failed to update specifications';
      res.status(400).json({ error: msg });
    }
  });

  // Supplier Inbox
  app.get('/api/supplier/requests', requireAuth, attachDbUser, async (req: AuthRequest, res) => {
    try {
      const state = await getUserFullState(req.dbUser!.id);
      if (!state?.supplierProfile) {
        res.status(403).json({ error: 'Supplier profile required.' });
        return;
      }
      const list = await listSupplierRequests(state.supplierProfile.id);
      res.json({ requests: list });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Failed to load supplier inbox';
      res.status(500).json({ error: msg });
    }
  });

  // Supplier Marks Request Viewed
  app.post('/api/supplier/requests/:id/view', requireAuth, attachDbUser, async (req: AuthRequest, res) => {
    try {
      const state = await getUserFullState(req.dbUser!.id);
      if (!state?.supplierProfile) {
        res.status(403).json({ error: 'Supplier profile required.' });
        return;
      }
      const updated = await markRequestViewedBySupplier(
        Number(req.params.id),
        state.supplierProfile.id,
      );
      res.json({ notification: updated });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Failed to record view';
      res.status(500).json({ error: msg });
    }
  });

  // Supplier Parchi Verification & Availability Confirmation
  app.post('/api/supplier/requests/:id/respond', requireAuth, attachDbUser, async (req: AuthRequest, res) => {
    try {
      const state = await getUserFullState(req.dbUser!.id);
      if (!state?.supplierProfile) {
        res.status(403).json({ error: 'Supplier profile required.' });
        return;
      }
      const { parchiVerificationStatus, mismatchNote, availabilityStatus } = req.body ?? {};
      const resp = await submitSupplierParchiCheck({
        requestId: Number(req.params.id),
        supplierProfileId: state.supplierProfile.id,
        supplierUserId: req.dbUser!.id,
        parchiVerificationStatus,
        mismatchNote,
        availabilityStatus,
      });
      res.json({ response: resp });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Failed to record response';
      res.status(400).json({ error: msg });
    }
  });

  // Supplier Offer Submission
  app.post('/api/supplier/requests/:id/offers', requireAuth, attachDbUser, async (req: AuthRequest, res) => {
    try {
      const state = await getUserFullState(req.dbUser!.id);
      if (!state?.supplierProfile) {
        res.status(403).json({ error: 'Supplier profile required.' });
        return;
      }
      const {
        confirmedPartDetails,
        compatibilityType,
        availableQuantity,
        unitPrice,
        pickupLocation,
        estimatedEtaMinutes,
        remarks,
      } = req.body ?? {};

      const offer = await submitSupplierOffer({
        requestId: Number(req.params.id),
        supplierProfileId: state.supplierProfile.id,
        supplierUserId: req.dbUser!.id,
        confirmedPartDetails: String(confirmedPartDetails ?? ''),
        compatibilityType: compatibilityType ?? 'exact_match',
        availableQuantity: Number(availableQuantity),
        unitPrice: Number(unitPrice),
        pickupLocation: String(pickupLocation ?? state.supplierProfile.address),
        estimatedEtaMinutes: Number(estimatedEtaMinutes),
        remarks: String(remarks ?? ''),
      });
      res.status(201).json({ offer });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Failed to submit offer';
      res.status(400).json({ error: msg });
    }
  });

  // Buyer Selects Offer -> Reservation Pending
  app.post('/api/requests/:id/select-offer', requireAuth, attachDbUser, async (req: AuthRequest, res) => {
    try {
      const { offerId } = req.body ?? {};
      const reservation = await selectOfferForReservation(
        Number(req.params.id),
        Number(offerId),
        req.dbUser!.id,
      );
      res.status(201).json({ reservation });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Failed to select offer';
      res.status(400).json({ error: msg });
    }
  });

  // Supplier Confirms or Fails Stock Reservation
  app.post('/api/reservations/:id/confirm', requireAuth, attachDbUser, async (req: AuthRequest, res) => {
    try {
      const state = await getUserFullState(req.dbUser!.id);
      if (!state?.supplierProfile) {
        res.status(403).json({ error: 'Supplier profile required.' });
        return;
      }
      const { confirm, failureReason } = req.body ?? {};
      const result = await supplierConfirmOrFailReservation({
        reservationId: Number(req.params.id),
        supplierProfileId: state.supplierProfile.id,
        supplierUserId: req.dbUser!.id,
        confirm: Boolean(confirm),
        failureReason,
      });
      res.json(result);
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Failed to update reservation';
      res.status(400).json({ error: msg });
    }
  });

  // Buyer/Supplier Agrees on Collection Terms -> Activates QR Gate Pass
  app.post('/api/gate-passes/:id/agree', requireAuth, attachDbUser, async (req: AuthRequest, res) => {
    try {
      const gatePass = await agreeGatePassCollection(Number(req.params.id), req.dbUser!.id);
      res.json({ gatePass });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Failed to update agreement';
      res.status(400).json({ error: msg });
    }
  });

  // Server-Side QR Gate Pass Verification -> Completes Transaction & Closes Chats
  app.post('/api/gate-passes/verify', requireAuth, attachDbUser, async (req: AuthRequest, res) => {
    try {
      const { passCode, token } = req.body ?? {};
      if (!passCode?.trim() || !token?.trim()) {
        res.status(400).json({ error: 'Both pass code and verification token are required.' });
        return;
      }
      const result = await verifyGatePassAndCompleteTransaction({
        passCode: String(passCode),
        token: String(token),
        verifierUserId: req.dbUser!.id,
        verifierRole: req.dbUser!.role,
      });
      if (!result.ok) {
        res.status(400).json({ error: result.reason });
        return;
      }
      res.json(result);
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Gate pass verification failed';
      res.status(500).json({ error: msg });
    }
  });

  // Request-Specific Private Chat Endpoints
  app.post('/api/conversations', requireAuth, attachDbUser, async (req: AuthRequest, res) => {
    try {
      const { requestId, supplierProfileId } = req.body ?? {};
      const conv = await getOrCreateAuthorizedConversation(
        Number(requestId),
        Number(supplierProfileId),
        req.dbUser!.id,
      );
      res.json({ conversation: conv });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Failed to open chat';
      res.status(403).json({ error: msg });
    }
  });

  app.get('/api/conversations/:id/messages', requireAuth, attachDbUser, async (req: AuthRequest, res) => {
    try {
      const data = await listAuthorizedMessages(Number(req.params.id), req.dbUser!.id);
      res.json(data);
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Failed to load messages';
      res.status(403).json({ error: msg });
    }
  });

  app.post('/api/conversations/:id/messages', requireAuth, attachDbUser, async (req: AuthRequest, res) => {
    try {
      const { messageType, bodyText, voice } = req.body ?? {};
      if (messageType === 'voice') {
        if (!voice || !ALLOWED_AUDIO_MIMES.has(voice.mimeType)) {
          res.status(400).json({ error: 'Unsupported voice recording format.' });
          return;
        }
        if (typeof voice.audioDataBase64 !== 'string' || voice.audioDataBase64.length > 3_000_000) {
          res.status(400).json({ error: 'Voice attachment exceeds size limit.' });
          return;
        }
      }
      const message = await sendAuthorizedMessage({
        conversationId: Number(req.params.id),
        senderUserId: req.dbUser!.id,
        messageType: messageType === 'voice' ? 'voice' : 'text',
        bodyText,
        voice,
      });
      res.status(201).json({ message });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Failed to send message';
      res.status(400).json({ error: msg });
    }
  });

  // Permanent Chat & Voice Deletion (Post-Completion Retention Policy Enforcement)
  app.post('/api/conversations/:id/purge', requireAuth, attachDbUser, async (req: AuthRequest, res) => {
    try {
      const updated = await purgeConversationData(
        Number(req.params.id),
        req.dbUser!.id,
        req.dbUser!.role,
      );
      res.json({ conversation: updated });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Failed to purge chat';
      res.status(400).json({ error: msg });
    }
  });

  // Transaction History (retained independently of chat deletion)
  app.get('/api/transactions', requireAuth, attachDbUser, async (req: AuthRequest, res) => {
    try {
      const list = await listTransactionsForUser(req.dbUser!.id, req.dbUser!.role);
      res.json({ transactions: list });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Failed to load transactions';
      res.status(500).json({ error: msg });
    }
  });

  // Admin Console Endpoints (strict server-side RBAC)
  app.get('/api/admin/overview', requireAuth, attachDbUser, async (req: AuthRequest, res) => {
    try {
      if (req.dbUser!.role !== 'admin') {
        res.status(403).json({ error: 'Administrator privileges required.' });
        return;
      }
      const overview = await getAdminOverview();
      res.json(overview);
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Failed to load admin overview';
      res.status(500).json({ error: msg });
    }
  });

  app.post('/api/admin/users/:id/status', requireAuth, attachDbUser, async (req: AuthRequest, res) => {
    try {
      if (req.dbUser!.role !== 'admin') {
        res.status(403).json({ error: 'Administrator privileges required.' });
        return;
      }
      const { status } = req.body ?? {};
      if (!['active', 'suspended', 'flagged'].includes(status)) {
        res.status(400).json({ error: 'Invalid status' });
        return;
      }
      const [updated] = await db
        .update(users)
        .set({ status, updatedAt: new Date() })
        .where(eq(users.id, Number(req.params.id)))
        .returning();
      await logAuditEvent({
        actorUserId: req.dbUser!.id,
        actorRole: 'admin',
        action: 'USER_STATUS_CHANGED',
        entityType: 'user',
        entityId: req.params.id,
        details: { status },
      });
      res.json({ user: updated });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Failed to update user status';
      res.status(500).json({ error: msg });
    }
  });

  app.post('/api/admin/suppliers/:id/verify', requireAuth, attachDbUser, async (req: AuthRequest, res) => {
    try {
      if (req.dbUser!.role !== 'admin') {
        res.status(403).json({ error: 'Administrator privileges required.' });
        return;
      }
      const { isVerified, isReported } = req.body ?? {};
      const [updated] = await db
        .update(supplierProfiles)
        .set({
          isVerified: isVerified !== undefined ? Boolean(isVerified) : undefined,
          isReported: isReported !== undefined ? Boolean(isReported) : undefined,
        })
        .where(eq(supplierProfiles.id, Number(req.params.id)))
        .returning();
      res.json({ supplier: updated });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Failed to update supplier';
      res.status(500).json({ error: msg });
    }
  });

  app.post('/api/admin/categories', requireAuth, attachDbUser, async (req: AuthRequest, res) => {
    try {
      if (req.dbUser!.role !== 'admin') {
        res.status(403).json({ error: 'Administrator privileges required.' });
        return;
      }
      const { name, description } = req.body ?? {};
      if (!name?.trim()) {
        res.status(400).json({ error: 'Category name is required.' });
        return;
      }
      const slug = name
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');
      const [cat] = await db
        .insert(sparePartCategories)
        .values({ name: name.trim(), slug, description: String(description ?? '').trim() })
        .returning();
      res.status(201).json({ category: cat });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Failed to create category';
      res.status(400).json({ error: msg });
    }
  });

  // Save Technician Profile (never auto-verifies credentials)
  app.post('/api/profiles/technician', requireAuth, attachDbUser, async (req: AuthRequest, res) => {
    try {
      const { fullName, specialty, city, phone, isAvailable } = req.body ?? {};
      if (!fullName?.trim() || !specialty?.trim() || !city?.trim()) {
        res.status(400).json({ error: 'Full name, specialty, and city are required.' });
        return;
      }
      const profile = await upsertTechnicianProfile(req.dbUser!.id, {
        fullName: String(fullName),
        specialty: String(specialty),
        city: String(city),
        phone: typeof phone === 'string' ? phone : null,
        isAvailable: isAvailable !== false,
      });
      res.json({ profile });
    } catch (error) {
      if (error instanceof HttpAppError) {
        res.status(error.status).json({ error: error.message });
        return;
      }
      const msg = error instanceof Error ? error.message : 'Failed to save technician profile';
      res.status(500).json({ error: msg });
    }
  });

  // Buyer: Create Emergency Technician Request (only when expired with zero confirmed offers)
  app.post('/api/technician-requests', requireAuth, attachDbUser, async (req: AuthRequest, res) => {
    try {
      if (req.dbUser!.role !== 'buyer' && req.dbUser!.role !== 'admin') {
        res.status(403).json({ error: 'Buyer role required to request an emergency technician.' });
        return;
      }
      const {
        linkedRequestId,
        problemDescription,
        factoryLocation,
        imageMimeType,
        imageDataBase64,
      } = req.body ?? {};
      const parsedLinkedId = Number(linkedRequestId);
      if (!Number.isInteger(parsedLinkedId) || parsedLinkedId <= 0) {
        res.status(400).json({ error: 'A valid linked spare-part request ID is required.' });
        return;
      }
      const created = await createTechnicianRequest({
        linkedRequestId: parsedLinkedId,
        buyerUserId: req.dbUser!.id,
        actorRole: req.dbUser!.role,
        problemDescription: String(problemDescription ?? ''),
        factoryLocation: String(factoryLocation ?? ''),
        imageMimeType: typeof imageMimeType === 'string' ? imageMimeType : null,
        imageDataBase64: typeof imageDataBase64 === 'string' ? imageDataBase64 : null,
      });
      res.status(201).json({ technicianRequest: created });
    } catch (error) {
      if (error instanceof HttpAppError) {
        res.status(error.status).json({ error: error.message });
        return;
      }
      const msg = error instanceof Error ? error.message : 'Failed to create technician request';
      res.status(500).json({ error: msg });
    }
  });

  // Buyer: List own Emergency Technician Requests
  app.get(
    '/api/technician-requests/mine',
    requireAuth,
    attachDbUser,
    async (req: AuthRequest, res) => {
      try {
        if (req.dbUser!.role !== 'buyer' && req.dbUser!.role !== 'admin') {
          res.status(403).json({ error: 'Buyer role required.' });
          return;
        }
        const list = await listBuyerTechnicianRequests(req.dbUser!.id, req.dbUser!.role);
        res.json({ technicianRequests: list });
      } catch (error) {
        const msg = error instanceof Error ? error.message : 'Failed to load technician requests';
        res.status(500).json({ error: msg });
      }
    },
  );

  // Technician: List open, accepted, and rejected jobs (authenticated technicians only)
  app.get('/api/technician/requests', requireAuth, attachDbUser, async (req: AuthRequest, res) => {
    try {
      if (req.dbUser!.role !== 'technician') {
        res.status(403).json({ error: 'Authenticated technician role required.' });
        return;
      }
      const state = await getUserFullState(req.dbUser!.id);
      if (!state?.technicianProfile) {
        res.status(403).json({ error: 'Complete your technician profile first.' });
        return;
      }
      const queues = await listTechnicianDashboardRequests(state.technicianProfile.id);
      res.json(queues);
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Failed to load technician queue';
      res.status(500).json({ error: msg });
    }
  });

  // Authorized image read for optional technician request photo
  app.get(
    '/api/technician-requests/:id/image',
    requireAuth,
    attachDbUser,
    async (req: AuthRequest, res) => {
      try {
        const id = Number(req.params.id);
        if (!Number.isInteger(id) || id <= 0) {
          res.status(400).json({ error: 'Invalid request ID.' });
          return;
        }
        if (req.dbUser!.role === 'technician') {
          const state = await getUserFullState(req.dbUser!.id);
          if (!state?.technicianProfile) {
            res.status(403).json({ error: 'Complete your technician profile first.' });
            return;
          }
        }
        const img = await getAuthorizedTechnicianRequestImage(
          id,
          req.dbUser!.id,
          req.dbUser!.role,
        );
        if (!img) {
          res.status(404).json({ error: 'Image not found.' });
          return;
        }
        res.json(img);
      } catch (error) {
        if (error instanceof HttpAppError) {
          res.status(error.status).json({ error: error.message });
          return;
        }
        const msg = error instanceof Error ? error.message : 'Failed to load image';
        res.status(500).json({ error: msg });
      }
    },
  );

  // Technician: Atomically accept an open request with required ETA + optional phone/note
  app.post(
    '/api/technician/requests/:id/accept',
    requireAuth,
    attachDbUser,
    async (req: AuthRequest, res) => {
      try {
        if (req.dbUser!.role !== 'technician') {
          res.status(403).json({ error: 'Authenticated technician role required.' });
          return;
        }
        const state = await getUserFullState(req.dbUser!.id);
        if (!state?.technicianProfile) {
          res.status(403).json({ error: 'Complete your technician profile first.' });
          return;
        }
        const id = Number(req.params.id);
        if (!Number.isInteger(id) || id <= 0) {
          res.status(400).json({ error: 'Invalid technician request ID.' });
          return;
        }
        const { etaMinutes, phone, note } = req.body ?? {};
        const accepted = await acceptTechnicianRequest({
          techRequestId: id,
          technicianProfileId: state.technicianProfile.id,
          actorUserId: req.dbUser!.id,
          etaMinutes,
          phone,
          note,
        });
        res.json({ technicianRequest: accepted });
      } catch (error) {
        if (error instanceof HttpAppError) {
          res.status(error.status).json({ error: error.message });
          return;
        }
        const msg = error instanceof Error ? error.message : 'Failed to accept request';
        res.status(500).json({ error: msg });
      }
    },
  );

  // Technician: Record per-technician decline (transitions to all_rejected when every eligible tech declines)
  app.post(
    '/api/technician/requests/:id/reject',
    requireAuth,
    attachDbUser,
    async (req: AuthRequest, res) => {
      try {
        if (req.dbUser!.role !== 'technician') {
          res.status(403).json({ error: 'Authenticated technician role required.' });
          return;
        }
        const state = await getUserFullState(req.dbUser!.id);
        if (!state?.technicianProfile) {
          res.status(403).json({ error: 'Complete your technician profile first.' });
          return;
        }
        const id = Number(req.params.id);
        if (!Number.isInteger(id) || id <= 0) {
          res.status(400).json({ error: 'Invalid technician request ID.' });
          return;
        }
        const result = await rejectTechnicianRequest({
          techRequestId: id,
          technicianProfileId: state.technicianProfile.id,
          actorUserId: req.dbUser!.id,
        });
        res.json(result);
      } catch (error) {
        if (error instanceof HttpAppError) {
          res.status(error.status).json({ error: error.message });
          return;
        }
        const msg = error instanceof Error ? error.message : 'Failed to reject request';
        res.status(500).json({ error: msg });
      }
    },
  );

  // Vite dev middleware or production static serving
  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const PORT = 3000;
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`UptimeOS server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start UptimeOS server:', err);
  process.exit(1);
});
