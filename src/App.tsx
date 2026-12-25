import { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, type User as FirebaseUser } from 'firebase/auth';
import { LogOut, RefreshCw } from 'lucide-react';
import { auth, authFetch, logOut, signInWithGoogle } from './lib/firebase';
import {
  computeBuyerCorrectedFields,
  computeSupplierTrustScore,
  evaluateGatePassVerification,
  hashVerificationSecret,
  isRequestEligibleForTechnician,
  rankAndFilterSuppliers,
  shouldTransitionToAllRejected,
  validateOfferSubmission,
  validateTechnicianAcceptInput,
  validateTechnicianImageBase64,
  validateVoiceDuration,
} from './lib/uptimeLogic';
import { createInitialDemoState, type DemoSandboxState } from './lib/demoStore';
import type {
  AppUser,
  BuyerProfile,
  Category,
  ChatMessageItem,
  RequestBundle,
  SupplierProfile,
  TechnicianProfile,
  TechnicianRequestItem,
  TransactionItem,
  TrustScore,
} from './types/uptime';
import { LandingPage } from './components/LandingPage';
import { OnboardingView } from './components/OnboardingView';
import { BuyerDashboard } from './components/BuyerDashboard';
import { SupplierDashboard } from './components/SupplierDashboard';
import { TechnicianDashboard } from './components/TechnicianDashboard';
import { AdminDashboard } from './components/AdminDashboard';
import { LanguageToggle } from './components/LanguageToggle';
import { useLanguage } from './lib/i18nContext';

