import React, { useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  MapPin,
  Phone,
  ShieldCheck,
  Star,
} from 'lucide-react';
import type { BookingRecord, ProfessionalProfile } from '../../types/homesathi';
import { api } from '../../lib/api';
import {
  ACTIVE_FLOW_STEPS,
  formatDuration,
  formatINR,
  formatTimeAgo,
  STATUS_LABELS,
  TIME_SLOTS,
} from '../../lib/constants';
import { Avatar, Modal, StatusText } from '../ui/Primitives';

interface BookingTrackerModalProps {
  booking: BookingRecord | null;
  professional: ProfessionalProfile | undefined;
  onClose: () => void;
  onRefresh: () => void;
  onNotify: (type: 'success' | 'error' | 'info', message: string) => void;
}

export function BookingTrackerModal({
  booking,
  professional,
  onClose,
  onRefresh,
  onNotify,
}: BookingTrackerModalProps) {
  const [showCancel, setShowCancel] = useState(false);
  const [showReschedule, setShowReschedule] = useState(false);
  const [showComplaint, setShowComplaint] = useState(false);
  const [newDate, setNewDate] = useState(booking?.scheduledDate || new Date().toISOString().slice(0, 10));
  const [newSlot, setNewSlot] = useState(TIME_SLOTS[3]);
  const [complaintText, setComplaintText] = useState('');
  const [complaintCategory, setComplaintCategory] = useState('Service Quality');
  const [ratingVal, setRatingVal] = useState(5);
  const [reviewText, setReviewText] = useState('');
  const [busy, setBusy] = useState(false);

  if (!booking) return null;

  const activeIdx = ACTIVE_FLOW_STEPS.indexOf(booking.status);
  const canCancel = !['COMPLETED', 'CANCELLED', 'REFUNDED', 'REFUND_PENDING'].includes(booking.status);
  const canReschedule = ['ASSIGNED', 'ASSIGNING', 'PAYMENT_CONFIRMED'].includes(booking.status);

  const handleCancel = async () => {
    setBusy(true);
    try {
      await api.transitionBooking(booking.id, {
        nextStatus: 'CANCELLED',
        actorRole: 'customer',
        actorName: booking.customerName,
        reason: 'Cancelled by customer from booking tracker',
      });
      onNotify('info', `Booking ${booking.bookingCode} cancelled. Eligible refund queued.`);
      setShowCancel(false);
      onRefresh();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to cancel booking.');
    } finally {
      setBusy(false);
    }
  };

  const handleReschedule = async () => {
    setBusy(true);
    try {
      await api.rescheduleBooking(booking.id, newDate, newSlot);
      onNotify('success', `Rescheduled to ${newDate} at ${newSlot}.`);
      setShowReschedule(false);
      onRefresh();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to reschedule.');
    } finally {
      setBusy(false);
    }
  };

  const handleSos = async () => {
    setBusy(true);
    try {
      await api.fileComplaint({
        bookingId: booking.id,
        reporterRole: 'customer',
        reporterName: booking.customerName,
        category: 'Emergency SOS',
        severity: 'CRITICAL',
        description: `Emergency SOS triggered during active visit at ${booking.address.locality}. Operations notified immediately.`,
      });
      onNotify('error', 'Emergency SOS logged with Home Sathi Safety Desk. Operations alerted.');
      onRefresh();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to trigger SOS.');
    } finally {
      setBusy(false);
    }
  };

  const handleComplaintSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!complaintText.trim()) return;
    setBusy(true);
    try {
      await api.fileComplaint({
        bookingId: booking.id,
        reporterRole: 'customer',
        reporterName: booking.customerName,
        category: complaintCategory,
        severity: 'MEDIUM',
        description: complaintText.trim(),
      });
      onNotify('success', 'Support complaint submitted. Ticket visible in Admin console.');
      setComplaintText('');
      setShowComplaint(false);
      onRefresh();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Could not submit complaint.');
    } finally {
      setBusy(false);
    }
  };

  const handleConsentToggle = async () => {
    setBusy(true);
    try {
      await api.updatePhotoConsent(booking.id, !booking.photoConsentGranted);
      onNotify('info', !booking.photoConsentGranted ? 'Photo evidence consent enabled for this booking.' : 'Photo evidence consent withdrawn.');
      onRefresh();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to update consent.');
    } finally {
      setBusy(false);
    }
  };

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api.submitReview(booking.id, ratingVal, reviewText);
      onNotify('success', 'Thank you for rating your Home Sathi visit.');
      onRefresh();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to submit review.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={Boolean(booking)}
      onClose={onClose}
      wide
      title={`Booking ${booking.bookingCode}`}
      subtitle={`${booking.scheduledDate} · ${booking.scheduledSlot} · ${formatDuration(booking.estimatedDurationMinutes)}`}
    >
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#E2E8E3]">
          <StatusText status={booking.status} className="text-sm" />
          <div className="font-mono text-sm font-semibold text-[#202923] tabular-nums">
            {formatINR(booking.pricing.grandTotal)} · {booking.paymentMethod} ({booking.paymentStatus})
          </div>
        </div>

        {/* Visual Progress Stepper */}
        {activeIdx >= 0 && (
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
            {ACTIVE_FLOW_STEPS.map((st, idx) => {
              const done = idx <= activeIdx;
              return (
                <div key={st} className="space-y-1.5">
                  <div className={`h-1.5 rounded-full transition-colors ${done ? 'bg-[#176B45]' : 'bg-[#E2E8E3]'}`} />
                  <p className={`text-[11px] leading-tight ${done ? 'text-[#202923] font-medium' : 'text-[#6F7F75]'}`}>
                    {STATUS_LABELS[st].replace('Partner ', '').replace('Service in ', '')}
                  </p>
                </div>
              );
            })}
          </div>
        )}

        {/* Professional & OTP Security Card */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="p-4 rounded-xl border border-[#E2E8E3] bg-[#FAFAF7]">
            <p className="text-xs font-medium text-[#526158] mb-3">Assigned professional</p>
            {professional ? (
              <div className="flex items-start gap-3">
                <Avatar name={professional.fullName} initials={professional.initials} photoUrl={professional.photoUrl} size="lg" />
                <div className="min-w-0 flex-1">
                  <p className="font-display text-base font-semibold text-[#202923]">{professional.fullName}</p>
                  <p className="text-xs text-[#526158] mt-0.5">
                    {professional.locality} · {professional.rating} rating · {professional.completedJobs} visits
                  </p>
                  <div className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-[#176B45]">
                    <ShieldCheck className="h-3.5 w-3.5" />
                    KYC & background verified
                  </div>
                  {booking.assignedEtaMinutes !== null && booking.status === 'PROFESSIONAL_ON_THE_WAY' && (
                    <p className="text-xs font-semibold text-[#202923] mt-1.5 tabular-nums">
                      Estimated arrival: {booking.assignedEtaMinutes} minutes
                    </p>
                  )}
                </div>
              </div>
            ) : (
              <p className="text-sm text-[#526158]">Matching the nearest verified partner for your locality.</p>
            )}
          </div>

          <div className="p-4 rounded-xl border border-[#E2E8E3] bg-[#FAFAF7] flex flex-col justify-between gap-3">
            <p className="text-xs font-medium text-[#526158]">Verification OTPs (share only in person)</p>
            <div className="grid grid-cols-2 gap-3">
              <div className="bg-white rounded-lg border border-[#E2E8E3] p-3">
                <p className="text-[11px] text-[#526158]">Start OTP</p>
                <p className="font-mono text-xl font-semibold text-[#176B45] tracking-widest mt-0.5 tabular-nums">
                  {booking.startOtp}
                </p>
                <p className="text-[11px] text-[#526158] mt-1">
                  {booking.startOtpVerified ? 'Verified' : 'Awaiting arrival'}
                </p>
              </div>
              <div className="bg-white rounded-lg border border-[#E2E8E3] p-3">
                <p className="text-[11px] text-[#526158]">Finish OTP</p>
                <p className="font-mono text-xl font-semibold text-[#202923] tracking-widest mt-0.5 tabular-nums">
                  {booking.completionOtp}
                </p>
                <p className="text-[11px] text-[#526158] mt-1">
                  {booking.completionOtpVerified ? 'Verified' : 'Share after check'}
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Simulated Privacy-Safe Active Location View */}
        {['PROFESSIONAL_ON_THE_WAY', 'ARRIVED', 'IN_PROGRESS'].includes(booking.status) && (
          <div className="rounded-xl border border-[#E2E8E3] bg-[#F2F6F3] p-4 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <MapPin className="h-5 w-5 text-[#176B45] shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-semibold text-[#202923]">Active visit location sharing</p>
                <p className="text-xs text-[#526158] mt-0.5">
                  Enabled only during active bookings for {booking.address.locality}. Automatically ends at completion.
                </p>
              </div>
            </div>
            <div className="text-xs font-mono text-[#176B45] font-medium tabular-nums">
              {booking.status === 'PROFESSIONAL_ON_THE_WAY' ? `~${booking.assignedEtaMinutes ?? 11} min away` : 'At location'}
            </div>
          </div>
        )}

        {/* Services & Address */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
          <div>
            <p className="text-xs font-medium text-[#526158] mb-2">Booked services</p>
            <div className="divide-y divide-[#E2E8E3]">
              {booking.items.map((item) => (
                <div key={item.serviceId} className="py-2 flex justify-between text-sm">
                  <div>
                    <span className="font-medium text-[#202923]">
                      {item.quantity}x {item.serviceName}
                    </span>
                    {item.addonNames.length > 0 && (
                      <p className="text-xs text-[#526158]">+ {item.addonNames.join(', ')}</p>
                    )}
                  </div>
                  <span className="font-mono tabular-nums text-[#202923]">{formatINR(item.lineTotal)}</span>
                </div>
              ))}
            </div>
          </div>
          <div>
            <p className="text-xs font-medium text-[#526158] mb-2">Visit address</p>
            <p className="text-sm font-medium text-[#202923]">{booking.address.label} · {booking.address.locality}</p>
            <p className="text-xs text-[#526158] mt-0.5">{booking.address.line1}, {booking.address.city} {booking.address.pincode}</p>
            {booking.instructions && (
              <p className="text-xs text-[#526158] mt-2">Note: {booking.instructions}</p>
            )}
          </div>
        </div>

        {/* Consent-gated photo evidence & Safety Actions */}
        <div className="flex flex-wrap items-center justify-between gap-3 py-3 border-y border-[#E2E8E3]">
          <button
            type="button"
            disabled={busy}
            onClick={handleConsentToggle}
            className="inline-flex items-center gap-2 text-xs font-medium text-[#202923] hover:text-[#176B45]"
          >
            <Camera className="h-4 w-4 text-[#176B45]" />
            <span>
              Photo evidence consent: <strong>{booking.photoConsentGranted ? 'Granted' : 'Off'}</strong>
            </span>
          </button>

          <div className="flex flex-wrap items-center gap-2">
            {canReschedule && (
              <button
                type="button"
                onClick={() => setShowReschedule((v) => !v)}
                className="px-3 py-1.5 rounded-lg border border-[#E2E8E3] text-xs font-medium text-[#202923] hover:bg-[#FAFAF7]"
              >
                Reschedule
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowComplaint((v) => !v)}
              className="px-3 py-1.5 rounded-lg border border-[#E2E8E3] text-xs font-medium text-[#202923] hover:bg-[#FAFAF7]"
            >
              Report issue
            </button>
            {canCancel && (
              <button
                type="button"
                onClick={() => setShowCancel((v) => !v)}
                className="px-3 py-1.5 rounded-lg border border-[#E8C5BF] text-xs font-medium text-[#9B3B2B] hover:bg-[#FDF4F2]"
              >
                Cancel
              </button>
            )}
            {['PROFESSIONAL_ON_THE_WAY', 'ARRIVED', 'IN_PROGRESS'].includes(booking.status) && (
              <button
                type="button"
                disabled={busy}
                onClick={handleSos}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#9B3B2B] text-white text-xs font-semibold hover:bg-[#7E2F22]"
              >
                <AlertTriangle className="h-3.5 w-3.5" />
                Emergency SOS
              </button>
            )}
          </div>
        </div>

        {showReschedule && (
          <div className="p-4 rounded-xl bg-[#FAFAF7] border border-[#E2E8E3] space-y-3">
            <p className="text-sm font-semibold text-[#202923]">Choose a new slot</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="date"
                value={newDate}
                onChange={(e) => setNewDate(e.target.value)}
                className="h-10 px-3 rounded-lg border border-[#E2E8E3] bg-white text-sm"
              />
              <select
                value={newSlot}
                onChange={(e) => setNewSlot(e.target.value)}
                className="h-10 px-3 rounded-lg border border-[#E2E8E3] bg-white text-sm"
              >
                {TIME_SLOTS.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>
            <button
              type="button"
              disabled={busy}
              onClick={handleReschedule}
              className="px-4 py-2 rounded-lg bg-[#176B45] text-white text-xs font-medium"
            >
              Confirm Reschedule
            </button>
          </div>
        )}

        {showCancel && (
          <div className="p-4 rounded-xl bg-[#FDF4F2] border border-[#E8C5BF] flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-[#202923]">Cancel this booking? Paid orders automatically enter refund processing.</p>
            <button
              type="button"
              disabled={busy}
              onClick={handleCancel}
              className="px-4 py-2 rounded-lg bg-[#9B3B2B] text-white text-xs font-medium"
            >
              Yes, cancel visit
            </button>
          </div>
        )}

        {showComplaint && (
          <form onSubmit={handleComplaintSubmit} className="p-4 rounded-xl bg-[#FAFAF7] border border-[#E2E8E3] space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <select
                value={complaintCategory}
                onChange={(e) => setComplaintCategory(e.target.value)}
                className="h-10 px-3 rounded-lg border border-[#E2E8E3] bg-white text-sm"
              >
                <option value="Service Quality">Service Quality</option>
                <option value="Delay / Arrival">Delay / Arrival</option>
                <option value="Billing / Refund">Billing / Refund</option>
                <option value="Safety Concern">Safety Concern</option>
              </select>
            </div>
            <textarea
              rows={2}
              required
              value={complaintText}
              onChange={(e) => setComplaintText(e.target.value)}
              placeholder="Describe the issue so our support desk can help..."
              className="w-full p-3 rounded-lg border border-[#E2E8E3] bg-white text-sm"
            />
            <button
              type="submit"
              disabled={busy}
              className="px-4 py-2 rounded-lg bg-[#176B45] text-white text-xs font-medium"
            >
              Submit Complaint
            </button>
          </form>
        )}

        {/* Rating after completion */}
        {booking.status === 'COMPLETED' && !booking.reviewSubmitted && (
          <form onSubmit={handleReviewSubmit} className="p-4 rounded-xl bg-[#F0F8F3] border border-[#CBE5D4] space-y-3">
            <p className="text-sm font-semibold text-[#202923]">Rate your visit with {booking.assignedProfessionalName}</p>
            <div className="flex gap-1.5">
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setRatingVal(n)}
                  className={`p-1.5 rounded-lg ${n <= ratingVal ? 'text-[#E08A3C]' : 'text-[#CBD5CE]'}`}
                  aria-label={`Rate ${n} stars`}
                >
                  <Star className="h-6 w-6 fill-current" />
                </button>
              ))}
            </div>
            <input
              type="text"
              value={reviewText}
              onChange={(e) => setReviewText(e.target.value)}
              placeholder="Share feedback on punctuality and cleaning quality..."
              className="w-full h-10 px-3 rounded-lg border border-[#CBE5D4] bg-white text-sm"
            />
            <button type="submit" disabled={busy} className="px-4 py-2 rounded-lg bg-[#176B45] text-white text-xs font-medium">
              Submit Review
            </button>
          </form>
        )}

        {booking.reviewSubmitted && (
          <div className="flex items-center gap-2 text-xs text-[#176B45] font-medium">
            <CheckCircle2 className="h-4 w-4" />
            <span>You rated this visit {booking.rating}/5 stars.</span>
          </div>
        )}

        {/* Immutable Status History */}
        <div>
          <p className="text-xs font-medium text-[#526158] mb-3">Booking status history (immutable audit trail)</p>
          <div className="space-y-2.5">
            {[...booking.history].reverse().map((h) => (
              <div key={h.id} className="flex items-start justify-between gap-4 text-xs pb-2 border-b border-[#F0F3F0] last:border-0">
                <div>
                  <span className="font-medium text-[#202923]">{STATUS_LABELS[h.toStatus]}</span>
                  <span className="text-[#526158]"> · {h.reason}</span>
                  <p className="text-[#6F7F75] mt-0.5">{h.actorName} ({h.actorRole})</p>
                </div>
                <span className="font-mono text-[#6F7F75] whitespace-nowrap shrink-0 tabular-nums">
                  {formatTimeAgo(h.timestamp)}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-between pt-2 text-xs text-[#526158]">
          <span className="inline-flex items-center gap-1.5">
            <Phone className="h-3.5 w-3.5" />
            24x7 Safety Helpline: 1800-102-SATHI
          </span>
          {booking.razorpayOrderId && (
            <span className="font-mono">Order: {booking.razorpayOrderId}</span>
          )}
        </div>
      </div>
    </Modal>
  );
}
