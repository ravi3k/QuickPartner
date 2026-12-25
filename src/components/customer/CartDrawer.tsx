import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Calendar,
  CheckCircle2,
  Clock,
  CreditCard,
  MapPin,
  Minus,
  Plus,
  ShieldCheck,
  Tag,
  Trash2,
  Zap,
  AlertCircle,
} from 'lucide-react';
import type {
  BookingRecord,
  BookingType,
  Coupon,
  CustomerProfile,
  PaymentMethod,
  RecurrencePattern,
  SavedAddress,
  ServiceAddon,
  ServiceItem,
} from '../../types/homesathi';
import { api } from '../../lib/api';
import { formatDuration, formatINR, TIME_SLOTS } from '../../lib/constants';
import { Modal } from '../ui/Primitives';

export interface CartEntry {
  serviceId: string;
  quantity: number;
  addonIds: string[];
}

interface CartDrawerProps {
  open: boolean;
  onClose: () => void;
  cart: CartEntry[];
  setCart: React.Dispatch<React.SetStateAction<CartEntry[]>>;
  services: ServiceItem[];
  addons: ServiceAddon[];
  customer: CustomerProfile;
  addresses: SavedAddress[];
  coupons: Coupon[];
  onBookingCreated: (booking: BookingRecord) => void;
  onNotify: (type: 'success' | 'error' | 'info', message: string) => void;
  razorpayLiveConfigured: boolean;
  initialMode?: BookingType;
}

