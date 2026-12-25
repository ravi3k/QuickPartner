import type {
  BookingRecord,
  BookingStatus,
  BookingType,
  EcosystemBootstrap,
  MatchCandidate,
  MatchingWeights,
  PaymentMethod,
  RecurrencePattern,
} from '../types/homesathi';

let sessionToken: string | null = null;

export function setAuthToken(token: string | null) {
  sessionToken = token;
}

export function getAuthToken(): string | null {
  return sessionToken;
}

async function apiRequest<T>(url: string, options: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };
  if (sessionToken) {
    headers.Authorization = `Bearer ${sessionToken}`;
  }
  const res = await fetch(url, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data && data.error) || `Request failed (${res.status})`);
  }
  return data as T;
}

export const api = {
  bootstrap: (customerId = 'cust_ananya') =>
    apiRequest<EcosystemBootstrap>(`/api/bootstrap?customerId=${encodeURIComponent(customerId)}`),

  requestOtp: (phone: string) =>
    apiRequest<{ ok: boolean; phone: string; expiresInSeconds: number; demoOtp?: string }>('/api/auth/otp/request', {
      method: 'POST',
      body: JSON.stringify({ phone }),
    }),

  verifyOtp: (payload: { phone: string; otp: string; fullName?: string; role: 'customer' | 'professional' }) =>
    apiRequest<{ ok: boolean; token: string; role: string; name: string; phone: string }>('/api/auth/otp/verify', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  addAddress: (payload: {
    customerId: string;
    label: string;
    line1: string;
    landmark?: string;
    locality: string;
    city: string;
    pincode: string;
    isDefault?: boolean;
  }) =>
    apiRequest('/api/addresses', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateMembership: (customerId: string, membershipId: string | null) =>
    apiRequest('/api/customers/membership', {
      method: 'POST',
      body: JSON.stringify({ customerId, membershipId }),
    }),

  quoteBooking: (payload: {
    customerId: string;
    items: Array<{ serviceId: string; quantity: number; addonIds: string[] }>;
    couponCode?: string | null;
    useCredits?: boolean;
  }) =>
    apiRequest<{ resolvedItems: BookingRecord['items']; pricing: BookingRecord['pricing'] }>('/api/bookings/quote', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  checkAvailability: (payload: {
    addressId: string;
    serviceIds: string[];
    bookingType: BookingType;
    scheduledDate: string;
    scheduledSlot: string;
    durationMinutes: number;
    customerId: string;
  }) =>
    apiRequest<{
      available: boolean;
      reason: string | null;
      eligibleCount: number;
      estimatedEtaMinutes: number | null;
      serviceAreaName?: string;
      candidates: MatchCandidate[];
    }>('/api/bookings/availability', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  createBooking: (payload: {
    customerId: string;
    addressId: string;
    items: Array<{ serviceId: string; quantity: number; addonIds: string[] }>;
    bookingType: BookingType;
    recurrencePattern?: RecurrencePattern | null;
    scheduledDate: string;
    scheduledSlot: string;
    instructions: string;
    couponCode?: string | null;
    useCredits?: boolean;
    paymentMethod: PaymentMethod;
    simulatePaymentOutcome?: 'SUCCESS' | 'FAIL';
  }) =>
    apiRequest<{ booking: BookingRecord; razorpayOrderId: string; topMatch?: MatchCandidate; paymentMode: string }>(
      '/api/bookings',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
    ),

  getBookingCandidates: (bookingId: string) =>
    apiRequest<{ candidates: MatchCandidate[] }>(`/api/bookings/${encodeURIComponent(bookingId)}/candidates`),

  assignBooking: (bookingId: string, professionalId: string, reason: string) =>
    apiRequest<BookingRecord>(`/api/bookings/${encodeURIComponent(bookingId)}/assign`, {
      method: 'POST',
      body: JSON.stringify({ professionalId, reason }),
    }),

  transitionBooking: (
    bookingId: string,
    payload: { nextStatus: BookingStatus; actorRole: 'customer' | 'professional' | 'admin'; actorName: string; reason?: string; otp?: string },
  ) =>
    apiRequest<BookingRecord>(`/api/bookings/${encodeURIComponent(bookingId)}/transition`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  rescheduleBooking: (bookingId: string, scheduledDate: string, scheduledSlot: string) =>
    apiRequest<BookingRecord>(`/api/bookings/${encodeURIComponent(bookingId)}/reschedule`, {
      method: 'POST',
      body: JSON.stringify({ scheduledDate, scheduledSlot }),
    }),

  updatePhotoConsent: (bookingId: string, photoConsentGranted: boolean) =>
    apiRequest<BookingRecord>(`/api/bookings/${encodeURIComponent(bookingId)}/consent`, {
      method: 'POST',
      body: JSON.stringify({ photoConsentGranted }),
    }),

  submitReview: (bookingId: string, rating: number, comment: string) =>
    apiRequest(`/api/bookings/${encodeURIComponent(bookingId)}/review`, {
      method: 'POST',
      body: JSON.stringify({ rating, comment }),
    }),

  toggleProOnline: (proId: string, isOnline: boolean) =>
    apiRequest(`/api/professionals/${encodeURIComponent(proId)}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ isOnline }),
    }),

  registerPro: (payload: {
    fullName: string;
    phone: string;
    locality: string;
    skills: string[];
    aadhaarLast4: string;
    bankLast4: string;
  }) =>
    apiRequest('/api/professionals/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  decideKyc: (proId: string, status: 'APPROVED' | 'REJECTED', note?: string) =>
    apiRequest(`/api/admin/professionals/${encodeURIComponent(proId)}/kyc`, {
      method: 'POST',
      body: JSON.stringify({ status, note }),
    }),

  updateService: (serviceId: string, payload: { price?: number; durationMinutes?: number; active?: boolean; isPopular?: boolean }) =>
    apiRequest(`/api/admin/services/${encodeURIComponent(serviceId)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  updateMatchingWeights: (weights: MatchingWeights) =>
    apiRequest<MatchingWeights>('/api/admin/matching-weights', {
      method: 'PATCH',
      body: JSON.stringify(weights),
    }),

  processRefund: (refundId: string, status: 'PROCESSED' | 'REJECTED') =>
    apiRequest(`/api/admin/refunds/${encodeURIComponent(refundId)}/process`, {
      method: 'POST',
      body: JSON.stringify({ status }),
    }),

  createCoupon: (payload: {
    code: string;
    title: string;
    description: string;
    discountType: 'FLAT' | 'PERCENT';
    discountValue: number;
    maxDiscount: number;
    minOrderValue: number;
  }) =>
    apiRequest('/api/admin/coupons', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  fileComplaint: (payload: {
    bookingId: string;
    reporterRole: 'customer' | 'professional';
    reporterName: string;
    category: string;
    severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
    description: string;
  }) =>
    apiRequest('/api/complaints', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  resolveComplaint: (complaintId: string, resolutionNote: string) =>
    apiRequest(`/api/admin/complaints/${encodeURIComponent(complaintId)}/resolve`, {
      method: 'POST',
      body: JSON.stringify({ resolutionNote }),
    }),

  resetDemo: () => apiRequest<EcosystemBootstrap>('/api/admin/reset-demo', { method: 'POST' }),
};
