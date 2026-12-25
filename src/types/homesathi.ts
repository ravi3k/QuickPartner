export type AppWorkspace = 'customer' | 'professional' | 'admin';

export type UserRole = 'customer' | 'professional' | 'admin';

export type BookingStatus =
  | 'PENDING_PAYMENT'
  | 'PAYMENT_CONFIRMED'
  | 'ASSIGNING'
  | 'ASSIGNED'
  | 'PROFESSIONAL_ON_THE_WAY'
  | 'ARRIVED'
  | 'IN_PROGRESS'
  | 'COMPLETED'
  | 'CANCELLED'
  | 'REASSIGNMENT_REQUIRED'
  | 'REFUND_PENDING'
  | 'REFUNDED'
  | 'FAILED';

export type BookingType = 'INSTANT' | 'SCHEDULED' | 'RECURRING';
export type RecurrencePattern = 'WEEKLY' | 'BIWEEKLY' | 'DAILY';
export type PaymentMethod = 'UPI' | 'CARD' | 'WALLET' | 'CREDITS';
export type PaymentStatus = 'CREATED' | 'VERIFIED' | 'FAILED' | 'REFUNDED';
export type KycStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export interface CustomerProfile {
  id: string;
  fullName: string;
  phone: string;
  email: string;
  loyaltyPoints: number;
  walletCredits: number;
  referralCode: string;
  activeMembershipId: string | null;
  preferredProIds: string[];
  createdAt: string;
}

export interface SavedAddress {
  id: string;
  customerId: string;
  label: string;
  line1: string;
  landmark: string;
  locality: string;
  city: string;
  pincode: string;
  lat: number;
  lng: number;
  isDefault: boolean;
}

export interface ServiceArea {
  id: string;
  name: string;
  city: string;
  pincodes: string[];
  centerLat: number;
  centerLng: number;
  radiusKm: number;
  active: boolean;
  instantAvailable: boolean;
  avgEtaMinutes: number;
}

export interface ServiceCategory {
  id: string;
  slug: string;
  name: string;
  description: string;
  sortOrder: number;
  active: boolean;
}

export interface ServiceAddon {
  id: string;
  serviceId: string;
  name: string;
  description: string;
  price: number;
  durationMinutes: number;
  active: boolean;
}

export interface ServiceItem {
  id: string;
  categoryId: string;
  slug: string;
  name: string;
  shortDescription: string;
  description: string;
  imageUrl: string | null;
  visualTone: 'sage' | 'sand' | 'slate' | 'forest';
  price: number;
  durationMinutes: number;
  requiredSkills: string[];
  equipmentRequired: string[];
  serviceAreaIds: string[];
  isLaunchCore: boolean;
  isPopular: boolean;
  isRecommended: boolean;
  active: boolean;
  rating: number;
  completedCount: number;
}

export interface ProfessionalDocument {
  id: string;
  type: 'AADHAAR' | 'PAN' | 'ADDRESS_PROOF' | 'POLICE_VERIFICATION';
  maskedNumber: string;
  status: KycStatus;
  uploadedAt: string;
  notes?: string;
}

export interface ProfessionalProfile {
  id: string;
  fullName: string;
  phone: string;
  locality: string;
  city: string;
  photoUrl: string | null;
  initials: string;
  kycStatus: KycStatus;
  backgroundVerified: boolean;
  trainingStatus: 'COMPLETED' | 'IN_PROGRESS' | 'PENDING';
  isOnline: boolean;
  skills: string[]; // service slugs
  rating: number;
  completedJobs: number;
  completionRate: number; // 0-100
  attendanceRate: number; // 0-100
  performanceScore: number; // 0-100
  currentLat: number;
  currentLng: number;
  bankLast4: string;
  todayEarnings: number;
  weeklyEarnings: number;
  activeJobCount: number;
  documents: ProfessionalDocument[];
  joinedAt: string;
}

export interface BookingItem {
  serviceId: string;
  serviceName: string;
  unitPrice: number;
  quantity: number;
  durationMinutes: number;
  addonIds: string[];
  addonNames: string[];
  addonTotal: number;
  lineTotal: number;
}

export interface StatusHistoryEntry {
  id: string;
  bookingId: string;
  fromStatus: BookingStatus | null;
  toStatus: BookingStatus;
  actorRole: UserRole | 'system';
  actorName: string;
  reason: string;
  timestamp: string;
}

export interface PriceBreakdown {
  subtotal: number;
  addonsTotal: number;
  discount: number;
  couponCode: string | null;
  creditsUsed: number;
  platformFee: number;
  taxAmount: number;
  grandTotal: number;
  estimatedDurationMinutes: number;
  professionalPayout: {
    baseShare: number;
    travelAllowance: number;
    incentive: number;
    platformDeduction: number;
    netPayout: number;
  };
}