export default function App() {
  const { t, tStatus } = useLanguage();
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // Live authenticated Cloud SQL state
  const [categories, setCategories] = useState<Category[]>([]);
  const [dbUser, setDbUser] = useState<AppUser | null>(null);
  const [buyerProfile, setBuyerProfile] = useState<BuyerProfile | null>(null);
  const [supplierProfile, setSupplierProfile] = useState<SupplierProfile | null>(null);
  const [technicianProfile, setTechnicianProfile] = useState<TechnicianProfile | null>(null);
  const [trustScore, setTrustScore] = useState<TrustScore | null>(null);
  const [buyerRequests, setBuyerRequests] = useState<RequestBundle[]>([]);
  const [buyerTechRequests, setBuyerTechRequests] = useState<TechnicianRequestItem[]>([]);
  const [supplierRequests, setSupplierRequests] = useState<RequestBundle[]>([]);
  const [techQueue, setTechQueue] = useState<{
    open: TechnicianRequestItem[];
    accepted: TechnicianRequestItem[];
    rejected: TechnicianRequestItem[];
  }>({ open: [], accepted: [], rejected: [] });
  const [transactions, setTransactions] = useState<TransactionItem[]>([]);
  const [adminOverview, setAdminOverview] = useState<any | null>(null);
  const [loadingData, setLoadingData] = useState(false);

  // Clearly-labelled Demo Sandbox mode (including ?autostart=1 for automated checks)
  const [demoState, setDemoState] = useState<DemoSandboxState | null>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('autostart') === '1') {
        return createInitialDemoState();
      }
    }
    return null;
  });
  const demoStateRef = useRef<DemoSandboxState | null>(demoState);
  demoStateRef.current = demoState;

  // Store demo gate pass secrets in-memory so QR verification uses the same strict logic
  const [demoPassSecrets, setDemoPassSecrets] = useState<Record<string, string>>({});

  useEffect(() => {
    fetch('/api/categories')
      .then((r) => r.json())
      .then((data) => {
        if (Array.isArray(data.categories)) setCategories(data.categories);
      })
      .catch(() => {});

    const unsub = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
    });
    return () => unsub();
  }, []);

  const loadAuthenticatedWorkspace = useCallback(async () => {
    if (!firebaseUser) return;
    setLoadingData(true);
    try {
      const meRes = await authFetch('/api/me');
      if (!meRes.ok) {
        const err = await meRes.json().catch(() => ({}));
        throw new Error(err.error || 'Failed to load account profile');
      }
      const meData = await meRes.json();
      setDbUser(meData.user);
      setBuyerProfile(meData.buyerProfile);
      setSupplierProfile(meData.supplierProfile);
      setTechnicianProfile(meData.technicianProfile ?? null);
      setTrustScore(meData.trustScore ?? null);

      const txnRes = await authFetch('/api/transactions');
      if (txnRes.ok) {
        const txnJson = await txnRes.json();
        setTransactions(txnJson.transactions ?? []);
      }

      if (meData.user.role === 'admin') {
        const adminRes = await authFetch('/api/admin/overview');
        if (adminRes.ok) setAdminOverview(await adminRes.json());
      } else if (meData.user.role === 'technician' && meData.technicianProfile) {
        const tqRes = await authFetch('/api/technician/requests');
        if (tqRes.ok) {
          const tqJson = await tqRes.json();
          setTechQueue({
            open: tqJson.open ?? [],
            accepted: tqJson.accepted ?? [],
            rejected: tqJson.rejected ?? [],
          });
        }
      } else if (meData.supplierProfile) {
        const supRes = await authFetch('/api/supplier/requests');
        if (supRes.ok) {
          const supJson = await supRes.json();
          setSupplierRequests(supJson.requests ?? []);
        }
      } else if (meData.buyerProfile) {
        const [reqRes, techMineRes] = await Promise.all([
          authFetch('/api/requests/mine'),
          authFetch('/api/technician-requests/mine'),
        ]);
        if (reqRes.ok) {
          const reqJson = await reqRes.json();
          setBuyerRequests(reqJson.requests ?? []);
        }
        if (techMineRes.ok) {
          const techJson = await techMineRes.json();
          setBuyerTechRequests(techJson.technicianRequests ?? []);
        }
      }
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Failed to connect to workspace');
    } finally {
      setLoadingData(false);
    }
  }, [firebaseUser]);

  useEffect(() => {
    if (firebaseUser) {
      setDemoState(null);
      loadAuthenticatedWorkspace();
    } else {
      setDbUser(null);
      setBuyerProfile(null);
      setSupplierProfile(null);
      setTechnicianProfile(null);
      setBuyerTechRequests([]);
      setTechQueue({ open: [], accepted: [], rejected: [] });
    }
  }, [firebaseUser, loadAuthenticatedWorkspace]);

  const handleGoogleSignIn = async () => {
    setAuthError(null);
    setSigningIn(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Google sign-in was cancelled or failed.');
    } finally {
      setSigningIn(false);
    }
  };

  // ========================
  // DEMO SANDBOX HANDLERS
  // ========================
  if (demoState) {
    const activeRole = demoState.activeRole;

    const demoHandlers = {
      extractImage: async (_base64: string, _mimeType: string) => ({
        model: 'demo-sandbox-ocr',
        extracted: {
          partName: 'Deep Groove Ball Bearing',
          manufacturer: 'SKF',
          model: '6205-2RS',
          partNumber: '6205-2RS',
          quantity: 4,
          dimensions: '25x52x15 mm',
          material: 'Chrome Steel',
          voltagePower: '',
          otherSpecs: 'Uploaded Slip (Demo Sandbox Extraction)',
          uncertainFields: ['partNumber'],
          confidenceNotes:
            'Demo Sandbox OCR active. Sign in with Google for live Gemini Vision extraction.',
        },
      }),
      createRequest: async (payload: any) => {
        const newId = Math.max(500, ...demoState.requests.map((r) => r.request.id)) + 1;
        const code = `REQ-2026-${4110 + newId}`;
        const matches = rankAndFilterSuppliers({
          buyerLat: payload.buyerLat,
          buyerLng: payload.buyerLng,
          searchRadiusKm: payload.searchRadiusKm,
          categoryId: payload.categoryId,
          specs: payload.approvedSpecs,
          suppliers: demoState.suppliersList.map((s) => ({
            id: s.id,
            businessName: s.businessName,
            latitude: s.latitude,
            longitude: s.longitude,
            categoryIds: s.categoryIds,
            generalPartsText: s.generalPartsText,
            maxAlertRadiusKm: s.maxAlertRadiusKm,
            notifyInApp: s.notifyInApp,
            trustScore: 92,
          })),
        });

        const wave1 = matches.filter((m) => m.waveNumber === 1);
        const nowIso = new Date().toISOString();
        const bundle: RequestBundle = {
          request: {
            id: newId,
            requestCode: code,
            buyerId: demoState.buyerUser.id,
            categoryId: payload.categoryId,
            status: 'searching',
            entryMode: payload.entryMode,
            searchRadiusKm: payload.searchRadiusKm,
            deadlineMinutes: payload.deadlineMinutes,
            expiresAt: new Date(Date.now() + payload.deadlineMinutes * 60000).toISOString(),
            hourlyDowntimeCost: payload.hourlyDowntimeCost,
            estimatedDowntimeHours: payload.estimatedDowntimeHours,
            buyerLat: payload.buyerLat,
            buyerLng: payload.buyerLng,
            buyerLocationLabel: payload.buyerLocationLabel,
            selectedOfferId: null,
            waveNumber: 1,
            createdAt: nowIso,
          },
          category: demoState.categories.find((c) => c.id === payload.categoryId) ?? null,
          extractedSpecs: payload.extractedSpecs,
          approvedSpecs: {
            ...payload.approvedSpecs,
            buyerCorrectedFieldsJson: JSON.stringify(
              computeBuyerCorrectedFields(payload.extractedSpecs, payload.approvedSpecs),
            ),
          },
          hasImage: Boolean(payload.image),
          demoImageDataUrl: payload.image
            ? `data:${payload.image.mimeType};base64,${payload.image.imageDataBase64}`
            : null,
          notifications: wave1.map((m, i) => {
            const sup = demoState.suppliersList.find((s) => s.id === m.supplierId)!;
            return {
              id: newId * 10 + i,
              requestId: newId,
              supplierProfileId: sup.id,
              supplierName: sup.businessName,
              supplierCity: sup.city,
              matchScore: m.matchScore,
              distanceKm: m.distanceKm,
              waveNumber: 1,
              status: 'delivered',
              notifiedAt: nowIso,
              deliveredAt: nowIso,
              viewedAt: null,
              respondedAt: null,
            };
          }),
          responses: [],
          offers: [],
          reservations: [],
          gatePasses: [],
          conversations: [],
        };

        setDemoState((prev) =>
          prev
            ? {
                ...prev,
                requests: [bundle, ...prev.requests],
                auditLogs: [
                  {
                    id: Date.now(),
                    actorRole: 'buyer',
                    action: 'REQUEST_CREATED',
                    entityType: 'request',
                    entityId: code,
                    createdAt: nowIso,
                  },
                  ...prev.auditLogs,
                ],
              }
            : prev,
        );
      },
      expandWave2: async (requestId: number) => {
        setDemoState((prev) => {
          if (!prev) return prev;
          return {
            ...prev,
            requests: prev.requests.map((b) =>
              b.request.id === requestId
                ? { ...b, request: { ...b.request, waveNumber: 2 } }
                : b,
            ),
          };
        });
      },
      cancelRequest: async (requestId: number) => {
        setDemoState((prev) =>
          prev
            ? {
                ...prev,
                requests: prev.requests.map((b) =>
                  b.request.id === requestId
                    ? { ...b, request: { ...b.request, status: 'cancelled' } }
                    : b,
                ),
              }
            : prev,
        );
      },
      resolveSpecs: async (requestId: number, specs: any) => {
        setDemoState((prev) =>
          prev
            ? {
                ...prev,
                requests: prev.requests.map((b) =>
                  b.request.id === requestId
                    ? {
                        ...b,
                        approvedSpecs: { ...specs },
                        responses: b.responses.map((r) => ({
                          ...r,
                          mismatchResolvedByBuyer: true,
                        })),
                      }
                    : b,
                ),
              }
            : prev,
        );
      },
      respondParchi: async (requestId: number, payload: any) => {
        setDemoState((prev) => {
          if (!prev) return prev;
          const supId = prev.supplierProfile.id;
          return {
            ...prev,
            requests: prev.requests.map((b) => {
              if (b.request.id !== requestId) return b;
              const others = b.responses.filter((r) => r.supplierProfileId !== supId);
              return {
                ...b,
                responses: [
                  ...others,
                  {
                    id: Date.now(),
                    requestId,
                    supplierProfileId: supId,
                    parchiVerificationStatus: payload.parchiVerificationStatus,
                    mismatchNote: payload.mismatchNote ?? null,
                    mismatchResolvedByBuyer: false,
                    availabilityStatus: payload.availabilityStatus,
                  },
                ],
                notifications: b.notifications.map((n) =>
                  n.supplierProfileId === supId
                    ? { ...n, status: 'responded', respondedAt: new Date().toISOString() }
                    : n,
                ),
              };
            }),
          };
        });
      },
      submitOffer: async (requestId: number, payload: any) => {
        const bundle = demoState.requests.find((b) => b.request.id === requestId);
        const resp = bundle?.responses.find(
          (r) => r.supplierProfileId === demoState.supplierProfile.id,
        );
        const check = validateOfferSubmission({
          availabilityStatus: resp?.availabilityStatus ?? '',
          ...payload,
        });
        if (!check.valid) throw new Error(check.error);

        setDemoState((prev) => {
          if (!prev) return prev;
          return {
            ...prev,
            requests: prev.requests.map((b) => {
              if (b.request.id !== requestId) return b;
              return {
                ...b,
                request: { ...b.request, status: 'offers_received' },
                offers: [
                  ...b.offers,
                  {
                    id: Date.now(),
                    requestId,
                    supplierProfileId: prev.supplierProfile.id,
                    supplierName: prev.supplierProfile.businessName,
                    supplierCity: prev.supplierProfile.city,
                    supplierBusinessType: prev.supplierProfile.businessType,
                    confirmedPartDetails: payload.confirmedPartDetails,
                    compatibilityType: payload.compatibilityType,
                    availableQuantity: payload.availableQuantity,
                    unitPrice: payload.unitPrice,
                    totalPrice: check.totalPrice,
                    pickupLocation: payload.pickupLocation,
                    estimatedEtaMinutes: payload.estimatedEtaMinutes,
                    remarks: payload.remarks ?? '',
                    status: 'active',
                    distanceKm: 3.4,
                    trustScore: computeSupplierTrustScore({
                      deliveredCount: 10,
                      respondedCount: 9,
                      avgResponseMinutes: 4.2,
                      confirmedStockCount: 8,
                      accurateStockCount: 8,
                      reservedCount: 6,
                      fulfilledCount: 6,
                      cancelledAfterAcceptCount: 0,
                    }),
                    createdAt: new Date().toISOString(),
                  },
                ],
              };
            }),
          };
        });
      },
      selectOffer: async (requestId: number, offerId: number) => {
        setDemoState((prev) => {
          if (!prev) return prev;
          return {
            ...prev,
            requests: prev.requests.map((b) => {
              if (b.request.id !== requestId) return b;
              const offer = b.offers.find((o) => o.id === offerId)!;
              return {
                ...b,
                request: {
                  ...b.request,
                  status: 'reservation_pending',
                  selectedOfferId: offerId,
                },
                offers: b.offers.map((o) =>
                  o.id === offerId ? { ...o, status: 'selected' } : o,
                ),
                reservations: [
                  ...b.reservations,
                  {
                    id: Date.now(),
                    requestId,
                    offerId,
                    buyerId: prev.buyerUser.id,
                    supplierProfileId: offer.supplierProfileId,
                    status: 'pending_supplier_confirm',
                    failureReason: null,
                    reservedAt: null,
                    expiresAt: null,
                    fulfilledAt: null,
                  },
                ],
              };
            }),
          };
        });
      },
      confirmReservation: async (
        reservationId: number,
        confirm: boolean,
        failureReason?: string,
      ) => {
        const passCode = `GP-2026-${Math.floor(10000 + Math.random() * 90000)}`;
        const secret = `demo_tok_${Math.random().toString(36).slice(2, 12)}`;
        if (confirm) {
          setDemoPassSecrets((p) => ({ ...p, [passCode]: secret }));
        }

        setDemoState((prev) => {
          if (!prev) return prev;
          return {
            ...prev,
            requests: prev.requests.map((b) => {
              const targetRes = b.reservations.find((r) => r.id === reservationId);
              if (!targetRes) return b;

              if (!confirm) {
                const remainingActive = b.offers.some(
                  (o) => o.id !== targetRes.offerId && o.status === 'active',
                );
                return {
                  ...b,
                  request: {
                    ...b.request,
                    status: remainingActive ? 'offers_received' : 'searching',
                    selectedOfferId: null,
                  },
                  offers: b.offers.map((o) =>
                    o.id === targetRes.offerId ? { ...o, status: 'withdrawn' } : o,
                  ),
                  reservations: b.reservations.map((r) =>
                    r.id === reservationId
                      ? { ...r, status: 'failed', failureReason: failureReason || 'Unavailable' }
                      : r,
                  ),
                };
              }

              const offer = b.offers.find((o) => o.id === targetRes.offerId)!;
              const nowIso = new Date().toISOString();
              const validUntil = new Date(Date.now() + 4 * 3600 * 1000).toISOString();
              return {
                ...b,
                request: { ...b.request, status: 'reserved' },
                offers: b.offers.map((o) =>
                  o.id === targetRes.offerId
                    ? { ...o, status: 'reserved' }
                    : o.status === 'active'
                    ? { ...o, status: 'rejected' }
                    : o,
                ),
                reservations: b.reservations.map((r) =>
                  r.id === reservationId
                    ? { ...r, status: 'reserved', reservedAt: nowIso, expiresAt: validUntil }
                    : r,
                ),
                gatePasses: [
                  ...b.gatePasses,
                  {
                    id: Date.now(),
                    passCode,
                    requestId: b.request.id,
                    reservationId,
                    buyerAgreed: false,
                    supplierAgreed: true,
                    partSummary: offer.confirmedPartDetails,
                    quantity: offer.availableQuantity,
                    buyerLabel: prev.buyerProfile.companyName,
                    supplierLabel: prev.supplierProfile.businessName,
                    collectionLocation: offer.pickupLocation,
                    validUntil,
                    status: 'awaiting_agreement',
                    verifiedAt: null,
                    qrToken: null,
                  },
                ],
              };
            }),
          };
        });
      },
      agreeGatePass: async (gatePassId: number) => {
        setDemoState((prev) => {
          if (!prev) return prev;
          return {
            ...prev,
            requests: prev.requests.map((b) => ({
              ...b,
              gatePasses: b.gatePasses.map((gp) => {
                if (gp.id !== gatePassId) return gp;
                const buyerAgreed = gp.buyerAgreed || prev.activeRole === 'buyer';
                const supplierAgreed = gp.supplierAgreed || prev.activeRole === 'supplier';
                const active = buyerAgreed && supplierAgreed;
                return {
                  ...gp,
                  buyerAgreed,
                  supplierAgreed,
                  status: active ? 'active' : gp.status,
                  qrToken: active ? demoPassSecrets[gp.passCode] ?? 'demo_verified_tok' : null,
                };
              }),
            })),
          };
        });
      },
      verifyGatePass: async (passCode: string, token: string) => {
        let matchedBundle: RequestBundle | undefined;
        let matchedPass: any;
        for (const b of demoState.requests) {
          const gp = b.gatePasses.find(
            (g) => g.passCode.toUpperCase() === passCode.trim().toUpperCase(),
          );
          if (gp) {
            matchedBundle = b;
            matchedPass = gp;
            break;
          }
        }
        if (!matchedPass || !matchedBundle) throw new Error('Gate pass code not found.');
        const expected = demoPassSecrets[matchedPass.passCode] ?? matchedPass.qrToken ?? '';
        const check = evaluateGatePassVerification({
          passCode: matchedPass.passCode,
          providedCode: passCode,
          providedSecret: token,
          expectedSecretHash: hashVerificationSecret(expected),
          status: matchedPass.status,
          buyerAgreed: matchedPass.buyerAgreed,
          supplierAgreed: matchedPass.supplierAgreed,
          validUntil: new Date(matchedPass.validUntil),
        });
        if (!check.ok) throw new Error(check.reason);

        const nowIso = new Date().toISOString();
        const offer = matchedBundle.offers.find(
          (o) => o.id === matchedBundle!.request.selectedOfferId,
        );
        const txnCode = `TXN-2026-${Math.floor(10000 + Math.random() * 90000)}`;

        setDemoState((prev) => {
          if (!prev) return prev;
          return {
            ...prev,
            transactions: [
              {
                id: Date.now(),
                transactionCode: txnCode,
                requestId: matchedBundle!.request.id,
                reservationId: matchedPass.reservationId,
                offerId: offer?.id ?? 0,
                buyerId: prev.buyerUser.id,
                supplierProfileId: prev.supplierProfile.id,
                partSummary: matchedPass.partSummary,
                quantity: matchedPass.quantity,
                totalPrice: offer?.totalPrice ?? 0,
                status: 'completed',
                completedAt: nowIso,
              },
              ...prev.transactions,
            ],
            requests: prev.requests.map((b) => {
              if (b.request.id !== matchedBundle!.request.id) return b;
              return {
                ...b,
                request: { ...b.request, status: 'fulfilled' },
                gatePasses: b.gatePasses.map((g) =>
                  g.id === matchedPass.id
                    ? { ...g, status: 'verified_collected', verifiedAt: nowIso }
                    : g,
                ),
                conversations: b.conversations.map((c) => ({
                  ...c,
                  status: 'closed_pending_deletion',
                  closedAt: nowIso,
                  scheduledDeleteAt: new Date(Date.now() + 86400000).toISOString(),
                })),
              };
            }),
          };
        });
        return `Gate pass ${matchedPass.passCode} verified! Transaction ${txnCode} recorded and chat closed for scheduled deletion.`;
      },
      openChat: async (requestId: number, supplierProfileId: number) => {
        const current = demoStateRef.current;
        if (!current) return Date.now();
        const bundle = current.requests.find((b) => b.request.id === requestId);
        const existing = bundle?.conversations.find(
          (c) => c.supplierProfileId === supplierProfileId,
        );
        if (existing) return existing.id;
        const newConvId = Date.now();
        const next: DemoSandboxState = {
          ...current,
          requests: current.requests.map((b) =>
            b.request.id === requestId
              ? {
                  ...b,
                  conversations: [
                    ...b.conversations,
                    {
                      id: newConvId,
                      requestId,
                      buyerId: b.request.buyerId,
                      supplierProfileId,
                      status: 'open',
                      closedAt: null,
                      scheduledDeleteAt: null,
                      deletedAt: null,
                    },
                  ],
                }
              : b,
          ),
        };
        demoStateRef.current = next;
        setDemoState(next);
        return newConvId;
      },
      loadMessages: async (convId: number) =>
        demoStateRef.current?.messagesByConv[convId] ?? [],
      sendText: async (convId: number, text: string) => {
        const current = demoStateRef.current;
        if (!current) return;
        const role = current.activeRole === 'supplier' ? 'supplier' : 'buyer';
        const msg: ChatMessageItem = {
          id: Date.now(),
          conversationId: convId,
          senderUserId: role === 'buyer' ? current.buyerUser.id : current.supplierUser.id,
          senderRole: role,
          messageType: 'text',
          bodyText: text,
          createdAt: new Date().toISOString(),
          voice: null,
        };
        const next: DemoSandboxState = {
          ...current,
          messagesByConv: {
            ...current.messagesByConv,
            [convId]: [...(current.messagesByConv[convId] ?? []), msg],
          },
        };
        demoStateRef.current = next;
        setDemoState(next);
      },
      sendVoice: async (
        convId: number,
        voice: { mimeType: string; audioDataBase64: string; durationSeconds: number },
      ) => {
        if (!validateVoiceDuration(voice.durationSeconds)) {
          throw new Error('Voice messages cannot exceed 60 seconds.');
        }
        const current = demoStateRef.current;
        if (!current) return;
        const role = current.activeRole === 'supplier' ? 'supplier' : 'buyer';
        const msg: ChatMessageItem = {
          id: Date.now(),
          conversationId: convId,
          senderUserId: role === 'buyer' ? current.buyerUser.id : current.supplierUser.id,
          senderRole: role,
          messageType: 'voice',
          bodyText: '',
          createdAt: new Date().toISOString(),
          voice: { id: Date.now(), ...voice },
        };
        const next: DemoSandboxState = {
          ...current,
          messagesByConv: {
            ...current.messagesByConv,
            [convId]: [...(current.messagesByConv[convId] ?? []), msg],
          },
        };
        demoStateRef.current = next;
        setDemoState(next);
      },
      purgeChat: async (convId: number) => {
        const current = demoStateRef.current;
        if (!current) return;
        const nextMsgs = { ...current.messagesByConv };
        delete nextMsgs[convId];
        const next: DemoSandboxState = {
          ...current,
          messagesByConv: nextMsgs,
          requests: current.requests.map((b) => ({
            ...b,
            conversations: b.conversations.map((c) =>
              c.id === convId
                ? { ...c, status: 'deleted', deletedAt: new Date().toISOString() }
                : c,
            ),
          })),
        };
        demoStateRef.current = next;
        setDemoState(next);
      },
      createTechRequest: async (payload: {
        linkedRequestId: number;
        problemDescription: string;
        factoryLocation: string;
        imageMimeType: string | null;
        imageDataBase64: string | null;
      }) => {
        const current = demoStateRef.current;
        if (!current) return;
        const bundle = current.requests.find((b) => b.request.id === payload.linkedRequestId);
        if (!bundle) throw new Error('Linked spare-part request not found.');
        const eligibleCheck = isRequestEligibleForTechnician({
          requestStatus: bundle.request.status,
          expiresAtIso: bundle.request.expiresAt,
          offers: bundle.offers.map((o) => ({ status: o.status })),
          existingTechRequests: current.technicianRequests.filter(
            (tr) => tr.linkedRequestId === payload.linkedRequestId,
          ),
        });
        if (!eligibleCheck.isExpiredNoOffers) {
          throw new Error(
            'Emergency technician can only be requested after a spare-part search expires with no confirmed offers.',
          );
        }
        if (eligibleCheck.hasActiveTechRequest) {
          throw new Error(
            'An active emergency technician request already exists for this spare-part search.',
          );
        }
        const imgCheck = validateTechnicianImageBase64({
          mimeType: payload.imageMimeType,
          base64Data: payload.imageDataBase64,
        });
        if (!imgCheck.ok) throw new Error(imgCheck.error);

        const nowIso = new Date().toISOString();
        const newId = Math.max(900, ...current.technicianRequests.map((r) => r.id)) + 1;
        const requestCode = `TECH-2026-${newId}`;
        const created: TechnicianRequestItem = {
          id: newId,
          requestCode,
          linkedRequestId: bundle.request.id,
          linkedRequestCode: bundle.request.requestCode,
          linkedPartName: bundle.approvedSpecs?.partName ?? null,
          linkedPartNumber: bundle.approvedSpecs?.partNumber ?? null,
          buyerId: current.buyerUser.id,
          problemDescription: payload.problemDescription.trim(),
          factoryLocation: payload.factoryLocation.trim(),
          hasImage: imgCheck.hasImage,
          demoImageDataUrl: imgCheck.hasImage
            ? `data:${imgCheck.mimeType};base64,${imgCheck.cleanBase64}`
            : null,
          status: 'open',
          acceptedTechnicianProfileId: null,
          acceptedTechnician: null,
          etaMinutes: null,
          technicianPhone: null,
          technicianNote: null,
          acceptedAt: null,
          createdAt: nowIso,
          updatedAt: nowIso,
          rejectedByMe: false,
        };
        const next: DemoSandboxState = {
          ...current,
          technicianRequests: [created, ...current.technicianRequests],
          auditLogs: [
            {
              id: Date.now(),
              actorRole: 'buyer',
              action: 'TECH_REQUEST_CREATED',
              entityType: 'technician_request',
              entityId: requestCode,
              createdAt: nowIso,
            },
            ...current.auditLogs,
          ],
        };
        demoStateRef.current = next;
        setDemoState(next);
      },
      acceptTechRequest: async (
        techRequestId: number,
        payload: { etaMinutes: number; phone: string | null; note: string | null },
      ) => {
        const current = demoStateRef.current;
        if (!current) return;
        const valid = validateTechnicianAcceptInput(payload);
        if (!valid.ok) throw new Error(valid.error);
        const target = current.technicianRequests.find((r) => r.id === techRequestId);
        if (!target) throw new Error('Technician request not found.');
        if (target.status !== 'open') {
          throw new Error('This technician request is no longer open.');
        }
        const nowIso = new Date().toISOString();
        const next: DemoSandboxState = {
          ...current,
          technicianRequests: current.technicianRequests.map((r) =>
            r.id === techRequestId
              ? {
                  ...r,
                  status: 'accepted',
                  acceptedTechnicianProfileId: current.technicianProfile.id,
                  acceptedTechnician: { ...current.technicianProfile },
                  etaMinutes: valid.etaMinutes,
                  technicianPhone: valid.phone,
                  technicianNote: valid.note,
                  acceptedAt: nowIso,
                  updatedAt: nowIso,
                }
              : r,
          ),
          auditLogs: [
            {
              id: Date.now(),
              actorRole: 'technician',
              action: 'TECH_REQUEST_ACCEPTED',
              entityType: 'technician_request',
              entityId: target.requestCode,
              createdAt: nowIso,
            },
            ...current.auditLogs,
          ],
        };
        demoStateRef.current = next;
        setDemoState(next);
      },
      rejectTechRequest: async (techRequestId: number) => {
        const current = demoStateRef.current;
        if (!current) return;
        const target = current.technicianRequests.find((r) => r.id === techRequestId);
        if (!target) throw new Error('Technician request not found.');
        if (target.status !== 'open') {
          throw new Error('This technician request is no longer open.');
        }
        const alreadyRejected = current.technicianRejections.some(
          (rej) =>
            rej.technicianRequestId === techRequestId &&
            rej.technicianProfileId === current.technicianProfile.id,
        );
        const nextRejections = alreadyRejected
          ? current.technicianRejections
          : [
              ...current.technicianRejections,
              { technicianRequestId: techRequestId, technicianProfileId: current.technicianProfile.id },
            ];
        const rejectionCount = nextRejections.filter(
          (rej) => rej.technicianRequestId === techRequestId,
        ).length;
        const allRejected = shouldTransitionToAllRejected({
          activeEligibleTechnicianCount: current.technicianProfile.isAvailable ? 1 : 0,
          rejectionCount,
        });
        const nowIso = new Date().toISOString();
        const next: DemoSandboxState = {
          ...current,
          technicianRejections: nextRejections,
          technicianRequests: current.technicianRequests.map((r) =>
            r.id === techRequestId
              ? {
                  ...r,
                  status: allRejected ? 'all_rejected' : r.status,
                  updatedAt: nowIso,
                }
              : r,
          ),
          auditLogs: [
            {
              id: Date.now(),
              actorRole: 'technician',
              action: allRejected ? 'TECH_REQUEST_ALL_REJECTED' : 'TECH_REQUEST_REJECTED',
              entityType: 'technician_request',
              entityId: target.requestCode,
              createdAt: nowIso,
            },
            ...current.auditLogs,
          ],
        };
        demoStateRef.current = next;
        setDemoState(next);
      },
      fetchDemoTechImage: async (techRequestId: number) =>
        demoStateRef.current?.technicianRequests.find((r) => r.id === techRequestId)
          ?.demoImageDataUrl ?? null,
    };

    const supplierInbox = demoState.requests.filter((b) =>
      b.notifications.some((n) => n.supplierProfileId === demoState.supplierProfile.id),
    );

    return (
      <div className="min-h-screen bg-slate-50">
        {/* Clearly labelled Demo Banner + Workspace Header */}
        <div className="border-b border-amber-300 bg-amber-50 px-4 py-2 text-xs text-amber-950 sm:px-6">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
            <span>
              <strong>{t('app.demoLabel')}</strong> {t('app.demoBody')}
            </span>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleGoogleSignIn}
                className="rounded bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                {t('common.signInGoogle')}
              </button>
              <button
                type="button"
                onClick={() => setDemoState(null)}
                className="rounded border border-amber-400 bg-white px-2.5 py-1 text-[11px] font-semibold text-amber-950 hover:bg-amber-100 whitespace-nowrap shrink-0"
              >
                {t('app.exitDemo')}
              </button>
            </div>
          </div>
        </div>

        <header className="border-b border-slate-200 bg-white">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2.5 px-4 py-3 sm:gap-3 sm:px-6 sm:py-3.5">
            <span className="order-1 text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 sm:order-none">
              UptimeOS
            </span>

            <div className="order-3 flex w-full items-center justify-between gap-1 rounded-lg bg-slate-100 p-1 sm:order-none sm:w-auto sm:justify-start">
              {(['buyer', 'supplier', 'technician', 'admin'] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() =>
                    setDemoState((prev) => (prev ? { ...prev, activeRole: r } : prev))
                  }
                  className={`flex-1 rounded-md px-2 py-1.5 text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 sm:flex-none sm:px-3 sm:text-xs ${
                    activeRole === r
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <span className="sm:hidden">{tStatus(r)}</span>
                  <span className="hidden sm:inline">
                    {r === 'buyer'
                      ? t('app.roleViewBuyer')
                      : r === 'supplier'
                      ? t('app.roleViewSupplier')
                      : r === 'technician'
                      ? t('app.roleViewTechnician')
                      : t('app.roleViewAdmin')}
                  </span>
                </button>
              ))}
            </div>

            <div className="order-2 flex items-center gap-3 shrink-0 sm:order-none">
              <LanguageToggle />
              <span className="hidden lg:inline text-xs text-slate-500 whitespace-nowrap">
                {activeRole === 'buyer'
                  ? demoState.buyerProfile.companyName
                  : activeRole === 'supplier'
                  ? demoState.supplierProfile.businessName
                  : activeRole === 'technician'
                  ? demoState.technicianProfile.fullName
                  : demoState.adminUser.displayName}
              </span>
            </div>
          </div>
        </header>

        <main className="mx-auto max-w-6xl px-6 py-6">
          {activeRole === 'buyer' ? (
            <BuyerDashboard
              requests={demoState.requests}
              transactions={demoState.transactions}
              categories={demoState.categories}
              buyerLocationLabel={demoState.buyerProfile.plantLocation}
              buyerLat={demoState.buyerProfile.latitude}
              buyerLng={demoState.buyerProfile.longitude}
              defaultHourlyDowntimeCost={demoState.buyerProfile.hourlyDowntimeCostInr ?? 25000}
              isDemoMode={true}
              onExtractImage={demoHandlers.extractImage}
              onCreateRequest={demoHandlers.createRequest}
              onExpandWave2={demoHandlers.expandWave2}
              onCancelRequest={demoHandlers.cancelRequest}
              onResolveMismatchSpecs={demoHandlers.resolveSpecs}
              onSelectOffer={demoHandlers.selectOffer}
              onAgreeGatePass={demoHandlers.agreeGatePass}
              onOpenChat={demoHandlers.openChat}
              onLoadChatMessages={demoHandlers.loadMessages}
              onSendChatText={demoHandlers.sendText}
              onSendChatVoice={demoHandlers.sendVoice}
              onPurgeChat={demoHandlers.purgeChat}
              onFetchRequestImage={async (rid) =>
                demoState.requests.find((r) => r.request.id === rid)?.demoImageDataUrl ?? null
              }
              technicianRequests={demoState.technicianRequests}
              onCreateTechRequest={demoHandlers.createTechRequest}
              onFetchTechImage={demoHandlers.fetchDemoTechImage}
            />
          ) : activeRole === 'supplier' ? (
            <SupplierDashboard
              supplierProfile={demoState.supplierProfile}
              trustScore={computeSupplierTrustScore({
                deliveredCount: 10,
                respondedCount: 9,
                avgResponseMinutes: 4.2,
                confirmedStockCount: 8,
                accurateStockCount: 8,
                reservedCount: 6,
                fulfilledCount: 6,
                cancelledAfterAcceptCount: 0,
              })}
              requests={supplierInbox}
              transactions={demoState.transactions}
              onMarkViewed={async () => {}}
              onRespondParchi={demoHandlers.respondParchi}
              onSubmitOffer={demoHandlers.submitOffer}
              onConfirmReservation={demoHandlers.confirmReservation}
              onAgreeGatePass={demoHandlers.agreeGatePass}
              onVerifyGatePass={demoHandlers.verifyGatePass}
              onOpenChat={demoHandlers.openChat}
              onLoadChatMessages={demoHandlers.loadMessages}
              onSendChatText={demoHandlers.sendText}
              onSendChatVoice={demoHandlers.sendVoice}
              onPurgeChat={demoHandlers.purgeChat}
              onFetchRequestImage={async (rid) =>
                demoState.requests.find((r) => r.request.id === rid)?.demoImageDataUrl ?? null
              }
            />
          ) : activeRole === 'technician' ? (
            <TechnicianDashboard
              profile={demoState.technicianProfile}
              openRequests={demoState.technicianRequests.filter(
                (r) =>
                  r.status === 'open' &&
                  !demoState.technicianRejections.some(
                    (rej) =>
                      rej.technicianRequestId === r.id &&
                      rej.technicianProfileId === demoState.technicianProfile.id,
                  ),
              )}
              acceptedRequests={demoState.technicianRequests.filter(
                (r) =>
                  r.status === 'accepted' &&
                  r.acceptedTechnicianProfileId === demoState.technicianProfile.id,
              )}
              rejectedRequests={demoState.technicianRequests.filter((r) =>
                demoState.technicianRejections.some(
                  (rej) =>
                    rej.technicianRequestId === r.id &&
                    rej.technicianProfileId === demoState.technicianProfile.id,
                ),
              )}
              isDemoMode={true}
              onAcceptRequest={demoHandlers.acceptTechRequest}
              onRejectRequest={demoHandlers.rejectTechRequest}
              onFetchTechImage={demoHandlers.fetchDemoTechImage}
            />
          ) : (
            <AdminDashboard
              users={demoState.usersList}
              suppliers={demoState.suppliersList}
              requests={demoState.requests}
              transactions={demoState.transactions}
              categories={demoState.categories}
              auditLogs={demoState.auditLogs}
              onToggleUserStatus={async (uid, st) => {
                setDemoState((prev) =>
                  prev
                    ? {
                        ...prev,
                        usersList: prev.usersList.map((u) =>
                          u.id === uid ? { ...u, status: st } : u,
                        ),
                      }
                    : prev,
                );
              }}
              onVerifySupplier={async (sid, isVerified, isReported) => {
                setDemoState((prev) =>
                  prev
                    ? {
                        ...prev,
                        suppliersList: prev.suppliersList.map((s) =>
                          s.id === sid ? { ...s, isVerified, isReported } : s,
                        ),
                      }
                    : prev,
                );
              }}
              onCreateCategory={async (name, description) => {
                setDemoState((prev) =>
                  prev
                    ? {
                        ...prev,
                        categories: [
                          ...prev.categories,
                          {
                            id: Date.now(),
                            name,
                            slug: name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
                            description,
                            isActive: true,
                          },
                        ],
                      }
                    : prev,
                );
              }}
            />
          )}
        </main>
      </div>
    );
  }

  // ========================
  // AUTHENTICATED LIVE MODE
  // ========================
  if (!authReady) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm text-slate-600">
        {t('common.loading')}
      </div>
    );
  }

  if (!firebaseUser) {
    return (
      <LandingPage
        onGoogleSignIn={handleGoogleSignIn}
        onLaunchDemo={(role) => {
          const initial = createInitialDemoState();
          initial.activeRole = role;
          setDemoState(initial);
        }}
        signingIn={signingIn}
        authError={authError}
      />
    );
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-4">
            <span className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
              UptimeOS
            </span>
            <span className="hidden sm:inline text-xs text-slate-500 whitespace-nowrap">
              {t('app.workspaceRole', { role: tStatus(dbUser?.role ?? 'buyer') })}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <LanguageToggle />
            <button
              type="button"
              onClick={loadAuthenticatedWorkspace}
              disabled={loadingData}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loadingData ? 'animate-spin' : ''}`} />
              {t('common.refresh')}
            </button>
            <span className="hidden md:inline text-xs text-slate-600">{firebaseUser.email}</span>
            <button
              type="button"
              onClick={() => logOut()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <LogOut className="h-3.5 w-3.5" />
              {t('common.signOut')}
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-6 py-6">
        {authError && (
          <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800">
            {authError}
          </div>
        )}

        {!dbUser ? (
          <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600">
            {t('common.connectingWorkspace')}
          </div>
        ) : dbUser.role === 'admin' && adminOverview ? (
          <AdminDashboard
            users={adminOverview.users ?? []}
            suppliers={adminOverview.suppliers ?? []}
            requests={adminOverview.requests ?? []}
            transactions={adminOverview.transactions ?? []}
            categories={adminOverview.categories ?? categories}
            auditLogs={adminOverview.auditLogs ?? []}
            onToggleUserStatus={async (uid, status) => {
              await authFetch(`/api/admin/users/${uid}/status`, {
                method: 'POST',
                body: JSON.stringify({ status }),
              });
              await loadAuthenticatedWorkspace();
            }}
            onVerifySupplier={async (sid, isVerified, isReported) => {
              await authFetch(`/api/admin/suppliers/${sid}/verify`, {
                method: 'POST',
                body: JSON.stringify({ isVerified, isReported }),
              });
              await loadAuthenticatedWorkspace();
            }}
            onCreateCategory={async (name, description) => {
              await authFetch('/api/admin/categories', {
                method: 'POST',
                body: JSON.stringify({ name, description }),
              });
              await loadAuthenticatedWorkspace();
            }}
          />
        ) : !buyerProfile && !supplierProfile && !technicianProfile ? (
          <OnboardingView
            userEmail={dbUser.email}
            userDisplayName={dbUser.displayName}
            categories={categories}
            onSaveBuyer={async (data) => {
              const res = await authFetch('/api/profiles/buyer', {
                method: 'POST',
                body: JSON.stringify(data),
              });
              if (!res.ok) {
                const err = await res.json().catch(() => ({}));
                throw new Error(err.error || 'Failed to save buyer profile');
              }
              await loadAuthenticatedWorkspace();
            }}
            onSaveSupplier={async (data) => {
              const res = await authFetch('/api/profiles/supplier', {
                method: 'POST',
                body: JSON.stringify(data),
              });
              if (!res.ok) {
                const err = await res.json().catch(() => ({}));
                throw new Error(err.error || 'Failed to save supplier profile');
              }
              await loadAuthenticatedWorkspace();
            }}
            onSaveTechnician={async (data) => {
              const res = await authFetch('/api/profiles/technician', {
                method: 'POST',
                body: JSON.stringify(data),
              });
              if (!res.ok) {
                const err = await res.json().catch(() => ({}));
                throw new Error(err.error || 'Failed to save technician profile');
              }
              await loadAuthenticatedWorkspace();
            }}
          />
        ) : technicianProfile && dbUser.role === 'technician' ? (
          <TechnicianDashboard
            profile={technicianProfile}
            openRequests={techQueue.open}
            acceptedRequests={techQueue.accepted}
            rejectedRequests={techQueue.rejected}
            isDemoMode={false}
            onAcceptRequest={async (id, payload) => {
              const res = await authFetch(`/api/technician/requests/${id}/accept`, {
                method: 'POST',
                body: JSON.stringify(payload),
              });
              if (!res.ok) {
                const err = await res.json().catch(() => ({}));
                throw new Error(err.error || 'Failed to accept request');
              }
              await loadAuthenticatedWorkspace();
            }}
            onRejectRequest={async (id) => {
              const res = await authFetch(`/api/technician/requests/${id}/reject`, {
                method: 'POST',
              });
              if (!res.ok) {
                const err = await res.json().catch(() => ({}));
                throw new Error(err.error || 'Failed to reject request');
              }
              await loadAuthenticatedWorkspace();
            }}
            onFetchTechImage={async (id) => {
              const res = await authFetch(`/api/technician-requests/${id}/image`);
              if (!res.ok) return null;
              const data = await res.json();
              return data.mimeType && data.base64Data
                ? `data:${data.mimeType};base64,${data.base64Data}`
                : null;
            }}
          />
        ) : supplierProfile ? (
          <SupplierDashboard
            supplierProfile={supplierProfile}
            trustScore={trustScore}
            requests={supplierRequests}
            transactions={transactions}
            onMarkViewed={async (rid) => {
              await authFetch(`/api/supplier/requests/${rid}/view`, { method: 'POST' });
            }}
            onRespondParchi={async (rid, payload) => {
              const res = await authFetch(`/api/supplier/requests/${rid}/respond`, {
                method: 'POST',
                body: JSON.stringify(payload),
              });
              if (!res.ok) throw new Error((await res.json()).error || 'Response failed');
              await loadAuthenticatedWorkspace();
            }}
            onSubmitOffer={async (rid, payload) => {
              const res = await authFetch(`/api/supplier/requests/${rid}/offers`, {
                method: 'POST',
                body: JSON.stringify(payload),
              });
              if (!res.ok) throw new Error((await res.json()).error || 'Offer failed');
              await loadAuthenticatedWorkspace();
            }}
            onConfirmReservation={async (resId, confirm, failureReason) => {
              const res = await authFetch(`/api/reservations/${resId}/confirm`, {
                method: 'POST',
                body: JSON.stringify({ confirm, failureReason }),
              });
              if (!res.ok) throw new Error((await res.json()).error || 'Reservation update failed');
              await loadAuthenticatedWorkspace();
            }}
            onAgreeGatePass={async (gpId) => {
              const res = await authFetch(`/api/gate-passes/${gpId}/agree`, { method: 'POST' });
              if (!res.ok) throw new Error((await res.json()).error || 'Agreement failed');
              await loadAuthenticatedWorkspace();
            }}
            onVerifyGatePass={async (passCode, token) => {
              const res = await authFetch('/api/gate-passes/verify', {
                method: 'POST',
                body: JSON.stringify({ passCode, token }),
              });
              const data = await res.json();
              if (!res.ok) throw new Error(data.error || 'Verification failed');
              await loadAuthenticatedWorkspace();
              return `Verified! Transaction ${data.transaction.transactionCode} completed and chat scheduled for deletion.`;
            }}
            onOpenChat={async (requestId, supplierProfileId) => {
              const res = await authFetch('/api/conversations', {
                method: 'POST',
                body: JSON.stringify({ requestId, supplierProfileId }),
              });
              const data = await res.json();
              if (!res.ok) throw new Error(data.error || 'Cannot open chat');
              return data.conversation.id;
            }}
            onLoadChatMessages={async (convId) => {
              const res = await authFetch(`/api/conversations/${convId}/messages`);
              const data = await res.json();
              return data.messages ?? [];
            }}
            onSendChatText={async (convId, bodyText) => {
              const res = await authFetch(`/api/conversations/${convId}/messages`, {
                method: 'POST',
                body: JSON.stringify({ messageType: 'text', bodyText }),
              });
              if (!res.ok) throw new Error((await res.json()).error || 'Failed to send');
            }}
            onSendChatVoice={async (convId, voice) => {
              const res = await authFetch(`/api/conversations/${convId}/messages`, {
                method: 'POST',
                body: JSON.stringify({ messageType: 'voice', voice }),
              });
              if (!res.ok) throw new Error((await res.json()).error || 'Failed to send voice');
            }}
            onPurgeChat={async (convId) => {
              const res = await authFetch(`/api/conversations/${convId}/purge`, {
                method: 'POST',
              });
              if (!res.ok) throw new Error((await res.json()).error || 'Purge failed');
              await loadAuthenticatedWorkspace();
            }}
            onFetchRequestImage={async (rid) => {
              const res = await authFetch(`/api/requests/${rid}/image`);
              if (!res.ok) return null;
              const data = await res.json();
              return data.image
                ? `data:${data.image.mimeType};base64,${data.image.imageDataBase64}`
                : null;
            }}
          />
        ) : (
          <BuyerDashboard
            requests={buyerRequests}
            transactions={transactions}
            categories={categories}
            buyerLocationLabel={buyerProfile?.plantLocation ?? 'Factory Plant'}
            buyerLat={buyerProfile?.latitude ?? 18.6298}
            buyerLng={buyerProfile?.longitude ?? 73.7997}
            defaultHourlyDowntimeCost={buyerProfile?.hourlyDowntimeCostInr ?? 25000}
            isDemoMode={false}
            onExtractImage={async (imageBase64, mimeType) => {
              const res = await authFetch('/api/parchi/extract', {
                method: 'POST',
                body: JSON.stringify({ imageBase64, mimeType }),
              });
              const data = await res.json();
              if (!res.ok) throw new Error(data.error || 'ParchiScan extraction failed');
              return data;
            }}
            onCreateRequest={async (payload) => {
              const res = await authFetch('/api/requests', {
                method: 'POST',
                body: JSON.stringify(payload),
              });
              if (!res.ok) throw new Error((await res.json()).error || 'Request creation failed');
              await loadAuthenticatedWorkspace();
            }}
            onExpandWave2={async (rid) => {
              await authFetch(`/api/requests/${rid}/expand`, { method: 'POST' });
              await loadAuthenticatedWorkspace();
            }}
            onCancelRequest={async (rid) => {
              await authFetch(`/api/requests/${rid}/cancel`, { method: 'POST' });
              await loadAuthenticatedWorkspace();
            }}
            onResolveMismatchSpecs={async (rid, approvedSpecs) => {
              const res = await authFetch(`/api/requests/${rid}/approved-specs`, {
                method: 'PATCH',
                body: JSON.stringify({ approvedSpecs }),
              });
              if (!res.ok) throw new Error((await res.json()).error || 'Update failed');
              await loadAuthenticatedWorkspace();
            }}
            onSelectOffer={async (rid, offerId) => {
              const res = await authFetch(`/api/requests/${rid}/select-offer`, {
                method: 'POST',
                body: JSON.stringify({ offerId }),
              });
              if (!res.ok) throw new Error((await res.json()).error || 'Select offer failed');
              await loadAuthenticatedWorkspace();
            }}
            onAgreeGatePass={async (gpId) => {
              const res = await authFetch(`/api/gate-passes/${gpId}/agree`, { method: 'POST' });
              if (!res.ok) throw new Error((await res.json()).error || 'Agreement failed');
              await loadAuthenticatedWorkspace();
            }}
            onOpenChat={async (requestId, supplierProfileId) => {
              const res = await authFetch('/api/conversations', {
                method: 'POST',
                body: JSON.stringify({ requestId, supplierProfileId }),
              });
              const data = await res.json();
              if (!res.ok) throw new Error(data.error || 'Cannot open chat');
              return data.conversation.id;
            }}
            onLoadChatMessages={async (convId) => {
              const res = await authFetch(`/api/conversations/${convId}/messages`);
              const data = await res.json();
              return data.messages ?? [];
            }}
            onSendChatText={async (convId, bodyText) => {
              const res = await authFetch(`/api/conversations/${convId}/messages`, {
                method: 'POST',
                body: JSON.stringify({ messageType: 'text', bodyText }),
              });
              if (!res.ok) throw new Error((await res.json()).error || 'Failed to send');
            }}
            onSendChatVoice={async (convId, voice) => {
              const res = await authFetch(`/api/conversations/${convId}/messages`, {
                method: 'POST',
                body: JSON.stringify({ messageType: 'voice', voice }),
              });
              if (!res.ok) throw new Error((await res.json()).error || 'Failed to send voice');
            }}
            onPurgeChat={async (convId) => {
              const res = await authFetch(`/api/conversations/${convId}/purge`, {
                method: 'POST',
              });
              if (!res.ok) throw new Error((await res.json()).error || 'Purge failed');
              await loadAuthenticatedWorkspace();
            }}
            onFetchRequestImage={async (rid) => {
              const res = await authFetch(`/api/requests/${rid}/image`);
              if (!res.ok) return null;
              const data = await res.json();
              return data.image
                ? `data:${data.image.mimeType};base64,${data.image.imageDataBase64}`
                : null;
            }}
            technicianRequests={buyerTechRequests}
            onCreateTechRequest={async (payload) => {
              const res = await authFetch('/api/technician-requests', {
                method: 'POST',
                body: JSON.stringify(payload),
              });
              if (!res.ok) {
                const err = await res.json().catch(() => ({}));
                throw new Error(err.error || 'Failed to create emergency technician request');
              }
              await loadAuthenticatedWorkspace();
            }}
            onFetchTechImage={async (id) => {
              const res = await authFetch(`/api/technician-requests/${id}/image`);
              if (!res.ok) return null;
              const data = await res.json();
              return data.mimeType && data.base64Data
                ? `data:${data.mimeType};base64,${data.base64Data}`
                : null;
            }}
          />
        )}
      </main>
    </div>
  );
}
