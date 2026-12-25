import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Calendar,
  Check,
  Clock,
  Copy,
  Headphones,
  Home,
  LayoutGrid,
  LogOut,
  MapPin,
  Plus,
  RotateCcw,
  Search,
  ShieldCheck,
  ShoppingBag,
  Tag,
  User,
  Zap,
} from 'lucide-react';
import type {
  BookingRecord,
  BookingType,
  EcosystemBootstrap,
  ServiceItem,
} from '../../types/homesathi';
import { api, setAuthToken } from '../../lib/api';
import { BRAND_HERO_IMG, formatDuration, formatINR } from '../../lib/constants';
import { Avatar, Modal, ServiceMedia, StatusText } from '../ui/Primitives';
import { BookingTrackerModal } from './BookingTrackerModal';
import { CartDrawer, type CartEntry } from './CartDrawer';

type CustomerTab = 'home' | 'services' | 'bookings' | 'offers' | 'profile';

interface CustomerAppViewProps {
  data: EcosystemBootstrap;
  onRefresh: () => void;
  onNotify: (type: 'success' | 'error' | 'info', message: string) => void;
  cart: CartEntry[];
  setCart: React.Dispatch<React.SetStateAction<CartEntry[]>>;
  cartOpen: boolean;
  setCartOpen: (open: boolean) => void;
}