export interface BookingRecord {
  id: string;
  bookingCode: string;
  customerId: string;
  customerName: string;
  customerPhone: string;
  address: SavedAddress;
  bookingType: BookingType;
  recurrencePattern: RecurrencePattern | null;
  scheduledDate: string; // YYYY-MM-DD
  scheduledSlot: string; // e.g., "10:00 AM"
  estimatedStartIso: string;
  estimatedEndIso: string;
  estimatedDurationMinutes: number;
  items: BookingItem[];
  instructions: string;
  status: BookingStatus;
  assignedProfessionalId: string | null;
  assignedProfessionalName: string | null;
  assignedEtaMinutes: number | null;
  startOtp: string;
  completionOtp: string;
  startOtpVerified: boolean;
  completionOtpVerified: boolean;
  photoConsentGranted: boolean;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  razorpayOrderId: string | null;
  razorpayPaymentId: string | null;
  pricing: PriceBreakdown;
  history: StatusHistoryEntry[];
  reviewSubmitted: boolean;
  rating: number | null;
  createdAt: string;
  updatedAt: string;
  isDemoData: boolean;
}

export interface MatchingWeights {
  availability: number;
  distance: number;
  skills: number;
  rating: number;
  workload: number;
  completionRate: number;
  preferenceBonus: number;
}

export interface MatchCandidate {
  professionalId: string;
  fullName: string;
  locality: string;
  photoUrl: string | null;
  initials: string;
  rating: number;
  distanceKm: number;
  etaMinutes: number;
  skillMatchRatio: number;
  activeJobCount: number;
  completionRate: number;
  hasOverlapConflict: boolean;
  isEligible: boolean;
  ineligibilityReason: string | null;
  score: number;
  scoreBreakdown: {
    availability: number;
    distance: number;
    skills: number;
    rating: number;
    workload: number;
    completionRate: number;
    preferenceBonus: number;
  };
}

export interface Coupon {
  id: string;
  code: string;
  title: string;
  description: string;
  discountType: 'FLAT' | 'PERCENT';
  discountValue: number;
  maxDiscount: number;
  minOrderValue: number;
  active: boolean;
  usageLimit: number;
  usedCount: number;
  expiresAt: string;
}

export interface MembershipPlan {
  id: string;
  name: string;
  audience: string;
  priceMonthly: number;
  includedVisits: number;
  discountPercent: number;
  priorityInstantMatching: boolean;
  freeRescheduling: boolean;
  highlights: string[];
}

export interface PayoutRecord {
  id: string;
  professionalId: string;
  professionalName: string;
  bookingCode: string;
  grossAmount: number;
  platformDeduction: number;
  travelAllowance: number;
  incentive: number;
  cancellationCompensation: number;
  netPayout: number;
  status: 'SCHEDULED' | 'PROCESSING' | 'SETTLED';
  settlementWeek: string;
  createdAt: string;
}

export interface ComplaintRecord {
  id: string;
  bookingId: string;
  bookingCode: string;
  reporterRole: 'customer' | 'professional';
  reporterName: string;
  category: string;
  severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  description: string;
  status: 'OPEN' | 'INVESTIGATING' | 'RESOLVED';
  resolutionNote: string | null;
  createdAt: string;
}

export interface RefundRecord {
  id: string;
  bookingId: string;
  bookingCode: string;
  customerName: string;
  amount: number;
  reason: string;
  status: 'PENDING' | 'PROCESSED' | 'REJECTED';
  createdAt: string;
  processedAt: string | null;
}

export interface ReviewRecord {
  id: string;
  bookingId: string;
  bookingCode: string;
  customerName: string;
  professionalId: string;
  professionalName: string;
  rating: number;
  comment: string;
  createdAt: string;
}

export interface NotificationRecord {
  id: string;
  audience: 'customer' | 'professional' | 'admin';
  targetId: string | null;
  title: string;
  message: string;
  channel: 'IN_APP' | 'PUSH' | 'SMS' | 'EMAIL';
  read: boolean;
  createdAt: string;
}

export interface AuditLogEntry {
  id: string;
  actorRole: UserRole | 'system';
  actorName: string;
  action: string;
  entityType: string;
  entityId: string;
  details: string;
  timestamp: string;
}

export interface DashboardMetrics {
  totalBookings: number;
  todayBookings: number;
  pendingBookings: number;
  completedBookings: number;
  cancelledBookings: number;
  totalRevenue: number;
  activeCustomers: number;
  activeProfessionals: number;
  professionalsOnline: number;
  avgAssignmentMinutes: number;
  avgArrivalMinutes: number;
  completionRate: number;
  openComplaints: number;
  pendingKycCount: number;
  pendingRefundsCount: number;
  revenueSeries: Array<{ label: string; revenue: number; bookings: number }>;
}

export interface EcosystemBootstrap {
  customer: CustomerProfile;
  addresses: SavedAddress[];
  serviceAreas: ServiceArea[];
  categories: ServiceCategory[];
  services: ServiceItem[];
  addons: ServiceAddon[];
  professionals: ProfessionalProfile[];
  bookings: BookingRecord[];
  coupons: Coupon[];
  memberships: MembershipPlan[];
  payouts: PayoutRecord[];
  complaints: ComplaintRecord[];
  refunds: RefundRecord[];
  reviews: ReviewRecord[];
  notifications: NotificationRecord[];
  auditLogs: AuditLogEntry[];
  matchingWeights: MatchingWeights;
  metrics: DashboardMetrics;
  integrations: {
    razorpayLiveConfigured: boolean;
    supabaseConfigured: boolean;
    adminPasscodeProtected: boolean;
    smsProviderConfigured: boolean;
  };
}
