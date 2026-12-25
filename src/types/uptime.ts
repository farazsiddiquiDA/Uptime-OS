export type UserRole = 'buyer' | 'supplier' | 'technician' | 'admin';

export interface AppUser {
  id: number;
  uid: string;
  email: string;
  displayName: string;
  role: UserRole;
  status: string;
}

export interface BuyerProfile {
  id: number;
  userId: number;
  companyName: string;
  plantLocation: string;
  city: string;
  latitude: number;
  longitude: number;
  contactPerson: string;
  hourlyDowntimeCostInr: number | null;
}

export interface SupplierProfile {
  id: number;
  userId: number;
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
  isVerified: boolean;
  isReported: boolean;
  reportReason: string | null;
}

export interface Category {
  id: number;
  name: string;
  slug: string;
  description: string;
  isActive: boolean;
}

export interface TrustScore {
  score: number | null;
  hasEnoughData: boolean;
  responseRatePct: number | null;
  fulfilmentRatePct: number | null;
  stockAccuracyPct: number | null;
  cancellationRatePct: number | null;
  avgResponseMinutes: number | null;
}

export interface ExtractedSpecs {
  partName: string;
  manufacturer: string;
  model: string;
  partNumber: string;
  quantity: number;
  dimensions: string;
  material: string;
  voltagePower: string;
  otherSpecs: string;
  uncertainFieldsJson?: string;
  uncertainFields?: string[];
  confidenceNotes?: string;
  rawModel?: string;
  suggestedCategorySlug?: string;
}

export interface ApprovedSpecs {
  partName: string;
  manufacturer: string;
  model: string;
  partNumber: string;
  quantity: number;
  dimensions: string;
  material: string;
  voltagePower: string;
  otherSpecs: string;
  buyerCorrectedFieldsJson?: string;
}

export interface RequestNotificationItem {
  id: number;
  requestId: number;
  supplierProfileId: number;
  supplierName: string;
  supplierCity: string;
  matchScore: number;
  distanceKm: number;
  waveNumber: number;
  status: string;
  notifiedAt: string;
  deliveredAt: string | null;
  viewedAt: string | null;
  respondedAt: string | null;
}

export interface SupplierResponseItem {
  id: number;
  requestId: number;
  supplierProfileId: number;
  parchiVerificationStatus: 'verified_match' | 'mismatch_flagged' | 'clarification_needed';
  mismatchNote: string | null;
  mismatchResolvedByBuyer: boolean;
  availabilityStatus: 'confirmed_available' | 'declined' | 'clarifying';
}

export interface OfferItem {
  id: number;
  requestId: number;
  supplierProfileId: number;
  supplierName: string;
  supplierCity: string;
  supplierBusinessType: string;
  confirmedPartDetails: string;
  compatibilityType: 'exact_match' | 'verified_alternative' | 'needs_verification';
  availableQuantity: number;
  unitPrice: number;
  totalPrice: number;
  pickupLocation: string;
  estimatedEtaMinutes: number;
  remarks: string;
  status: string;
  distanceKm: number | null;
  trustScore: TrustScore | null;
  createdAt: string;
}

export interface ReservationItem {
  id: number;
  requestId: number;
  offerId: number;
  buyerId: number;
  supplierProfileId: number;
  status: 'pending_supplier_confirm' | 'reserved' | 'failed' | 'fulfilled' | 'cancelled';
  failureReason: string | null;
  reservedAt: string | null;
  expiresAt: string | null;
  fulfilledAt: string | null;
}

export interface GatePassItem {
  id: number;
  passCode: string;
  requestId: number;
  reservationId: number;
  buyerAgreed: boolean;
  supplierAgreed: boolean;
  partSummary: string;
  quantity: number;
  buyerLabel: string;
  supplierLabel: string;
  collectionLocation: string;
  validUntil: string;
  status: 'awaiting_agreement' | 'active' | 'verified_collected' | 'expired' | 'revoked';
  verifiedAt: string | null;
  qrToken: string | null;
}

export interface ConversationItem {
  id: number;
  requestId: number;
  buyerId: number;
  supplierProfileId: number;
  status: 'open' | 'closed_pending_deletion' | 'deleted';
  closedAt: string | null;
  scheduledDeleteAt: string | null;
  deletedAt: string | null;
}

export interface ChatMessageItem {
  id: number;
  conversationId: number;
  senderUserId: number;
  senderRole: 'buyer' | 'supplier';
  messageType: 'text' | 'voice';
  bodyText: string;
  createdAt: string;
  voice: {
    id: number;
    mimeType: string;
    audioDataBase64: string;
    durationSeconds: number;
  } | null;
}

export interface RequestBundle {
  request: {
    id: number;
    requestCode: string;
    buyerId: number;
    categoryId: number | null;
    status: string;
    entryMode: string;
    searchRadiusKm: number;
    deadlineMinutes: number;
    expiresAt: string;
    hourlyDowntimeCost: number | null;
    estimatedDowntimeHours: number | null;
    buyerLat: number;
    buyerLng: number;
    buyerLocationLabel: string;
    selectedOfferId: number | null;
    waveNumber: number;
    createdAt: string;
  };
  category: Category | null;
  approvedSpecs: ApprovedSpecs | null;
  extractedSpecs: ExtractedSpecs | null;
  hasImage: boolean;
  demoImageDataUrl?: string | null;
  notifications: RequestNotificationItem[];
  responses: SupplierResponseItem[];
  offers: OfferItem[];
  reservations: ReservationItem[];
  gatePasses: GatePassItem[];
  conversations: ConversationItem[];
  myNotification?: RequestNotificationItem | null;
}

export interface TransactionItem {
  id: number;
  transactionCode: string;
  requestId: number;
  reservationId: number;
  offerId: number;
  buyerId: number;
  supplierProfileId: number;
  partSummary: string;
  quantity: number;
  totalPrice: number;
  status: string;
  completedAt: string;
}

export interface TechnicianProfile {
  id: number;
  userId: number;
  fullName: string;
  specialty: string;
  city: string;
  phone: string | null;
  isAvailable: boolean;
  isVerified: boolean;
  createdAt?: string;
}

export type TechnicianRequestStatus = 'open' | 'accepted' | 'all_rejected' | 'cancelled';

export interface TechnicianRequestItem {
  id: number;
  requestCode: string;
  linkedRequestId: number;
  linkedRequestCode?: string | null;
  linkedPartName?: string | null;
  linkedPartNumber?: string | null;
  buyerId: number;
  problemDescription: string;
  factoryLocation: string;
  hasImage: boolean;
  demoImageDataUrl?: string | null;
  status: TechnicianRequestStatus;
  acceptedTechnicianProfileId: number | null;
  acceptedTechnician: {
    id: number;
    fullName: string;
    specialty: string;
    city: string;
    phone: string | null;
    isVerified: boolean;
  } | null;
  etaMinutes: number | null;
  technicianPhone: string | null;
  technicianNote: string | null;
  acceptedAt: string | null;
  rejectedByMe?: boolean;
  rejectionCount?: number;
  createdAt: string;
  updatedAt: string;
}