export function CustomerAppView({
  data,
  onRefresh,
  onNotify,
  cart,
  setCart,
  cartOpen,
  setCartOpen,
}: CustomerAppViewProps) {
  const [tab, setTab] = useState<CustomerTab>('home');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [showUpcoming, setShowUpcoming] = useState(false);
  const [checkoutMode, setCheckoutMode] = useState<BookingType>('INSTANT');
  const [trackedBookingId, setTrackedBookingId] = useState<string | null>(null);
  const [detailService, setDetailService] = useState<ServiceItem | null>(null);
  const [selectedAddressId, setSelectedAddressId] = useState<string>(
    data.addresses.find((a) => a.isDefault)?.id || data.addresses[0]?.id || '',
  );
  const [addressModalOpen, setAddressModalOpen] = useState(false);
  const [newAddr, setNewAddr] = useState({ label: 'Office', line1: '', landmark: '', locality: 'Indiranagar', pincode: '560038' });

  // Phone OTP session (browse-before-login supported)
  const [authUser, setAuthUser] = useState<{ name: string; phone: string } | null>(null);
  const [otpPhone, setOtpPhone] = useState(data.customer.phone);
  const [otpSent, setOtpSent] = useState(false);
  const [demoOtpHint, setDemoOtpHint] = useState<string | null>(null);
  const [otpInput, setOtpInput] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  const selectedAddress =
    data.addresses.find((a) => a.id === selectedAddressId) || data.addresses[0];

  const myBookings = useMemo(
    () => data.bookings.filter((b) => b.customerId === data.customer.id),
    [data.bookings, data.customer.id],
  );

  const activeBooking = useMemo(
    () =>
      myBookings.find((b) =>
        ['ASSIGNED', 'PROFESSIONAL_ON_THE_WAY', 'ARRIVED', 'IN_PROGRESS', 'ASSIGNING'].includes(b.status),
      ),
    [myBookings],
  );

  const trackedBooking = useMemo(
    () => data.bookings.find((b) => b.id === trackedBookingId) || null,
    [data.bookings, trackedBookingId],
  );

  const launchCoreServices = useMemo(
    () => data.services.filter((s) => s.isLaunchCore && s.active),
    [data.services],
  );

  const filteredServices = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return data.services.filter((s) => {
      if (!showUpcoming && !s.active) return false;
      if (selectedCategory !== 'all' && s.categoryId !== selectedCategory) return false;
      if (q && !s.name.toLowerCase().includes(q) && !s.shortDescription.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [data.services, searchQuery, selectedCategory, showUpcoming]);

  const addToCart = (service: ServiceItem, openImmediately = false) => {
    if (!service.active) {
      onNotify('info', `${service.name} is planned for our upcoming rollout and can be enabled in Admin.`);
      return;
    }
    setCart((prev) => {
      const existing = prev.find((c) => c.serviceId === service.id);
      if (existing) {
        return prev.map((c) => (c.serviceId === service.id ? { ...c, quantity: Math.min(6, c.quantity + 1) } : c));
      }
      return [...prev, { serviceId: service.id, quantity: 1, addonIds: [] }];
    });
    if (openImmediately) {
      setCheckoutMode('INSTANT');
      setCartOpen(true);
    } else {
      onNotify('success', `Added ${service.name} to booking cart.`);
    }
  };

  const handleRebook = (booking: BookingRecord) => {
    const entries: CartEntry[] = booking.items
      .filter((i) => data.services.some((s) => s.id === i.serviceId && s.active))
      .map((i) => ({ serviceId: i.serviceId, quantity: i.quantity, addonIds: i.addonIds }));
    if (entries.length === 0) {
      onNotify('info', 'These services are not currently active.');
      return;
    }
    setCart(entries);
    setCheckoutMode('SCHEDULED');
    setCartOpen(true);
  };

  const cartCount = cart.reduce((s, c) => s + c.quantity, 0);
  const cartTotal = cart.reduce((s, c) => {
    const srv = data.services.find((x) => x.id === c.serviceId);
    return s + (srv?.price || 0) * c.quantity;
  }, 0);

  const handleRequestOtp = async () => {
    setAuthBusy(true);
    try {
      const res = await api.requestOtp(otpPhone);
      setOtpSent(true);
      setDemoOtpHint(res.demoOtp || null);
      onNotify('info', res.demoOtp ? `Verification code sent (Demo OTP: ${res.demoOtp}).` : 'OTP sent to your phone.');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to send OTP.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthBusy(true);
    try {
      const res = await api.verifyOtp({
        phone: otpPhone,
        otp: otpInput,
        fullName: data.customer.fullName,
        role: 'customer',
      });
      setAuthToken(res.token);
      setAuthUser({ name: res.name, phone: res.phone });
      setOtpSent(false);
      setOtpInput('');
      setDemoOtpHint(null);
      onNotify('success', `Signed in as ${res.name}.`);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Invalid OTP code.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSaveAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.addAddress({
        customerId: data.customer.id,
        label: newAddr.label,
        line1: newAddr.line1,
        landmark: newAddr.landmark,
        locality: newAddr.locality,
        city: 'Bengaluru',
        pincode: newAddr.pincode,
        isDefault: false,
      });
      setAddressModalOpen(false);
      setNewAddr({ label: 'Office', line1: '', landmark: '', locality: 'Indiranagar', pincode: '560038' });
      onNotify('success', 'New address saved.');
      onRefresh();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Could not save address.');
    }
  };

  const handleMembershipSwitch = async (membershipId: string | null) => {
    try {
      await api.updateMembership(data.customer.id, membershipId);
      onNotify('success', membershipId ? 'Membership plan activated.' : 'Membership cancelled.');
      onRefresh();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to update membership.');
    }
  };

  const navItems: Array<{ id: CustomerTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'home', label: 'Home', icon: Home },
    { id: 'services', label: 'Services', icon: LayoutGrid },
    { id: 'bookings', label: 'Bookings', icon: Calendar },
    { id: 'offers', label: 'Offers', icon: Tag },
    { id: 'profile', label: 'Profile', icon: User },
  ];

  return (
    <div className="min-h-[calc(100vh-116px)] pb-24 md:pb-16">
      {/* Sub-navigation bar (desktop) */}
      <div className="border-b border-[#E2E8E3] bg-[#FAFAF7]/95 backdrop-blur-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-12 flex items-center justify-between gap-4">
          <div className="hidden md:flex items-center gap-6">
            {navItems.map((item) => {
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`h-12 text-sm font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'border-[#176B45] text-[#176B45]'
                      : 'border-transparent text-[#526158] hover:text-[#202923]'
                  }`}
                >
                  {item.label}
                  {item.id === 'bookings' && myBookings.length > 0 && (
                    <span className="ml-1.5 font-mono text-xs opacity-70 tabular-nums">{myBookings.length}</span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2 min-w-0">
            <MapPin className="h-4 w-4 text-[#176B45] shrink-0" />
            <select
              aria-label="Current delivery address"
              value={selectedAddress?.id || ''}
              onChange={(e) => setSelectedAddressId(e.target.value)}
              className="bg-transparent text-xs sm:text-sm font-medium text-[#202923] truncate max-w-[210px] sm:max-w-[280px] focus:outline-none"
            >
              {data.addresses.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.label} — {a.locality}, {a.pincode}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 sm:pt-8 space-y-12">
        {tab === 'home' && (
          <>
            {/* Editorial Hero Split */}
            <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
              <div className="lg:col-span-6 flex flex-col justify-between py-2 lg:py-4">
                <div>
                  <p className="text-xs font-medium text-[#176B45] tracking-wide mb-3">
                    Indiranagar · Koramangala · HSR Layout
                  </p>
                  <h1 className="font-display text-4xl sm:text-5xl font-bold tracking-tight text-[#202923] leading-[1.08] text-balance">
                    Your Home. Our Responsibility.
                  </h1>
                  <p className="mt-4 text-base text-[#526158] leading-relaxed max-w-lg">
                    Book background-verified household professionals in minutes for fan cleaning, utensils, fridge detailing, and everyday mopping — with upfront pricing and OTP-secured visits.
                  </p>

                  {/* Search bar */}
                  <div className="mt-6 flex items-center gap-2 max-w-lg">
                    <div className="relative flex-1">
                      <Search className="h-4 w-4 text-[#6F7F75] absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="search"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && searchQuery.trim()) setTab('services');
                        }}
                        placeholder="Search fan, utensils, fridge, mopping..."
                        className="w-full h-12 pl-10 pr-4 rounded-xl bg-white border border-[#E2E8E3] text-sm text-[#202923] placeholder:text-[#6F7F75]"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => setTab('services')}
                      className="h-12 px-5 rounded-xl bg-[#202923] text-white text-sm font-medium hover:bg-[#176B45] transition-colors whitespace-nowrap shrink-0"
                    >
                      Search
                    </button>
                  </div>

                  {/* Primary Action Pair */}
                  <div className="mt-6 flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        setCheckoutMode('INSTANT');
                        if (cart.length === 0 && launchCoreServices[0]) {
                          addToCart(launchCoreServices[0], true);
                        } else {
                          setCartOpen(true);
                        }
                      }}
                      className="inline-flex items-center gap-2 h-12 px-6 rounded-xl bg-[#176B45] text-white text-sm font-semibold hover:bg-[#125637] transition-colors whitespace-nowrap"
                    >
                      <Zap className="h-4 w-4" />
                      Book Instant Visit
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setCheckoutMode('SCHEDULED');
                        setTab('services');
                      }}
                      className="inline-flex items-center gap-2 h-12 px-6 rounded-xl bg-white border border-[#E2E8E3] text-[#202923] text-sm font-semibold hover:border-[#176B45] transition-colors whitespace-nowrap"
                    >
                      <Calendar className="h-4 w-4 text-[#176B45]" />
                      Schedule a Slot
                    </button>
                  </div>
                </div>

                {/* Claim-adjacent calm proof strip */}
                <div className="mt-8 pt-6 border-t border-[#E2E8E3] grid grid-cols-3 gap-4 max-w-lg">
                  <div>
                    <p className="font-mono text-xl font-semibold text-[#202923] tabular-nums">18 min</p>
                    <p className="text-xs text-[#526158] mt-0.5">Avg. arrival time</p>
                  </div>
                  <div>
                    <p className="font-mono text-xl font-semibold text-[#202923] tabular-nums">₹99</p>
                    <p className="text-xs text-[#526158] mt-0.5">Starting visit fee</p>
                  </div>
                  <div>
                    <p className="font-mono text-xl font-semibold text-[#202923] tabular-nums">100%</p>
                    <p className="text-xs text-[#526158] mt-0.5">KYC verified pros</p>
                  </div>
                </div>
              </div>

              <div className="lg:col-span-6">
                <div className="relative h-72 sm:h-96 lg:h-full rounded-2xl overflow-hidden bg-[#E6ECE8]">
                  <img
                    src={BRAND_HERO_IMG}
                    alt="Sunlit modern Indian apartment living room cared for by Home Sathi"
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#202923]/65 via-[#202923]/10 to-transparent" />
                  <div className="absolute bottom-5 left-5 right-5 flex flex-wrap items-end justify-between gap-3 text-white">
                    <div>
                      <p className="text-xs text-white/85">Trusted everyday home care</p>
                      <p className="font-display text-lg font-semibold mt-0.5">OTP-secured arrivals & transparent payouts</p>
                    </div>
                  </div>
                </div>
              </div>
            </section>

            {/* Active Upcoming Booking Widget */}
            {activeBooking && (
              <section className="rounded-2xl bg-[#DDF3E6]/65 border border-[#C3E2CF] p-5 flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-start gap-4 min-w-0">
                  <Avatar
                    name={activeBooking.assignedProfessionalName || 'Matching'}
                    initials={activeBooking.assignedProfessionalName?.split(' ').map((n) => n[0]).join('').slice(0, 2) || 'HS'}
                    photoUrl={data.professionals.find((p) => p.id === activeBooking.assignedProfessionalId)?.photoUrl}
                  />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <StatusText status={activeBooking.status} />
                      <span className="text-xs text-[#526158]" aria-hidden="true">·</span>
                      <span className="font-mono text-xs text-[#202923]">{activeBooking.bookingCode}</span>
                    </div>
                    <p className="font-display text-base font-semibold text-[#202923] mt-1">
                      {activeBooking.items.map((i) => i.serviceName).join(' + ')}
                    </p>
                    <p className="text-xs text-[#526158] mt-0.5 tabular-nums">
                      {activeBooking.assignedProfessionalName
                        ? `${activeBooking.assignedProfessionalName} · ETA ${activeBooking.assignedEtaMinutes ?? 12} min`
                        : 'Matching nearest verified partner'}{' '}
                      · Start OTP <span className="font-mono font-semibold text-[#176B45]">{activeBooking.startOtp}</span>
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setTrackedBookingId(activeBooking.id)}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#176B45] text-white text-sm font-medium hover:bg-[#125637] transition-colors whitespace-nowrap"
                >
                  Track Visit
                  <ArrowRight className="h-4 w-4" />
                </button>
              </section>
            )}

            {/* Launch Core Services (4-Column Balanced Grid) */}
            <section className="space-y-6">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#202923]">
                    Everyday essential services
                  </h2>
                  <p className="text-sm text-[#526158] mt-1">
                    Fixed upfront pricing with zero hidden visiting charges.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setShowUpcoming(true);
                    setTab('services');
                  }}
                  className="inline-flex items-center gap-1.5 text-sm font-medium text-[#176B45] hover:underline whitespace-nowrap"
                >
                  View all {data.services.length} services
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                {launchCoreServices.map((service) => {
                  const inCart = cart.find((c) => c.serviceId === service.id);
                  return (
                    <article
                      key={service.id}
                      className="group flex flex-col bg-white rounded-2xl border border-[#E2E8E3] overflow-hidden hover:border-[#176B45]/50 transition-colors"
                    >
                      <button
                        type="button"
                        onClick={() => setDetailService(service)}
                        className="text-left focus:outline-none"
                      >
                        <ServiceMedia service={service} />
                      </button>
                      <div className="p-4 flex flex-col flex-1">
                        <div className="text-xs text-[#526158] flex items-center gap-1.5 tabular-nums">
                          <span>{formatDuration(service.durationMinutes)}</span>
                          <span aria-hidden="true">·</span>
                          <span>{service.rating.toFixed(2)} rating</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setDetailService(service)}
                          className="text-left mt-1"
                        >
                          <h3 className="font-display text-base font-semibold text-[#202923] group-hover:text-[#176B45] transition-colors">
                            {service.name}
                          </h3>
                        </button>
                        <p className="text-xs text-[#526158] mt-1 line-clamp-2 flex-1">
                          {service.shortDescription}
                        </p>
                        <div className="mt-4 pt-3 border-t border-[#F0F3F0] flex items-center justify-between">
                          <span className="font-mono text-lg font-semibold text-[#202923] tabular-nums">
                            {formatINR(service.price)}
                          </span>
                          <button
                            type="button"
                            onClick={() => addToCart(service)}
                            className={`inline-flex items-center gap-1 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors ${
                              inCart
                                ? 'bg-[#DDF3E6] text-[#0F472D]'
                                : 'bg-[#176B45] text-white hover:bg-[#125637]'
                            }`}
                          >
                            {inCart ? (
                              <>
                                <Check className="h-3.5 w-3.5" />
                                Added ({inCart.quantity})
                              </>
                            ) : (
                              <>
                                <Plus className="h-3.5 w-3.5" />
                                Add
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>

            {/* Quick Promotional & Recently Booked Row */}
            <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-7 rounded-2xl bg-[#176B45] text-white p-6 sm:p-8 flex flex-col justify-between gap-6">
                <div>
                  <p className="text-xs text-[#DDF3E6] font-medium">Bundle offer · Code SATHI20</p>
                  <h2 className="font-display text-2xl sm:text-3xl font-semibold mt-2 text-balance">
                    Save 20% when you combine 2 or more home tasks in one visit.
                  </h2>
                  <p className="text-sm text-[#DDF3E6]/90 mt-2 max-w-lg">
                    Pair utensils cleaning with sweeping & mopping for ₹158 after discount. One verified professional, zero repeated travel fee.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      const u = data.services.find((s) => s.slug === 'utensils-cleaning');
                      const m = data.services.find((s) => s.slug === 'sweeping-mopping');
                      if (u && m) {
                        setCart([
                          { serviceId: u.id, quantity: 1, addonIds: [] },
                          { serviceId: m.id, quantity: 1, addonIds: [] },
                        ]);
                        setCheckoutMode('INSTANT');
                        setCartOpen(true);
                      }
                    }}
                    className="px-5 py-2.5 rounded-xl bg-white text-[#176B45] text-sm font-semibold hover:bg-[#DDF3E6] transition-colors"
                  >
                    Book Utensils + Mopping
                  </button>
                  <button
                    type="button"
                    onClick={() => setTab('offers')}
                    className="px-4 py-2.5 text-sm font-medium text-[#DDF3E6] hover:text-white underline-offset-4 hover:underline"
                  >
                    Explore Sathi Plus
                  </button>
                </div>
              </div>

              <div className="lg:col-span-5 rounded-2xl bg-white border border-[#E2E8E3] p-6 flex flex-col justify-between">
                <div>
                  <h3 className="font-display text-lg font-semibold text-[#202923]">Recently booked</h3>
                  <p className="text-xs text-[#526158] mt-0.5">Repeat a trusted visit in one tap.</p>
                  <div className="mt-4 divide-y divide-[#E2E8E3]">
                    {myBookings.slice(0, 3).map((b) => (
                      <div key={b.id} className="py-3 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-[#202923] truncate">
                            {b.items.map((i) => i.serviceName).join(' + ')}
                          </p>
                          <p className="text-xs text-[#526158] tabular-nums">
                            {b.scheduledDate} · {formatINR(b.pricing.grandTotal)}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRebook(b)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#E2E8E3] text-xs font-medium text-[#176B45] hover:bg-[#DDF3E6] whitespace-nowrap shrink-0"
                        >
                          <RotateCcw className="h-3 w-3" />
                          Rebook
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setTab('profile')}
                  className="mt-4 pt-3 border-t border-[#E2E8E3] flex items-center gap-2 text-xs font-medium text-[#526158] hover:text-[#176B45]"
                >
                  <Headphones className="h-4 w-4 text-[#176B45]" />
                  Need help with a visit? Contact 24x7 Customer Support
                </button>
              </div>
            </section>
          </>
        )}

        {tab === 'services' && (
          <section className="space-y-6">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <h1 className="font-display text-3xl font-bold text-[#202923]">Service Catalogue</h1>
                <p className="text-sm text-[#526158] mt-1">
                  All service availability and prices are loaded live from the Home Sathi backend.
                </p>
              </div>
              <label className="inline-flex items-center gap-2 text-xs font-medium text-[#202923] cursor-pointer">
                <input
                  type="checkbox"
                  checked={showUpcoming}
                  onChange={(e) => setShowUpcoming(e.target.checked)}
                  className="h-4 w-4 accent-[#176B45]"
                />
                Show planned future services
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="relative flex-1 min-w-[220px] max-w-md">
                <Search className="h-4 w-4 text-[#6F7F75] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Filter services..."
                  className="w-full h-11 pl-9 pr-3 rounded-xl bg-white border border-[#E2E8E3] text-sm"
                />
              </div>
              <div className="flex items-center gap-1 p-1 bg-[#ECEFE9] rounded-xl overflow-x-auto">
                <button
                  type="button"
                  onClick={() => setSelectedCategory('all')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                    selectedCategory === 'all' ? 'bg-white text-[#202923] shadow-sm' : 'text-[#526158]'
                  }`}
                >
                  All
                </button>
                {data.categories.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setSelectedCategory(cat.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                      selectedCategory === cat.id ? 'bg-white text-[#202923] shadow-sm' : 'text-[#526158]'
                    }`}
                  >
                    {cat.name}
                  </button>
                ))}
              </div>
            </div>

            {filteredServices.length === 0 ? (
              <div className="py-16 text-center bg-white rounded-2xl border border-[#E2E8E3]">
                <p className="font-display text-base font-semibold text-[#202923]">No matching services found</p>
                <p className="text-xs text-[#526158] mt-1">Clear your search or enable planned future services.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                {filteredServices.map((srv) => {
                  const inCart = cart.find((c) => c.serviceId === srv.id);
                  return (
                    <article
                      key={srv.id}
                      className={`group flex flex-col bg-white rounded-2xl border overflow-hidden transition-colors ${
                        srv.active ? 'border-[#E2E8E3] hover:border-[#176B45]/50' : 'border-dashed border-[#CBD5CE] opacity-85'
                      }`}
                    >
                      <button type="button" onClick={() => setDetailService(srv)} className="text-left">
                        <ServiceMedia service={srv} />
                      </button>
                      <div className="p-4 flex flex-col flex-1">
                        <p className="text-xs text-[#526158] tabular-nums">
                          {formatDuration(srv.durationMinutes)} · {srv.active ? 'Available now' : 'Coming soon'}
                        </p>
                        <h3 className="font-display text-base font-semibold text-[#202923] mt-1">{srv.name}</h3>
                        <p className="text-xs text-[#526158] mt-1 flex-1">{srv.shortDescription}</p>
                        <div className="mt-4 pt-3 border-t border-[#F0F3F0] flex items-center justify-between">
                          <span className="font-mono text-base font-semibold text-[#202923] tabular-nums">
                            {formatINR(srv.price)}
                          </span>
                          <button
                            type="button"
                            onClick={() => addToCart(srv)}
                            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                              !srv.active
                                ? 'bg-[#F0F3F0] text-[#526158]'
                                : inCart
                                ? 'bg-[#DDF3E6] text-[#0F472D]'
                                : 'bg-[#176B45] text-white hover:bg-[#125637]'
                            }`}
                          >
                            {!srv.active ? 'Planned' : inCart ? `In Cart (${inCart.quantity})` : 'Add'}
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {tab === 'bookings' && (
          <section className="space-y-6">
            <div>
              <h1 className="font-display text-3xl font-bold text-[#202923]">Your Bookings</h1>
              <p className="text-sm text-[#526158] mt-1">
                Live OTP tracking, rescheduling, cancellations, and complete payment receipts.
              </p>
            </div>
            <div className="space-y-4">
              {myBookings.map((b) => (
                <div
                  key={b.id}
                  className="bg-white rounded-2xl border border-[#E2E8E3] p-5 flex flex-wrap items-center justify-between gap-4 hover:border-[#176B45]/40 transition-colors"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                      <StatusText status={b.status} />
                      <span className="text-[#6F7F75]" aria-hidden="true">·</span>
                      <span className="font-mono text-[#202923]">{b.bookingCode}</span>
                      <span className="text-[#6F7F75]" aria-hidden="true">·</span>
                      <span className="text-[#526158]">{b.bookingType}</span>
                    </div>
                    <h3 className="font-display text-lg font-semibold text-[#202923] mt-1.5">
                      {b.items.map((i) => `${i.quantity}x ${i.serviceName}`).join(' + ')}
                    </h3>
                    <p className="text-xs text-[#526158] mt-1 tabular-nums">
                      {b.scheduledDate} · {b.scheduledSlot} · {b.address.locality} ·{' '}
                      {b.assignedProfessionalName || 'Pending assignment'}
                    </p>
                  </div>
                  <div className="flex items-center gap-4 shrink-0">
                    <div className="text-right">
                      <p className="font-mono text-base font-semibold text-[#202923] tabular-nums">
                        {formatINR(b.pricing.grandTotal)}
                      </p>
                      <p className="text-[11px] text-[#526158]">{b.paymentStatus}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setTrackedBookingId(b.id)}
                      className="px-4 py-2 rounded-xl bg-[#176B45] text-white text-xs font-semibold hover:bg-[#125637] whitespace-nowrap"
                    >
                      Open Tracker
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {tab === 'offers' && (
          <section className="space-y-10">
            <div>
              <h1 className="font-display text-3xl font-bold text-[#202923]">Offers & Memberships</h1>
              <p className="text-sm text-[#526158] mt-1">
                Coupons, referral rewards, and recurring household plans.
              </p>
            </div>

            {/* Active Coupons */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {data.coupons.filter((c) => c.active).map((c) => (
                <div key={c.id} className="bg-white rounded-2xl border border-[#E2E8E3] p-5 flex flex-col justify-between gap-4">
                  <div>
                    <p className="font-mono text-sm font-semibold text-[#176B45]">{c.code}</p>
                    <h3 className="font-display text-base font-semibold text-[#202923] mt-1">{c.title}</h3>
                    <p className="text-xs text-[#526158] mt-1">{c.description}</p>
                  </div>
                  <div className="pt-3 border-t border-[#F0F3F0] flex items-center justify-between text-xs text-[#526158] tabular-nums">
                    <span>Min order {formatINR(c.minOrderValue)}</span>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(c.code);
                        onNotify('success', `Copied code ${c.code}`);
                      }}
                      className="font-medium text-[#176B45] hover:underline"
                    >
                      Copy Code
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {/* Membership Plans */}
            <div>
              <h2 className="font-display text-2xl font-semibold text-[#202923] mb-4">Membership plans</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {data.memberships.map((plan) => {
                  const isActive = data.customer.activeMembershipId === plan.id;
                  return (
                    <div
                      key={plan.id}
                      className={`rounded-2xl border p-6 flex flex-col justify-between gap-5 ${
                        isActive ? 'bg-[#F0F8F3] border-[#176B45]' : 'bg-white border-[#E2E8E3]'
                      }`}
                    >
                      <div>
                        <p className="text-xs text-[#526158]">{plan.audience}</p>
                        <div className="mt-1 flex items-baseline justify-between gap-3">
                          <h3 className="font-display text-xl font-semibold text-[#202923]">{plan.name}</h3>
                          <span className="font-mono text-2xl font-semibold text-[#202923] tabular-nums">
                            {formatINR(plan.priceMonthly)}<span className="text-xs font-normal text-[#526158]">/mo</span>
                          </span>
                        </div>
                        <ul className="mt-4 space-y-2 text-sm text-[#202923]">
                          {plan.highlights.map((h) => (
                            <li key={h} className="flex items-start gap-2">
                              <ShieldCheck className="h-4 w-4 text-[#176B45] shrink-0 mt-0.5" />
                              <span>{h}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleMembershipSwitch(isActive ? null : plan.id)}
                        className={`h-11 rounded-xl text-sm font-semibold transition-colors ${
                          isActive
                            ? 'bg-white border border-[#176B45] text-[#176B45]'
                            : 'bg-[#176B45] text-white hover:bg-[#125637]'
                        }`}
                      >
                        {isActive ? 'Active Plan (Cancel)' : `Choose ${plan.name}`}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Referral Card */}
            <div className="rounded-2xl bg-white border border-[#E2E8E3] p-6 flex flex-wrap items-center justify-between gap-4">
              <div>
                <h3 className="font-display text-lg font-semibold text-[#202923]">Refer a neighbour, both earn ₹100</h3>
                <p className="text-sm text-[#526158] mt-0.5 tabular-nums">
                  Your loyalty balance: {data.customer.loyaltyPoints} pts · Wallet credits: {formatINR(data.customer.walletCredits)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(data.customer.referralCode);
                  setCopiedCode(true);
                  onNotify('success', `Referral code ${data.customer.referralCode} copied.`);
                  window.setTimeout(() => setCopiedCode(false), 2000);
                }}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-[#E2E8E3] bg-[#FAFAF7] font-mono text-sm font-semibold text-[#176B45] hover:border-[#176B45]"
              >
                {copiedCode ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                {data.customer.referralCode}
              </button>
            </div>
          </section>
        )}

        {tab === 'profile' && (
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            <div className="lg:col-span-5 space-y-6">
              <div className="bg-white rounded-2xl border border-[#E2E8E3] p-6">
                <div className="flex items-center gap-4">
                  <Avatar name={data.customer.fullName} initials="AV" size="lg" />
                  <div>
                    <h1 className="font-display text-xl font-semibold text-[#202923]">{data.customer.fullName}</h1>
                    <p className="text-xs text-[#526158] mt-0.5">{data.customer.phone} · {data.customer.email}</p>
                    <p className="text-xs text-[#176B45] font-medium mt-1 tabular-nums">
                      {data.customer.loyaltyPoints} reward points · {formatINR(data.customer.walletCredits)} credits
                    </p>
                  </div>
                </div>

                {/* OTP Verification Flow */}
                <div className="mt-6 pt-5 border-t border-[#E2E8E3]">
                  <p className="text-xs font-medium text-[#526158] mb-3">Phone OTP authentication</p>
                  {authUser ? (
                    <div className="flex items-center justify-between gap-3">
                      <div className="text-sm text-[#176B45] font-medium">
                        Verified session active ({authUser.phone})
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setAuthToken(null);
                          setAuthUser(null);
                          onNotify('info', 'Signed out cleanly.');
                        }}
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-[#526158] hover:text-[#9B3B2B]"
                      >
                        <LogOut className="h-3.5 w-3.5" />
                        Logout
                      </button>
                    </div>
                  ) : !otpSent ? (
                    <div className="flex gap-2">
                      <input
                        type="tel"
                        value={otpPhone}
                        onChange={(e) => setOtpPhone(e.target.value)}
                        className="flex-1 h-10 px-3 rounded-lg border border-[#E2E8E3] text-sm"
                      />
                      <button
                        type="button"
                        disabled={authBusy}
                        onClick={handleRequestOtp}
                        className="px-4 h-10 rounded-lg bg-[#176B45] text-white text-xs font-semibold hover:bg-[#125637]"
                      >
                        Send OTP
                      </button>
                    </div>
                  ) : (
                    <form onSubmit={handleVerifyOtp} className="space-y-2.5">
                      {demoOtpHint && (
                        <p className="text-xs text-[#176B45] font-mono">Demo OTP code: {demoOtpHint}</p>
                      )}
                      <div className="flex gap-2">
                        <input
                          type="text"
                          maxLength={4}
                          value={otpInput}
                          onChange={(e) => setOtpInput(e.target.value.replace(/\D/g, ''))}
                          placeholder="4-digit OTP"
                          className="flex-1 h-10 px-3 rounded-lg border border-[#E2E8E3] font-mono text-sm tracking-widest"
                        />
                        <button
                          type="submit"
                          disabled={authBusy || otpInput.length !== 4}
                          className="px-4 h-10 rounded-lg bg-[#176B45] text-white text-xs font-semibold disabled:opacity-45"
                        >
                          Verify
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              </div>
            </div>

            <div className="lg:col-span-7 space-y-6">
              <div className="bg-white rounded-2xl border border-[#E2E8E3] p-6">
                <div className="flex items-center justify-between gap-3 mb-4">
                  <h2 className="font-display text-lg font-semibold text-[#202923]">Saved addresses</h2>
                  <button
                    type="button"
                    onClick={() => setAddressModalOpen(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#DDF3E6] text-[#176B45] text-xs font-semibold"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add Address
                  </button>
                </div>
                <div className="divide-y divide-[#E2E8E3]">
                  {data.addresses.map((addr) => (
                    <div key={addr.id} className="py-3.5 flex items-start justify-between gap-4">
                      <div>
                        <p className="text-sm font-semibold text-[#202923]">
                          {addr.label}{' '}
                          {addr.isDefault && <span className="text-xs font-normal text-[#176B45]">· Default</span>}
                        </p>
                        <p className="text-xs text-[#526158] mt-0.5">
                          {addr.line1}, {addr.locality}, {addr.city} {addr.pincode}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </section>
        )}
      </main>

      {/* Floating Cart Summary Bar (compact, respects 15% mobile height cap) */}
      {cartCount > 0 && !cartOpen && (
        <div className="fixed bottom-16 md:bottom-6 left-4 right-4 md:left-auto md:right-8 z-30 md:w-96 animate-hs-in">
          <button
            type="button"
            onClick={() => setCartOpen(true)}
            className="w-full px-4 py-3 rounded-xl bg-[#176B45] text-white shadow-lg flex items-center justify-between gap-4 hover:bg-[#125637] transition-colors"
          >
            <div className="flex items-center gap-2.5 text-left">
              <ShoppingBag className="h-4 w-4 shrink-0" />
              <span className="text-sm font-semibold tabular-nums">
                {cartCount} {cartCount === 1 ? 'service' : 'services'} · {formatINR(cartTotal)}
              </span>
            </div>
            <span className="text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap">
              Checkout <ArrowRight className="h-3.5 w-3.5" />
            </span>
          </button>
        </div>
      )}

      {/* Mobile Bottom Tab Bar (5 core destinations) */}
      <nav
        aria-label="Customer navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-14 bg-white/95 backdrop-blur-md border-t border-[#E2E8E3] grid grid-cols-5"
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium ${
                active ? 'text-[#176B45]' : 'text-[#526158]'
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Service Detail Modal */}
      <Modal
        open={Boolean(detailService)}
        onClose={() => setDetailService(null)}
        title={detailService?.name || ''}
        subtitle={detailService ? `${formatDuration(detailService.durationMinutes)} · ${formatINR(detailService.price)}` : ''}
      >
        {detailService && (
          <div className="space-y-5">
            <ServiceMedia service={detailService} className="aspect-[16/9] w-full rounded-xl overflow-hidden" />
            <p className="text-sm text-[#202923] leading-relaxed">{detailService.description}</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-[#E2E8E3]">
              <div>
                <p className="text-xs font-semibold text-[#526158] mb-1.5">Equipment & supplies</p>
                <ul className="text-xs text-[#202923] space-y-1">
                  {detailService.equipmentRequired.map((eq) => (
                    <li key={eq}>· {eq}</li>
                  ))}
                </ul>
              </div>
              <div>
                <p className="text-xs font-semibold text-[#526158] mb-1.5">Required partner skills</p>
                <p className="text-xs text-[#202923]">{detailService.requiredSkills.join(', ')}</p>
                <p className="text-xs text-[#176B45] mt-2 inline-flex items-center gap-1">
                  <Clock className="h-3.5 w-3.5" />
                  {detailService.completedCount.toLocaleString('en-IN')} visits completed
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setDetailService(null)}
                className="px-4 py-2 rounded-xl border border-[#E2E8E3] text-sm font-medium text-[#202923]"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => {
                  addToCart(detailService, true);
                  setDetailService(null);
                }}
                className="px-5 py-2 rounded-xl bg-[#176B45] text-white text-sm font-semibold hover:bg-[#125637]"
              >
                {detailService.active ? `Add & Book · ${formatINR(detailService.price)}` : 'Notify When Live'}
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Add Address Modal */}
      <Modal open={addressModalOpen} onClose={() => setAddressModalOpen(false)} title="Add Service Address">
        <form onSubmit={handleSaveAddress} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#526158] mb-1">Label</label>
              <input
                required
                value={newAddr.label}
                onChange={(e) => setNewAddr((p) => ({ ...p, label: e.target.value }))}
                className="w-full h-10 px-3 rounded-lg border border-[#E2E8E3] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#526158] mb-1">Pincode</label>
              <input
                required
                maxLength={6}
                value={newAddr.pincode}
                onChange={(e) => setNewAddr((p) => ({ ...p, pincode: e.target.value.replace(/\D/g, '') }))}
                className="w-full h-10 px-3 rounded-lg border border-[#E2E8E3] text-sm font-mono"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#526158] mb-1">Flat / Street address</label>
            <input
              required
              value={newAddr.line1}
              onChange={(e) => setNewAddr((p) => ({ ...p, line1: e.target.value }))}
              placeholder="House no., building, street"
              className="w-full h-10 px-3 rounded-lg border border-[#E2E8E3] text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#526158] mb-1">Locality</label>
            <input
              required
              value={newAddr.locality}
              onChange={(e) => setNewAddr((p) => ({ ...p, locality: e.target.value }))}
              className="w-full h-10 px-3 rounded-lg border border-[#E2E8E3] text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setAddressModalOpen(false)} className="px-4 py-2 rounded-lg border border-[#E2E8E3] text-sm">
              Cancel
            </button>
            <button type="submit" className="px-5 py-2 rounded-lg bg-[#176B45] text-white text-sm font-semibold">
              Save Address
            </button>
          </div>
        </form>
      </Modal>

      {/* Multi-Step Booking Cart Drawer */}
      <CartDrawer
        open={cartOpen}
        onClose={() => setCartOpen(false)}
        cart={cart}
        setCart={setCart}
        services={data.services}
        addons={data.addons}
        customer={data.customer}
        addresses={data.addresses}
        coupons={data.coupons}
        onBookingCreated={(bkg) => {
          onRefresh();
          if (bkg.status !== 'FAILED') setTrackedBookingId(bkg.id);
        }}
        onNotify={onNotify}
        razorpayLiveConfigured={data.integrations.razorpayLiveConfigured}
        initialMode={checkoutMode}
      />

      {/* Live Booking Tracker Modal */}
      <BookingTrackerModal
        booking={trackedBooking}
        professional={data.professionals.find((p) => p.id === trackedBooking?.assignedProfessionalId)}
        onClose={() => setTrackedBookingId(null)}
        onRefresh={onRefresh}
        onNotify={onNotify}
      />
    </div>
  );
}
