import type {
  AppUser,
  BuyerProfile,
  Category,
  ChatMessageItem,
  ConversationItem,
  RequestBundle,
  SupplierProfile,
  TechnicianProfile,
  TechnicianRequestItem,
  TransactionItem,
} from '../types/uptime';

export const DEMO_CATEGORIES: Category[] = [
  {
    id: 1,
    name: 'Bearings & Power Transmission',
    slug: 'bearings-power-transmission',
    description: 'Ball bearings, roller bearings, pillow blocks, couplings, belts, pulleys',
    isActive: true,
  },
  {
    id: 2,
    name: 'Electrical & Switchgear',
    slug: 'electrical-switchgear',
    description: 'Contactors, relays, MCCBs, fuses, VFDs, industrial starters',
    isActive: true,
  },
  {
    id: 3,
    name: 'Pneumatics & Hydraulics',
    slug: 'pneumatics-hydraulics',
    description: 'Solenoid valves, cylinders, FRL units, hydraulic hoses, fittings',
    isActive: true,
  },
  {
    id: 4,
    name: 'Seals, Gaskets & O-Rings',
    slug: 'seals-gaskets-orings',
    description: 'Oil seals, mechanical shaft seals, Viton/NBR O-rings, flange gaskets',
    isActive: true,
  },
  {
    id: 5,
    name: 'Motors, Pumps & Valves',
    slug: 'motors-pumps-valves',
    description: 'Induction motors, centrifugal pumps, gear pumps, ball/gate/check valves',
    isActive: true,
  },
];

export const SAMPLE_PARCHI_BEARING_URL =
  '/src/assets/images/sample_parchi_bearing_1797601700101.jpg';
export const SAMPLE_PARCHI_CONTACTOR_URL =
  '/src/assets/images/sample_parchi_contactor_1797601698391.jpg';

export interface DemoSandboxState {
  activeRole: 'buyer' | 'supplier' | 'technician' | 'admin';
  buyerUser: AppUser;
  supplierUser: AppUser;
  technicianUser: AppUser;
  adminUser: AppUser;
  buyerProfile: BuyerProfile;
  supplierProfile: SupplierProfile;
  technicianProfile: TechnicianProfile;
  categories: Category[];
  requests: RequestBundle[];
  technicianRequests: TechnicianRequestItem[];
  technicianRejections: { technicianRequestId: number; technicianProfileId: number }[];
  messagesByConv: Record<number, ChatMessageItem[]>;
  transactions: TransactionItem[];
  auditLogs: {
    id: number;
    actorRole: string;
    action: string;
    entityType: string;
    entityId: string;
    createdAt: string;
  }[];
  usersList: AppUser[];
  suppliersList: SupplierProfile[];
}

