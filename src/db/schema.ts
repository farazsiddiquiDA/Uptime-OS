import { relations, sql } from 'drizzle-orm';
import {
  boolean,
  doublePrecision,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  displayName: text('display_name').notNull().default(''),
  role: text('role').notNull().default('buyer'), // 'buyer' | 'supplier' | 'technician' | 'admin'
  status: text('status').notNull().default('active'), // 'active' | 'suspended' | 'flagged'
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const buyerProfiles = pgTable('buyer_profiles', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  companyName: text('company_name').notNull(),
  plantLocation: text('plant_location').notNull(),
  city: text('city').notNull(),
  latitude: doublePrecision('latitude').notNull(),
  longitude: doublePrecision('longitude').notNull(),
  contactPerson: text('contact_person').notNull(),
  hourlyDowntimeCostInr: doublePrecision('hourly_downtime_cost_inr').default(25000),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const supplierProfiles = pgTable('supplier_profiles', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  businessName: text('business_name').notNull(),
  businessType: text('business_type').notNull(), // 'Dealer' | 'Distributor' | 'Repair Shop' | 'Factory Surplus'
  address: text('address').notNull(),
  city: text('city').notNull(),
  latitude: doublePrecision('latitude').notNull(),
  longitude: doublePrecision('longitude').notNull(),
  generalPartsText: text('general_parts_text').notNull().default(''),
  notifyInApp: boolean('notify_in_app').notNull().default(true),
  notifyHighUrgencyOnly: boolean('notify_high_urgency_only').notNull().default(false),
  maxAlertRadiusKm: integer('max_alert_radius_km').notNull().default(30),
  isVerified: boolean('is_verified').notNull().default(false),
  isReported: boolean('is_reported').notNull().default(false),
  reportReason: text('report_reason'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const sparePartCategories = pgTable('spare_part_categories', {
  id: serial('id').primaryKey(),
  name: text('name').notNull().unique(),
  slug: text('slug').notNull().unique(),
  description: text('description').notNull().default(''),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const supplierCategories = pgTable(
  'supplier_categories',
  {
    id: serial('id').primaryKey(),
    supplierId: integer('supplier_id')
      .references(() => supplierProfiles.id, { onDelete: 'cascade' })
      .notNull(),
    categoryId: integer('category_id')
      .references(() => sparePartCategories.id, { onDelete: 'cascade' })
      .notNull(),
  },
  (table) => [uniqueIndex('supplier_category_unique_idx').on(table.supplierId, table.categoryId)],
);

export const requests = pgTable('requests', {
  id: serial('id').primaryKey(),
  requestCode: text('request_code').notNull().unique(),
  buyerId: integer('buyer_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  categoryId: integer('category_id').references(() => sparePartCategories.id),
  status: text('status').notNull().default('searching'), // 'searching' | 'offers_received' | 'reservation_pending' | 'reserved' | 'fulfilled' | 'expired' | 'cancelled'
  entryMode: text('entry_mode').notNull().default('manual'), // 'parchi_scan' | 'manual'
  searchRadiusKm: integer('search_radius_km').notNull().default(15),
  deadlineMinutes: integer('deadline_minutes').notNull().default(30),
  expiresAt: timestamp('expires_at').notNull(),
  hourlyDowntimeCost: doublePrecision('hourly_downtime_cost'),
  estimatedDowntimeHours: doublePrecision('estimated_downtime_hours'),
  buyerLat: doublePrecision('buyer_lat').notNull(),
  buyerLng: doublePrecision('buyer_lng').notNull(),
  buyerLocationLabel: text('buyer_location_label').notNull(),
  selectedOfferId: integer('selected_offer_id'),
  waveNumber: integer('wave_number').notNull().default(1),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const requestImages = pgTable('request_images', {
  id: serial('id').primaryKey(),
  requestId: integer('request_id')
    .references(() => requests.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  mimeType: text('mime_type').notNull(),
  imageDataBase64: text('image_data_base64').notNull(),
  rotationDeg: integer('rotation_deg').notNull().default(0),
  cropRectJson: text('crop_rect_json'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const extractedSpecifications = pgTable('extracted_specifications', {
  id: serial('id').primaryKey(),
  requestId: integer('request_id')
    .references(() => requests.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  partName: text('part_name').default(''),
  manufacturer: text('manufacturer').default(''),
  model: text('model').default(''),
  partNumber: text('part_number').default(''),
  quantity: integer('quantity').default(1),
  dimensions: text('dimensions').default(''),
  material: text('material').default(''),
  voltagePower: text('voltage_power').default(''),
  otherSpecs: text('other_specs').default(''),
  uncertainFieldsJson: text('uncertain_fields_json').notNull().default('[]'),
  confidenceNotes: text('confidence_notes').default(''),
  rawModel: text('raw_model').default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const approvedSpecifications = pgTable('approved_specifications', {
  id: serial('id').primaryKey(),
  requestId: integer('request_id')
    .references(() => requests.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  partName: text('part_name').notNull(),
  manufacturer: text('manufacturer').default(''),
  model: text('model').default(''),
  partNumber: text('part_number').default(''),
  quantity: integer('quantity').notNull().default(1),
  dimensions: text('dimensions').default(''),
  material: text('material').default(''),
  voltagePower: text('voltage_power').default(''),
  otherSpecs: text('other_specs').default(''),
  buyerCorrectedFieldsJson: text('buyer_corrected_fields_json').notNull().default('[]'),
  approvedAt: timestamp('approved_at').defaultNow().notNull(),
});

export const supplierNotifications = pgTable(
  'supplier_notifications',
  {
    id: serial('id').primaryKey(),
    requestId: integer('request_id')
      .references(() => requests.id, { onDelete: 'cascade' })
      .notNull(),
    supplierProfileId: integer('supplier_profile_id')
      .references(() => supplierProfiles.id, { onDelete: 'cascade' })
      .notNull(),
    matchScore: doublePrecision('match_score').notNull().default(0),
    distanceKm: doublePrecision('distance_km').notNull().default(0),
    waveNumber: integer('wave_number').notNull().default(1),
    status: text('status').notNull().default('notified'), // 'notified' | 'delivered' | 'viewed' | 'responded' | 'declined' | 'closed'
    notifiedAt: timestamp('notified_at').defaultNow().notNull(),
    deliveredAt: timestamp('delivered_at'),
    viewedAt: timestamp('viewed_at'),
    respondedAt: timestamp('responded_at'),
  },
  (table) => [
    uniqueIndex('notification_req_supplier_unique_idx').on(table.requestId, table.supplierProfileId),
  ],
);

export const supplierResponses = pgTable(
  'supplier_responses',
  {
    id: serial('id').primaryKey(),
    requestId: integer('request_id')
      .references(() => requests.id, { onDelete: 'cascade' })
      .notNull(),
    supplierProfileId: integer('supplier_profile_id')
      .references(() => supplierProfiles.id, { onDelete: 'cascade' })
      .notNull(),
    parchiVerificationStatus: text('parchi_verification_status')
      .notNull()
      .default('verified_match'), // 'verified_match' | 'mismatch_flagged' | 'clarification_needed'
    mismatchNote: text('mismatch_note'),
    mismatchResolvedByBuyer: boolean('mismatch_resolved_by_buyer').notNull().default(false),
    availabilityStatus: text('availability_status').notNull().default('clarifying'), // 'confirmed_available' | 'declined' | 'clarifying'
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('response_req_supplier_unique_idx').on(table.requestId, table.supplierProfileId),
  ],
);

export const offers = pgTable('offers', {
  id: serial('id').primaryKey(),
  requestId: integer('request_id')
    .references(() => requests.id, { onDelete: 'cascade' })
    .notNull(),
  supplierProfileId: integer('supplier_profile_id')
    .references(() => supplierProfiles.id, { onDelete: 'cascade' })
    .notNull(),
  confirmedPartDetails: text('confirmed_part_details').notNull(),
  compatibilityType: text('compatibility_type').notNull().default('exact_match'), // 'exact_match' | 'verified_alternative' | 'needs_verification'
  availableQuantity: integer('available_quantity').notNull(),
  unitPrice: doublePrecision('unit_price').notNull(),
  totalPrice: doublePrecision('total_price').notNull(),
  pickupLocation: text('pickup_location').notNull(),
  estimatedEtaMinutes: integer('estimated_eta_minutes').notNull(),
  remarks: text('remarks').default(''),
  status: text('status').notNull().default('active'), // 'active' | 'selected' | 'reserved' | 'rejected' | 'withdrawn' | 'expired'
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const reservations = pgTable('reservations', {
  id: serial('id').primaryKey(),
  requestId: integer('request_id')
    .references(() => requests.id, { onDelete: 'cascade' })
    .notNull(),
  offerId: integer('offer_id')
    .references(() => offers.id, { onDelete: 'cascade' })
    .notNull(),
  buyerId: integer('buyer_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  supplierProfileId: integer('supplier_profile_id')
    .references(() => supplierProfiles.id, { onDelete: 'cascade' })
    .notNull(),
  status: text('status').notNull().default('pending_supplier_confirm'), // 'pending_supplier_confirm' | 'reserved' | 'failed' | 'fulfilled' | 'cancelled'
  failureReason: text('failure_reason'),
  reservedAt: timestamp('reserved_at'),
  expiresAt: timestamp('expires_at'),
  fulfilledAt: timestamp('fulfilled_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const conversations = pgTable(
  'conversations',
  {
    id: serial('id').primaryKey(),
    requestId: integer('request_id')
      .references(() => requests.id, { onDelete: 'cascade' })
      .notNull(),
    buyerId: integer('buyer_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    supplierProfileId: integer('supplier_profile_id')
      .references(() => supplierProfiles.id, { onDelete: 'cascade' })
      .notNull(),
    status: text('status').notNull().default('open'), // 'open' | 'closed_pending_deletion' | 'deleted'
    closedAt: timestamp('closed_at'),
    scheduledDeleteAt: timestamp('scheduled_delete_at'),
    deletedAt: timestamp('deleted_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('conversation_req_supplier_unique_idx').on(
      table.requestId,
      table.supplierProfileId,
    ),
  ],
);

export const messages = pgTable('messages', {
  id: serial('id').primaryKey(),
  conversationId: integer('conversation_id')
    .references(() => conversations.id, { onDelete: 'cascade' })
    .notNull(),
  senderUserId: integer('sender_user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  senderRole: text('sender_role').notNull(), // 'buyer' | 'supplier'
  messageType: text('message_type').notNull().default('text'), // 'text' | 'voice'
  bodyText: text('body_text').default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const voiceAttachments = pgTable('voice_attachments', {
  id: serial('id').primaryKey(),
  messageId: integer('message_id')
    .references(() => messages.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  mimeType: text('mime_type').notNull(),
  audioDataBase64: text('audio_data_base64').notNull(),
  durationSeconds: integer('duration_seconds').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const gatePasses = pgTable('gate_passes', {
  id: serial('id').primaryKey(),
  passCode: text('pass_code').notNull().unique(),
  verificationSecretHash: text('verification_secret_hash').notNull(),
  requestId: integer('request_id')
    .references(() => requests.id, { onDelete: 'cascade' })
    .notNull(),
  reservationId: integer('reservation_id')
    .references(() => reservations.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  buyerAgreed: boolean('buyer_agreed').notNull().default(false),
  supplierAgreed: boolean('supplier_agreed').notNull().default(false),
  partSummary: text('part_summary').notNull(),
  quantity: integer('quantity').notNull(),
  buyerLabel: text('buyer_label').notNull(),
  supplierLabel: text('supplier_label').notNull(),
  collectionLocation: text('collection_location').notNull(),
  validUntil: timestamp('valid_until').notNull(),
  status: text('status').notNull().default('awaiting_agreement'), // 'awaiting_agreement' | 'active' | 'verified_collected' | 'expired' | 'revoked'
  verifiedAt: timestamp('verified_at'),
  verifiedByUserId: integer('verified_by_user_id'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// Retained permanently for business records, separate from ephemeral chat data
export const transactions = pgTable('transactions', {
  id: serial('id').primaryKey(),
  transactionCode: text('transaction_code').notNull().unique(),
  requestId: integer('request_id')
    .references(() => requests.id, { onDelete: 'restrict' })
    .notNull(),
  reservationId: integer('reservation_id')
    .references(() => reservations.id, { onDelete: 'restrict' })
    .notNull(),
  offerId: integer('offer_id')
    .references(() => offers.id, { onDelete: 'restrict' })
    .notNull(),
  buyerId: integer('buyer_id')
    .references(() => users.id, { onDelete: 'restrict' })
    .notNull(),
  supplierProfileId: integer('supplier_profile_id')
    .references(() => supplierProfiles.id, { onDelete: 'restrict' })
    .notNull(),
  partSummary: text('part_summary').notNull(),
  quantity: integer('quantity').notNull(),
  totalPrice: doublePrecision('total_price').notNull(),
  status: text('status').notNull().default('completed'), // 'completed' | 'cancelled'
  completedAt: timestamp('completed_at').defaultNow().notNull(),
});

export const auditLogs = pgTable('audit_logs', {
  id: serial('id').primaryKey(),
  actorUserId: integer('actor_user_id'),
  actorRole: text('actor_role'),
  action: text('action').notNull(),
  entityType: text('entity_type').notNull(),
  entityId: text('entity_id'),
  detailsJson: text('details_json').default('{}'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const technicianProfiles = pgTable('technician_profiles', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  fullName: text('full_name').notNull(),
  specialty: text('specialty').notNull(),
  city: text('city').notNull(),
  phone: text('phone'),
  isAvailable: boolean('is_available').notNull().default(true),
  // Never auto-verified on onboarding; explicit unverified label shown until verified
  isVerified: boolean('is_verified').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const technicianRequests = pgTable(
  'technician_requests',
  {
    id: serial('id').primaryKey(),
    requestCode: text('request_code').notNull().unique(),
    linkedRequestId: integer('linked_request_id')
      .references(() => requests.id, { onDelete: 'cascade' })
      .notNull(),
    buyerId: integer('buyer_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    problemDescription: text('problem_description').notNull(),
    factoryLocation: text('factory_location').notNull(),
    imageMimeType: text('image_mime_type'),
    imageDataBase64: text('image_data_base64'),
    status: text('status').notNull().default('open'), // 'open' | 'accepted' | 'all_rejected' | 'cancelled'
    acceptedTechnicianProfileId: integer('accepted_technician_profile_id').references(
      () => technicianProfiles.id,
      { onDelete: 'set null' },
    ),
    etaMinutes: integer('eta_minutes'),
    technicianPhone: text('technician_phone'),
    technicianNote: text('technician_note'),
    acceptedAt: timestamp('accepted_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('tech_req_active_linked_req_idx')
      .on(table.linkedRequestId)
      .where(sql`${table.status} IN ('open', 'accepted')`),
  ],
);

export const technicianRequestRejections = pgTable(
  'technician_request_rejections',
  {
    id: serial('id').primaryKey(),
    technicianRequestId: integer('technician_request_id')
      .references(() => technicianRequests.id, { onDelete: 'cascade' })
      .notNull(),
    technicianProfileId: integer('technician_profile_id')
      .references(() => technicianProfiles.id, { onDelete: 'cascade' })
      .notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('tech_req_rejection_unique_idx').on(
      table.technicianRequestId,
      table.technicianProfileId,
    ),
  ],
);

export const usersRelations = relations(users, ({ one, many }) => ({
  buyerProfile: one(buyerProfiles, { fields: [users.id], references: [buyerProfiles.userId] }),
  supplierProfile: one(supplierProfiles, {
    fields: [users.id],
    references: [supplierProfiles.userId],
  }),
  technicianProfile: one(technicianProfiles, {
    fields: [users.id],
    references: [technicianProfiles.userId],
  }),
  requests: many(requests),
}));

export const supplierProfilesRelations = relations(supplierProfiles, ({ one, many }) => ({
  user: one(users, { fields: [supplierProfiles.userId], references: [users.id] }),
  categories: many(supplierCategories),
  notifications: many(supplierNotifications),
  offers: many(offers),
}));