export function CartDrawer({
  open,
  onClose,
  cart,
  setCart,
  services,
  addons,
  customer,
  addresses,
  coupons,
  onBookingCreated,
  onNotify,
  razorpayLiveConfigured,
  initialMode = 'INSTANT',
}: CartDrawerProps) {
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [bookingType, setBookingType] = useState<BookingType>(initialMode);
  const [recurrence, setRecurrence] = useState<RecurrencePattern>('WEEKLY');
  const [scheduledDate, setScheduledDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [scheduledSlot, setScheduledSlot] = useState(TIME_SLOTS[2]);
  const [addressId, setAddressId] = useState(addresses.find((a) => a.isDefault)?.id || addresses[0]?.id || '');
  const [instructions, setInstructions] = useState('');
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<string | null>(null);
  const [useCredits, setUseCredits] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('UPI');
  const [simulateFail, setSimulateFail] = useState(false);

  const [quote, setQuote] = useState<BookingRecord['pricing'] | null>(null);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [availability, setAvailability] = useState<{
    available: boolean;
    reason: string | null;
    eligibleCount: number;
    estimatedEtaMinutes: number | null;
    serviceAreaName?: string;
  } | null>(null);
  const [checkingAvail, setCheckingAvail] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [confirmed, setConfirmed] = useState<BookingRecord | null>(null);

  useEffect(() => {
    if (open) {
      setBookingType(initialMode);
      if (!addressId && addresses[0]?.id) setAddressId(addresses[0].id);
      if (confirmed && cart.length > 0) {
        setConfirmed(null);
        setStep(1);
      }
    }
  }, [open, initialMode, addresses, addressId, confirmed, cart.length]);

  useEffect(() => {
    if (!open || cart.length === 0) {
      setQuote(null);
      return;
    }
    let cancelled = false;
    setQuoteError(null);
    api
      .quoteBooking({
        customerId: customer.id,
        items: cart,
        couponCode: appliedCoupon,
        useCredits,
      })
      .then((res) => {
        if (!cancelled) setQuote(res.pricing);
      })
      .catch((err) => {
        if (!cancelled) {
          setQuoteError(err instanceof Error ? err.message : 'Unable to calculate price.');
          if (appliedCoupon) setAppliedCoupon(null);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [open, cart, appliedCoupon, useCredits, customer.id]);

  useEffect(() => {
    if (!open || cart.length === 0 || !addressId || step < 2) return;
    let cancelled = false;
    setCheckingAvail(true);
    const totalDur = cart.reduce((sum, entry) => {
      const s = services.find((x) => x.id === entry.serviceId);
      return sum + (s?.durationMinutes || 30) * entry.quantity;
    }, 0);

    api
      .checkAvailability({
        addressId,
        serviceIds: cart.map((c) => c.serviceId),
        bookingType,
        scheduledDate,
        scheduledSlot: bookingType === 'INSTANT' ? 'Now' : scheduledSlot,
        durationMinutes: totalDur,
        customerId: customer.id,
      })
      .then((res) => {
        if (!cancelled) setAvailability(res);
      })
      .catch(() => {
        if (!cancelled) setAvailability(null);
      })
      .finally(() => {
        if (!cancelled) setCheckingAvail(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open, cart, addressId, bookingType, scheduledDate, scheduledSlot, step, services, customer.id]);

  const updateQty = (serviceId: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((entry) => (entry.serviceId === serviceId ? { ...entry, quantity: entry.quantity + delta } : entry))
        .filter((entry) => entry.quantity > 0),
    );
  };

  const toggleAddon = (serviceId: string, addonId: string) => {
    setCart((prev) =>
      prev.map((entry) => {
        if (entry.serviceId !== serviceId) return entry;
        const exists = entry.addonIds.includes(addonId);
        return {
          ...entry,
          addonIds: exists ? entry.addonIds.filter((id) => id !== addonId) : [...entry.addonIds, addonId],
        };
      }),
    );
  };

  const handleConfirm = async () => {
    if (!addressId || cart.length === 0) return;
    setSubmitting(true);
    try {
      const res = await api.createBooking({
        customerId: customer.id,
        addressId,
        items: cart,
        bookingType,
        recurrencePattern: bookingType === 'RECURRING' ? recurrence : null,
        scheduledDate,
        scheduledSlot: bookingType === 'INSTANT' ? 'Now · Instant dispatch' : scheduledSlot,
        instructions,
        couponCode: appliedCoupon,
        useCredits,
        paymentMethod,
        simulatePaymentOutcome: simulateFail ? 'FAIL' : 'SUCCESS',
      });
      setConfirmed(res.booking);
      setStep(4);
      setCart([]);
      setAppliedCoupon(null);
      setInstructions('');
      setSimulateFail(false);
      onBookingCreated(res.booking);
      if (res.booking.status === 'FAILED') {
        onNotify('error', `Payment declined for ${res.booking.bookingCode}. You can inspect or retry in Bookings.`);
      } else {
        onNotify('success', `Booking ${res.booking.bookingCode} confirmed and matched.`);
      }
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Booking could not be placed.');
    } finally {
      setSubmitting(false);
    }
  };

  const totalItems = cart.reduce((sum, c) => sum + c.quantity, 0);

  return (
    <Modal
      open={open}
      onClose={onClose}
      wide
      title={confirmed ? 'Booking Summary' : `Checkout (${totalItems} ${totalItems === 1 ? 'service' : 'services'})`}
      subtitle={
        confirmed
          ? `Reference ${confirmed.bookingCode}`
          : `Step ${step} of 3 · ${step === 1 ? 'Review services & add-ons' : step === 2 ? 'Timing, address & availability' : 'Offers & payment'}`
      }
    >
      {confirmed ? (
        <div className="space-y-6">
          <div className={`p-5 rounded-xl border ${confirmed.status === 'FAILED' ? 'bg-[#FDF4F2] border-[#E8C5BF]' : 'bg-[#F0F8F3] border-[#CBE5D4]'}`}>
            <div className="flex items-start gap-3">
              {confirmed.status === 'FAILED' ? (
                <AlertCircle className="h-6 w-6 text-[#9B3B2B] shrink-0 mt-0.5" />
              ) : (
                <CheckCircle2 className="h-6 w-6 text-[#176B45] shrink-0 mt-0.5" />
              )}
              <div>
                <h3 className="font-display text-lg font-semibold text-[#202923]">
                  {confirmed.status === 'FAILED'
                    ? 'Payment verification failed'
                    : 'Your Home Sathi visit is confirmed'}
                </h3>
                <p className="text-sm text-[#526158] mt-1">
                  {confirmed.status === 'FAILED'
                    ? 'The simulated payment was declined. No amount was captured and no partner was dispatched.'
                    : confirmed.assignedProfessionalName
                    ? `${confirmed.assignedProfessionalName} has been auto-matched (${confirmed.assignedEtaMinutes ?? 18} min estimated arrival).`
                    : 'We are finalizing partner assignment in your locality.'}
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 border-y border-[#E2E8E3] py-4">
            <div>
              <p className="text-xs text-[#526158]">Booking ID</p>
              <p className="font-mono text-sm font-semibold text-[#202923] mt-0.5">{confirmed.bookingCode}</p>
            </div>
            <div>
              <p className="text-xs text-[#526158]">Start OTP</p>
              <p className="font-mono text-sm font-semibold text-[#176B45] mt-0.5 tabular-nums">{confirmed.startOtp}</p>
            </div>
            <div>
              <p className="text-xs text-[#526158]">Completion OTP</p>
              <p className="font-mono text-sm font-semibold text-[#202923] mt-0.5 tabular-nums">{confirmed.completionOtp}</p>
            </div>
          </div>

          <div className="flex flex-wrap justify-between items-center gap-3 text-sm">
            <span className="text-[#526158]">Total ({confirmed.paymentMethod} · {confirmed.paymentStatus})</span>
            <span className="font-mono text-base font-semibold text-[#202923] tabular-nums">
              {formatINR(confirmed.pricing.grandTotal)}
            </span>
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => {
                setConfirmed(null);
                setStep(1);
                onClose();
              }}
              className="px-5 py-2.5 rounded-xl bg-[#176B45] text-white text-sm font-medium hover:bg-[#125637] transition-colors"
            >
              Done & Track Visit
            </button>
          </div>
        </div>
      ) : cart.length === 0 ? (
        <div className="py-12 text-center">
          <p className="font-display text-base font-semibold text-[#202923]">Your booking cart is empty</p>
          <p className="text-sm text-[#526158] mt-1">Select one or more everyday care services to begin.</p>
          <button
            type="button"
            onClick={onClose}
            className="mt-5 px-5 py-2.5 rounded-xl bg-[#176B45] text-white text-sm font-medium hover:bg-[#125637]"
          >
            Browse Services
          </button>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Progress indicator */}
          <div className="flex items-center gap-2 text-xs font-medium">
            {([1, 2, 3] as const).map((idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => idx <= step && setStep(idx)}
                className={`flex-1 py-2 px-3 rounded-lg text-left transition-colors whitespace-nowrap truncate ${
                  step === idx
                    ? 'bg-[#DDF3E6] text-[#176B45]'
                    : idx < step
                    ? 'bg-[#F3F6F4] text-[#202923]'
                    : 'bg-[#FAFAF7] text-[#6F7F75]'
                }`}
              >
                {idx}. {idx === 1 ? 'Services' : idx === 2 ? 'Slot & Address' : 'Payment'}
              </button>
            ))}
          </div>

          {step === 1 && (
            <div className="space-y-4">
              {cart.map((entry) => {
                const srv = services.find((s) => s.id === entry.serviceId);
                if (!srv) return null;
                const srvAddons = addons.filter((a) => a.serviceId === srv.id && a.active);
                return (
                  <div key={entry.serviceId} className="pb-4 border-b border-[#E2E8E3] last:border-0">
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <h3 className="font-display text-base font-semibold text-[#202923]">{srv.name}</h3>
                        <p className="text-xs text-[#526158] mt-0.5 tabular-nums">
                          {formatINR(srv.price)} · {formatDuration(srv.durationMinutes)}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <div className="flex items-center rounded-lg border border-[#E2E8E3] bg-[#FAFAF7]">
                          <button
                            type="button"
                            onClick={() => updateQty(entry.serviceId, -1)}
                            className="h-9 w-9 flex items-center justify-center text-[#202923] hover:bg-[#ECEFE9] rounded-l-lg"
                            aria-label={`Decrease quantity for ${srv.name}`}
                          >
                            {entry.quantity === 1 ? <Trash2 className="h-3.5 w-3.5" /> : <Minus className="h-3.5 w-3.5" />}
                          </button>
                          <span className="w-7 text-center text-sm font-mono font-medium tabular-nums">
                            {entry.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => updateQty(entry.serviceId, 1)}
                            className="h-9 w-9 flex items-center justify-center text-[#202923] hover:bg-[#ECEFE9] rounded-r-lg"
                            aria-label={`Increase quantity for ${srv.name}`}
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>

                    {srvAddons.length > 0 && (
                      <div className="mt-3 flex flex-wrap gap-2">
                        {srvAddons.map((addon) => {
                          const checked = entry.addonIds.includes(addon.id);
                          return (
                            <button
                              key={addon.id}
                              type="button"
                              onClick={() => toggleAddon(srv.id, addon.id)}
                              className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                                checked
                                  ? 'bg-[#DDF3E6] border-[#176B45] text-[#0F472D]'
                                  : 'bg-white border-[#E2E8E3] text-[#526158] hover:border-[#176B45]'
                              }`}
                            >
                              {checked ? 'Added: ' : '+ '}
                              {addon.name} · {formatINR(addon.price)}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}

              {quote && (
                <div className="flex items-center justify-between pt-3 border-t border-[#E2E8E3] text-sm">
                  <div className="flex items-center gap-2 text-[#526158]">
                    <Clock className="h-4 w-4" />
                    <span className="tabular-nums">Est. duration: {formatDuration(quote.estimatedDurationMinutes)}</span>
                  </div>
                  <div className="font-mono font-semibold text-[#202923] tabular-nums">
                    Subtotal {formatINR(quote.subtotal + quote.addonsTotal)}
                  </div>
                </div>
              )}
            </div>
          )}

          {step === 2 && (
            <div className="space-y-5">
              <div>
                <p className="text-xs font-medium text-[#526158] mb-2">Booking mode</p>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: 'INSTANT', label: 'Instant', desc: 'In ~20 mins', icon: Zap },
                      { id: 'SCHEDULED', label: 'Scheduled', desc: 'Pick a slot', icon: Calendar },
                      { id: 'RECURRING', label: 'Recurring', desc: 'Auto-repeat', icon: Clock },
                    ] as const
                  ).map((mode) => {
                    const Icon = mode.icon;
                    const active = bookingType === mode.id;
                    return (
                      <button
                        key={mode.id}
                        type="button"
                        onClick={() => setBookingType(mode.id)}
                        className={`p-3 rounded-xl border text-left transition-colors ${
                          active ? 'bg-[#DDF3E6] border-[#176B45] text-[#0F472D]' : 'bg-white border-[#E2E8E3] text-[#202923]'
                        }`}
                      >
                        <Icon className="h-4 w-4 mb-1.5" />
                        <p className="text-sm font-semibold">{mode.label}</p>
                        <p className="text-xs opacity-75">{mode.desc}</p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {bookingType !== 'INSTANT' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-[#526158] mb-1.5" htmlFor="hs-booking-date">
                      Select date
                    </label>
                    <input
                      id="hs-booking-date"
                      type="date"
                      value={scheduledDate}
                      min={new Date().toISOString().slice(0, 10)}
                      onChange={(e) => setScheduledDate(e.target.value)}
                      className="w-full h-11 px-3 rounded-xl border border-[#E2E8E3] text-sm text-[#202923] bg-white"
                    />
                  </div>
                  {bookingType === 'RECURRING' && (
                    <div>
                      <label className="block text-xs font-medium text-[#526158] mb-1.5" htmlFor="hs-recurrence">
                        Frequency
                      </label>
                      <select
                        id="hs-recurrence"
                        value={recurrence}
                        onChange={(e) => setRecurrence(e.target.value as RecurrencePattern)}
                        className="w-full h-11 px-3 rounded-xl border border-[#E2E8E3] text-sm text-[#202923] bg-white"
                      >
                        <option value="DAILY">Daily</option>
                        <option value="WEEKLY">Weekly</option>
                        <option value="BIWEEKLY">Every 2 weeks</option>
                      </select>
                    </div>
                  )}
                  <div className="sm:col-span-2">
                    <p className="text-xs font-medium text-[#526158] mb-2">Available time slots</p>
                    <div className="grid grid-cols-4 gap-2">
                      {TIME_SLOTS.map((slot) => (
                        <button
                          key={slot}
                          type="button"
                          onClick={() => setScheduledSlot(slot)}
                          className={`py-2 px-2 rounded-lg text-xs font-medium border whitespace-nowrap transition-colors ${
                            scheduledSlot === slot
                              ? 'bg-[#176B45] text-white border-[#176B45]'
                              : 'bg-white text-[#202923] border-[#E2E8E3] hover:border-[#176B45]'
                          }`}
                        >
                          {slot}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              <div>
                <p className="text-xs font-medium text-[#526158] mb-2">Service address</p>
                <div className="space-y-2">
                  {addresses.map((addr) => {
                    const active = addressId === addr.id;
                    return (
                      <button
                        key={addr.id}
                        type="button"
                        onClick={() => setAddressId(addr.id)}
                        className={`w-full p-3.5 rounded-xl border text-left flex items-start gap-3 transition-colors ${
                          active ? 'bg-[#F0F8F3] border-[#176B45]' : 'bg-white border-[#E2E8E3] hover:border-[#CBD5CE]'
                        }`}
                      >
                        <MapPin className={`h-4 w-4 shrink-0 mt-0.5 ${active ? 'text-[#176B45]' : 'text-[#526158]'}`} />
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-[#202923]">
                            {addr.label} <span className="font-normal text-[#526158]">· {addr.locality}</span>
                          </p>
                          <p className="text-xs text-[#526158] mt-0.5 truncate">
                            {addr.line1}, {addr.pincode}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Real-time Availability Feedback */}
              <div className={`p-3.5 rounded-xl border text-sm ${checkingAvail ? 'bg-[#FAFAF7] border-[#E2E8E3]' : availability?.available ? 'bg-[#F0F8F3] border-[#CBE5D4]' : 'bg-[#FDF4F2] border-[#E8C5BF]'}`}>
                {checkingAvail ? (
                  <p className="text-[#526158]">Checking verified professional availability...</p>
                ) : availability?.available ? (
                  <div className="flex items-start gap-2.5 text-[#0F472D]">
                    <ShieldCheck className="h-4 w-4 shrink-0 mt-0.5" />
                    <div>
                      <p className="font-medium">
                        {availability.eligibleCount} verified {availability.eligibleCount === 1 ? 'partner' : 'partners'} ready in {availability.serviceAreaName}
                      </p>
                      <p className="text-xs opacity-80 mt-0.5 tabular-nums">
                        Estimated arrival: ~{availability.estimatedEtaMinutes ?? 20} min · No overlap conflicts detected
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-start gap-2.5 text-[#9B3B2B]">
                    <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                    <p>{availability?.reason || 'No professional available for this selection.'}</p>
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-[#526158] mb-1.5" htmlFor="hs-instructions">
                  Additional instructions (optional)
                </label>
                <textarea
                  id="hs-instructions"
                  rows={2}
                  value={instructions}
                  onChange={(e) => setInstructions(e.target.value)}
                  placeholder="Entry gate code, pet info, or where supplies are kept..."
                  className="w-full px-3 py-2.5 rounded-xl border border-[#E2E8E3] text-sm text-[#202923] bg-white resize-none"
                />
              </div>
            </div>
          )}

          {step === 3 && quote && (
            <div className="space-y-5">
              {/* Coupon Box */}
              <div>
                <p className="text-xs font-medium text-[#526158] mb-2">Apply offer coupon</p>
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <Tag className="h-4 w-4 text-[#6F7F75] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={couponInput}
                      onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                      placeholder="Enter code (e.g. FIRST50)"
                      className="w-full h-11 pl-9 pr-3 rounded-xl border border-[#E2E8E3] text-sm font-mono uppercase bg-white"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => setAppliedCoupon(couponInput.trim() || null)}
                    className="px-4 h-11 rounded-xl border border-[#176B45] text-[#176B45] text-sm font-medium hover:bg-[#DDF3E6] transition-colors whitespace-nowrap"
                  >
                    Apply
                  </button>
                </div>
                {quoteError && <p className="text-xs text-[#9B3B2B] mt-1.5">{quoteError}</p>}
                <div className="mt-2.5 flex flex-wrap gap-2">
                  {coupons.filter((c) => c.active).map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => {
                        setCouponInput(c.code);
                        setAppliedCoupon(c.code);
                      }}
                      className={`text-xs px-2.5 py-1 rounded-md border font-mono transition-colors ${
                        appliedCoupon === c.code
                          ? 'bg-[#176B45] text-white border-[#176B45]'
                          : 'bg-[#FAFAF7] text-[#202923] border-[#E2E8E3] hover:border-[#176B45]'
                      }`}
                    >
                      {c.code}
                    </button>
                  ))}
                </div>
              </div>

              {customer.walletCredits > 0 && (
                <label className="flex items-center justify-between gap-3 p-3.5 rounded-xl border border-[#E2E8E3] bg-[#FAFAF7] cursor-pointer">
                  <div>
                    <p className="text-sm font-medium text-[#202923]">Use promotional credits</p>
                    <p className="text-xs text-[#526158] tabular-nums">Available balance: {formatINR(customer.walletCredits)}</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={useCredits}
                    onChange={(e) => setUseCredits(e.target.checked)}
                    className="h-4 w-4 accent-[#176B45]"
                  />
                </label>
              )}

              {/* Payment Method */}
              <div>
                <p className="text-xs font-medium text-[#526158] mb-2">
                  Payment method · {razorpayLiveConfigured ? 'Razorpay Live' : 'Demo Server Verification'}
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {(['UPI', 'CARD', 'WALLET', 'CREDITS'] as PaymentMethod[]).map((method) => (
                    <button
                      key={method}
                      type="button"
                      onClick={() => setPaymentMethod(method)}
                      className={`py-2.5 px-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                        paymentMethod === method
                          ? 'bg-[#DDF3E6] border-[#176B45] text-[#0F472D]'
                          : 'bg-white border-[#E2E8E3] text-[#202923]'
                      }`}
                    >
                      <CreditCard className="h-3.5 w-3.5" />
                      {method}
                    </button>
                  ))}
                </div>
                {!razorpayLiveConfigured && (
                  <label className="mt-3 flex items-center gap-2 text-xs text-[#526158] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={simulateFail}
                      onChange={(e) => setSimulateFail(e.target.checked)}
                      className="h-3.5 w-3.5 accent-[#9B3B2B]"
                    />
                    Test failed payment handling on server verification
                  </label>
                )}
              </div>

              {/* Transparent Price Breakdown */}
              <div className="rounded-xl bg-[#FAFAF7] border border-[#E2E8E3] p-4 space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-[#526158]">Services subtotal</span>
                  <span className="font-mono tabular-nums">{formatINR(quote.subtotal)}</span>
                </div>
                {quote.addonsTotal > 0 && (
                  <div className="flex justify-between">
                    <span className="text-[#526158]">Add-ons</span>
                    <span className="font-mono tabular-nums">{formatINR(quote.addonsTotal)}</span>
                  </div>
                )}
                {quote.discount > 0 && (
                  <div className="flex justify-between text-[#176B45]">
                    <span>Discount {quote.couponCode ? `(${quote.couponCode})` : ''}</span>
                    <span className="font-mono tabular-nums">-{formatINR(quote.discount)}</span>
                  </div>
                )}
                {quote.creditsUsed > 0 && (
                  <div className="flex justify-between text-[#176B45]">
                    <span>Credits applied</span>
                    <span className="font-mono tabular-nums">-{formatINR(quote.creditsUsed)}</span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span className="text-[#526158]">Safety & platform fee</span>
                  <span className="font-mono tabular-nums">{formatINR(quote.platformFee)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#526158]">Taxes (GST)</span>
                  <span className="font-mono tabular-nums">{formatINR(quote.taxAmount)}</span>
                </div>
                <div className="flex justify-between pt-2 border-t border-[#E2E8E3] font-semibold text-[#202923]">
                  <span>Total payable</span>
                  <span className="font-mono text-base tabular-nums">{formatINR(quote.grandTotal)}</span>
                </div>
                <p className="text-[11px] text-[#526158] pt-1 tabular-nums">
                  Fair pay transparency: Your professional earns {formatINR(quote.professionalPayout.netPayout)} (incl. ₹{quote.professionalPayout.travelAllowance} travel allowance).
                </p>
              </div>
            </div>
          )}

          {/* Footer Navigation */}
          <div className="flex items-center justify-between gap-3 pt-4 border-t border-[#E2E8E3]">
            {step > 1 ? (
              <button
                type="button"
                onClick={() => setStep((prev) => (prev - 1) as 1 | 2 | 3)}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-[#E2E8E3] text-sm font-medium text-[#202923] hover:bg-[#FAFAF7]"
              >
                <ArrowLeft className="h-4 w-4" />
                Back
              </button>
            ) : (
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 text-sm font-medium text-[#526158] hover:text-[#202923]"
              >
                Add more services
              </button>
            )}

            {step < 3 ? (
              <button
                type="button"
                disabled={step === 2 && (!availability?.available || checkingAvail)}
                onClick={() => setStep((prev) => (prev + 1) as 1 | 2 | 3)}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#176B45] text-white text-sm font-medium hover:bg-[#125637] disabled:opacity-45 disabled:cursor-not-allowed transition-colors"
              >
                Continue
                <ArrowRight className="h-4 w-4" />
              </button>
            ) : (
              <button
                type="button"
                disabled={submitting || !quote}
                onClick={handleConfirm}
                className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-[#176B45] text-white text-sm font-medium hover:bg-[#125637] disabled:opacity-50 transition-colors tabular-nums"
              >
                {submitting ? 'Verifying payment...' : `Pay & Confirm ${quote ? formatINR(quote.grandTotal) : ''}`}
              </button>
            )}
          </div>
        </div>
      )}
    </Modal>
  );
}