export function createInitialDemoState(): DemoSandboxState {
  const now = Date.now();
  const minAgo = (m: number) => new Date(now - m * 60000).toISOString();
  const minAhead = (m: number) => new Date(now + m * 60000).toISOString();

  const buyerUser: AppUser = {
    id: 10,
    uid: 'demo-buyer-01',
    email: 'maintenance@bharatprecision.demo',
    displayName: 'Rajesh Kulkarni (Demo Buyer)',
    role: 'buyer',
    status: 'active',
  };

  const supplierUser: AppUser = {
    id: 20,
    uid: 'demo-supplier-01',
    email: 'desk@pimpribearings.demo',
    displayName: 'Suresh Patil (Demo Supplier)',
    role: 'supplier',
    status: 'active',
  };

  const technicianUser: AppUser = {
    id: 30,
    uid: 'demo-tech-01',
    email: 'mahesh.repairs@uptimeos.demo',
    displayName: 'Mahesh Deshmukh (Demo Technician)',
    role: 'technician',
    status: 'active',
  };

  const adminUser: AppUser = {
    id: 1,
    uid: 'demo-admin-01',
    email: 'ops-admin@uptimeos.demo',
    displayName: 'Platform Operations (Demo Admin)',
    role: 'admin',
    status: 'active',
  };

  const technicianProfile: TechnicianProfile = {
    id: 301,
    userId: 30,
    fullName: 'Mahesh Deshmukh (Deshmukh Industrial Repairs)',
    specialty: 'Hydraulic Seals, Pumps & Shaft Repairs',
    city: 'Pune',
    phone: '+91 98220 44112',
    isAvailable: true,
    isVerified: false, // Self-registered demo profile — clearly labeled unverified
  };

  const buyerProfile: BuyerProfile = {
    id: 1,
    userId: 10,
    companyName: 'Bharat Precision Auto Components Pvt Ltd',
    plantLocation: 'Plot J-42, Pimpri-Chinchwad MIDC, Pune',
    city: 'Pune',
    latitude: 18.6298,
    longitude: 73.7997,
    contactPerson: 'Rajesh Kulkarni',
    hourlyDowntimeCostInr: 42000,
  };

  const supplierProfile: SupplierProfile = {
    id: 201,
    userId: 20,
    businessName: 'Pimpri Industrial Bearings & Drives',
    businessType: 'Distributor',
    address: 'Shop 14, Sector 7 Industrial Market, Bhosari MIDC, Pune',
    city: 'Pune',
    latitude: 18.645,
    longitude: 73.828,
    generalPartsText:
      'SKF, FAG, NTN deep groove ball bearings 6204 6205-2RS 6206 6305, pillow block housings, oil seals, V-belts',
    categoryIds: [1, 4],
    notifyInApp: true,
    notifyHighUrgencyOnly: false,
    maxAlertRadiusKm: 30,
    isVerified: true,
    isReported: false,
    reportReason: null,
  };

  const secondSupplier: SupplierProfile = {
    id: 202,
    userId: 21,
    businessName: 'Chakan Motion & Power Spares',
    businessType: 'Dealer',
    address: 'Gate 2, Chakan Industrial Area Phase II, Pune',
    city: 'Pune',
    latitude: 18.7606,
    longitude: 73.8636,
    generalPartsText:
      'SKF bearings, Timken tapered rollers, Schneider contactors LC1D25, relays, industrial drives',
    categoryIds: [1, 2],
    notifyInApp: true,
    notifyHighUrgencyOnly: false,
    maxAlertRadiusKm: 35,
    isVerified: true,
    isReported: false,
    reportReason: null,
  };

  const reportedSupplier: SupplierProfile = {
    id: 203,
    userId: 22,
    businessName: 'Unverified Surplus Traders',
    businessType: 'Dealer',
    address: 'Warehouse 9, Moshi',
    city: 'Pune',
    latitude: 18.678,
    longitude: 73.845,
    generalPartsText: 'Mixed surplus motors and contactors',
    categoryIds: [2, 5],
    notifyInApp: true,
    notifyHighUrgencyOnly: false,
    maxAlertRadiusKm: 25,
    isVerified: false,
    isReported: true,
    reportReason: 'Quoted counterfeit seal packaging on prior inquiry (Demo record)',
  };

  const initialRequests: RequestBundle[] = [
    {
      request: {
        id: 501,
        requestCode: 'REQ-2026-4108',
        buyerId: 10,
        categoryId: 1,
        status: 'offers_received',
        entryMode: 'parchi_scan',
        searchRadiusKm: 20,
        deadlineMinutes: 45,
        expiresAt: minAhead(36),
        hourlyDowntimeCost: 42000,
        estimatedDowntimeHours: 2.5,
        buyerLat: 18.6298,
        buyerLng: 73.7997,
        buyerLocationLabel: 'Plot J-42, Pimpri-Chinchwad MIDC, Pune',
        selectedOfferId: null,
        waveNumber: 1,
        createdAt: minAgo(9),
      },
      category: DEMO_CATEGORIES[0],
      extractedSpecs: {
        partName: 'Deep Groove Ball Bearing',
        manufacturer: 'SKF',
        model: '6205-2RS',
        partNumber: '6205-2RS',
        quantity: 4,
        dimensions: '25x52x15 mm',
        material: 'Chrome Steel / Rubber Seals',
        voltagePower: '',
        otherSpecs: 'Line 3 Conveyor',
        uncertainFieldsJson: JSON.stringify(['partNumber']),
        confidenceNotes:
          'Last digit of bearing number ("5" in 6205) should be double-checked against the slip.',
        rawModel: 'gemini-4-hydrogen',
      },
      approvedSpecs: {
        partName: 'Deep Groove Ball Bearing',
        manufacturer: 'SKF',
        model: '6205-2RS',
        partNumber: '6205-2RS',
        quantity: 4,
        dimensions: '25x52x15 mm',
        material: 'Chrome Steel / Rubber Seals',
        voltagePower: '',
        otherSpecs: 'Line 3 Conveyor — Urgent',
        buyerCorrectedFieldsJson: JSON.stringify(['otherSpecs']),
      },
      hasImage: true,
      demoImageDataUrl: SAMPLE_PARCHI_BEARING_URL,
      notifications: [
        {
          id: 901,
          requestId: 501,
          supplierProfileId: 201,
          supplierName: 'Pimpri Industrial Bearings & Drives',
          supplierCity: 'Pune',
          matchScore: 94,
          distanceKm: 3.4,
          waveNumber: 1,
          status: 'responded',
          notifiedAt: minAgo(9),
          deliveredAt: minAgo(9),
          viewedAt: minAgo(8),
          respondedAt: minAgo(5),
        },
        {
          id: 902,
          requestId: 501,
          supplierProfileId: 202,
          supplierName: 'Chakan Motion & Power Spares',
          supplierCity: 'Pune',
          matchScore: 81,
          distanceKm: 16.0,
          waveNumber: 1,
          status: 'viewed',
          notifiedAt: minAgo(9),
          deliveredAt: minAgo(9),
          viewedAt: minAgo(4),
          respondedAt: null,
        },
      ],
      responses: [
        {
          id: 701,
          requestId: 501,
          supplierProfileId: 201,
          parchiVerificationStatus: 'verified_match',
          mismatchNote: null,
          mismatchResolvedByBuyer: false,
          availabilityStatus: 'confirmed_available',
        },
      ],
      offers: [
        {
          id: 801,
          requestId: 501,
          supplierProfileId: 201,
          supplierName: 'Pimpri Industrial Bearings & Drives',
          supplierCity: 'Pune',
          supplierBusinessType: 'Distributor',
          confirmedPartDetails: 'Genuine SKF Explorer 6205-2RS (25x52x15mm, sealed box)',
          compatibilityType: 'exact_match',
          availableQuantity: 4,
          unitPrice: 485,
          totalPrice: 1940,
          pickupLocation: 'Counter 2, Sector 7 Industrial Market, Bhosari MIDC',
          estimatedEtaMinutes: 20,
          remarks: 'Counter pickup ready in 15 mins; batch seal intact.',
          status: 'active',
          distanceKm: 3.4,
          trustScore: {
            score: 94,
            hasEnoughData: true,
            responseRatePct: 95,
            fulfilmentRatePct: 100,
            stockAccuracyPct: 96,
            cancellationRatePct: 0,
            avgResponseMinutes: 4.2,
          },
          createdAt: minAgo(5),
        },
      ],
      reservations: [],
      gatePasses: [],
      conversations: [
        {
          id: 301,
          requestId: 501,
          buyerId: 10,
          supplierProfileId: 201,
          status: 'open',
          closedAt: null,
          scheduledDeleteAt: null,
          deletedAt: null,
        },
      ],
      myNotification: {
        id: 901,
        requestId: 501,
        supplierProfileId: 201,
        supplierName: 'Pimpri Industrial Bearings & Drives',
        supplierCity: 'Pune',
        matchScore: 94,
        distanceKm: 3.4,
        waveNumber: 1,
        status: 'responded',
        notifiedAt: minAgo(9),
        deliveredAt: minAgo(9),
        viewedAt: minAgo(8),
        respondedAt: minAgo(5),
      },
    },
    {
      request: {
        id: 502,
        requestCode: 'REQ-2026-4105',
        buyerId: 10,
        categoryId: 2,
        status: 'searching',
        entryMode: 'parchi_scan',
        searchRadiusKm: 15,
        deadlineMinutes: 20,
        expiresAt: minAhead(12),
        hourlyDowntimeCost: 42000,
        estimatedDowntimeHours: 1.5,
        buyerLat: 18.6298,
        buyerLng: 73.7997,
        buyerLocationLabel: 'Plot J-42, Pimpri-Chinchwad MIDC, Pune',
        selectedOfferId: null,
        waveNumber: 1,
        createdAt: minAgo(8),
      },
      category: DEMO_CATEGORIES[1],
      extractedSpecs: {
        partName: 'Power Contactor',
        manufacturer: 'Schneider Electric',
        model: 'LC1D25M7',
        partNumber: 'LC1D25M7',
        quantity: 2,
        dimensions: '',
        material: '',
        voltagePower: '220V AC Coil, 25A',
        otherSpecs: 'Main Drive Unit (Panel B)',
        uncertainFieldsJson: JSON.stringify([]),
        confidenceNotes: 'All printed and handwritten specifications read clearly.',
        rawModel: 'gemini-4-hydrogen',
      },
      approvedSpecs: {
        partName: 'Power Contactor',
        manufacturer: 'Schneider Electric',
        model: 'LC1D25M7',
        partNumber: 'LC1D25M7',
        quantity: 2,
        dimensions: '',
        material: '',
        voltagePower: '220V AC Coil, 25A',
        otherSpecs: 'Main Drive Unit (Panel B)',
        buyerCorrectedFieldsJson: JSON.stringify([]),
      },
      hasImage: true,
      demoImageDataUrl: SAMPLE_PARCHI_CONTACTOR_URL,
      notifications: [
        {
          id: 903,
          requestId: 502,
          supplierProfileId: 202,
          supplierName: 'Chakan Motion & Power Spares',
          supplierCity: 'Pune',
          matchScore: 86,
          distanceKm: 16.0,
          waveNumber: 1,
          status: 'delivered',
          notifiedAt: minAgo(8),
          deliveredAt: minAgo(8),
          viewedAt: null,
          respondedAt: null,
        },
      ],
      responses: [],
      offers: [],
      reservations: [],
      gatePasses: [],
      conversations: [],
      myNotification: null,
    },
    {
      request: {
        id: 503,
        requestCode: 'REQ-2026-4099',
        buyerId: 10,
        categoryId: 4,
        status: 'expired',
        entryMode: 'manual',
        searchRadiusKm: 25,
        deadlineMinutes: 30,
        expiresAt: minAgo(18),
        hourlyDowntimeCost: 42000,
        estimatedDowntimeHours: 3,
        buyerLat: 18.6298,
        buyerLng: 73.7997,
        buyerLocationLabel: 'Plot J-42, Pimpri-Chinchwad MIDC, Pune',
        selectedOfferId: null,
        waveNumber: 2,
        createdAt: minAgo(48),
      },
      category: DEMO_CATEGORIES[3],
      extractedSpecs: null,
      approvedSpecs: {
        partName: 'Hydraulic Pump Mechanical Shaft Seal',
        manufacturer: 'Burgmann',
        model: 'MG1-35',
        partNumber: 'MG1/35-G60',
        quantity: 1,
        dimensions: '35mm shaft',
        material: 'Silicon Carbide / Viton',
        voltagePower: '',
        otherSpecs: 'Hydraulic Press #2 main feed pump (sample expired request)',
        buyerCorrectedFieldsJson: JSON.stringify([]),
      },
      hasImage: false,
      demoImageDataUrl: null,
      notifications: [
        {
          id: 904,
          requestId: 503,
          supplierProfileId: 201,
          supplierName: 'Pimpri Industrial Bearings & Drives',
          supplierCity: 'Pune',
          matchScore: 71,
          distanceKm: 3.4,
          waveNumber: 1,
          status: 'declined',
          notifiedAt: minAgo(48),
          deliveredAt: minAgo(48),
          viewedAt: minAgo(44),
          respondedAt: minAgo(41),
        },
      ],
      responses: [],
      offers: [],
      reservations: [],
      gatePasses: [],
      conversations: [],
      myNotification: null,
    },
  ];

  const messagesByConv: Record<number, ChatMessageItem[]> = {
    301: [
      {
        id: 1,
        conversationId: 301,
        senderUserId: 10,
        senderRole: 'buyer',
        messageType: 'text',
        bodyText: 'Can you confirm these are 2RS rubber-sealed SKF Explorer units and not ZZ metal-shielded?',
        createdAt: minAgo(6),
        voice: null,
      },
      {
        id: 2,
        conversationId: 301,
        senderUserId: 20,
        senderRole: 'supplier',
        messageType: 'text',
        bodyText: 'Confirmed — 4 pcs SKF 6205-2RS (both sides rubber sealed) are pulled at Counter 2.',
        createdAt: minAgo(4),
        voice: null,
      },
    ],
  };

  const transactions: TransactionItem[] = [
    {
      id: 1,
      transactionCode: 'TXN-2026-88412',
      requestId: 499,
      reservationId: 499,
      offerId: 799,
      buyerId: 10,
      supplierProfileId: 201,
      partSummary: 'Festo Solenoid Valve VUVS-L25-M52 (24V DC)',
      quantity: 2,
      totalPrice: 6400,
      status: 'completed',
      completedAt: minAgo(180),
    },
  ];

  return {
    activeRole: 'buyer',
    buyerUser,
    supplierUser,
    technicianUser,
    adminUser,
    buyerProfile,
    supplierProfile,
    technicianProfile,
    categories: DEMO_CATEGORIES,
    requests: initialRequests,
    technicianRequests: [],
    technicianRejections: [],
    messagesByConv,
    transactions,
    auditLogs: [
      {
        id: 1,
        actorRole: 'buyer',
        action: 'REQUEST_CREATED',
        entityType: 'request',
        entityId: 'REQ-2026-4108',
        createdAt: minAgo(9),
      },
      {
        id: 2,
        actorRole: 'supplier',
        action: 'OFFER_SUBMITTED',
        entityType: 'offer',
        entityId: '801',
        createdAt: minAgo(5),
      },
      {
        id: 3,
        actorRole: 'supplier',
        action: 'GATE_PASS_VERIFIED',
        entityType: 'transaction',
        entityId: 'TXN-2026-88412',
        createdAt: minAgo(180),
      },
      {
        id: 4,
        actorRole: 'buyer',
        action: 'REQUEST_EXPIRED_NO_OFFERS',
        entityType: 'request',
        entityId: 'REQ-2026-4099',
        createdAt: minAgo(18),
      },
    ],
    usersList: [
      buyerUser,
      supplierUser,
      technicianUser,
      adminUser,
      {
        id: 22,
        uid: 'demo-supplier-03',
        email: 'surplus@traders.demo',
        displayName: 'Unverified Surplus Traders',
        role: 'supplier',
        status: 'flagged',
      },
    ],
    suppliersList: [supplierProfile, secondSupplier, reportedSupplier],
  };
}
