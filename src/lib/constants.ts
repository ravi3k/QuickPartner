import type { BookingStatus } from '../types/homesathi';

export const BRAND_HERO_IMG = '/src/assets/images/hero_home_sathi_1798202419071.jpg';
export const VERIFIED_PRO_IMG = '/src/assets/images/pro_portrait_verified_1798202421951.jpg';

export const STATUS_LABELS: Record<BookingStatus, string> = {
  PENDING_PAYMENT: 'Pending Payment',
  PAYMENT_CONFIRMED: 'Payment Confirmed',
  ASSIGNING: 'Finding Professional',
  ASSIGNED: 'Partner Assigned',
  PROFESSIONAL_ON_THE_WAY: 'On the Way',
  ARRIVED: 'Arrived at Doorstep',
  IN_PROGRESS: 'Service in Progress',
  COMPLETED: 'Completed',
  CANCELLED: 'Cancelled',
  REASSIGNMENT_REQUIRED: 'Needs Reassignment',
  REFUND_PENDING: 'Refund Pending',
  REFUNDED: 'Refunded',
  FAILED: 'Payment Failed',
};

export const STATUS_TONE: Record<BookingStatus, string> = {
  PENDING_PAYMENT: 'text-[#8C5A21]',
  PAYMENT_CONFIRMED: 'text-[#176B45]',
  ASSIGNING: 'text-[#8C5A21]',
  ASSIGNED: 'text-[#176B45]',
  PROFESSIONAL_ON_THE_WAY: 'text-[#176B45]',
  ARRIVED: 'text-[#0F472D]',
  IN_PROGRESS: 'text-[#176B45]',
  COMPLETED: 'text-[#176B45]',
  CANCELLED: 'text-[#8B3A3A]',
  REASSIGNMENT_REQUIRED: 'text-[#9B3B2B]',
  REFUND_PENDING: 'text-[#8C5A21]',
  REFUNDED: 'text-[#526158]',
  FAILED: 'text-[#9B3B2B]',
};

export const TIME_SLOTS = [
  '08:00 AM',
  '09:30 AM',
  '11:00 AM',
  '01:00 PM',
  '02:30 PM',
  '04:00 PM',
  '05:30 PM',
  '07:00 PM',
];

export const ACTIVE_FLOW_STEPS: BookingStatus[] = [
  'PAYMENT_CONFIRMED',
  'ASSIGNED',
  'PROFESSIONAL_ON_THE_WAY',
  'ARRIVED',
  'IN_PROGRESS',
  'COMPLETED',
];

export function formatINR(amount: number): string {
  return `₹${Math.round(amount).toLocaleString('en-IN')}`;
}

export function formatTimeAgo(iso: string): string {
  const diffMin = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (diffMin < 1) return 'Just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.round(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

export function formatDuration(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m === 0 ? `${h} hr` : `${h} hr ${m} min`;
}
