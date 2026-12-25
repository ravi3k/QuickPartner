import React, { useMemo, useState } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from 'recharts';
import {
  Download,
  FileText,
  Layers,
  LayoutDashboard,
  MessageSquareWarning,
  RotateCcw,
  Search,
  ShieldCheck,
  Sliders,
  Tag,
  Users,
} from 'lucide-react';
import type {
  BookingRecord,
  EcosystemBootstrap,
  MatchCandidate,
  MatchingWeights,
} from '../../types/homesathi';
import { api } from '../../lib/api';
import { formatDuration, formatINR, formatTimeAgo, STATUS_LABELS } from '../../lib/constants';
import { Avatar, Modal, StatusText } from '../ui/Primitives';

type AdminSection =
  | 'overview'
  | 'bookings'
  | 'matching'
  | 'kyc'
  | 'services'
  | 'finance'
  | 'audit';

interface AdminDashboardViewProps {
  data: EcosystemBootstrap;
  onRefresh: () => void;
  onNotify: (type: 'success' | 'error' | 'info', message: string) => void;
}

export function AdminDashboardView({ data, onRefresh, onNotify }: AdminDashboardViewProps) {
  const [section, setSection] = useState<AdminSection>('overview');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [weights, setWeights] = useState<MatchingWeights>(data.matchingWeights);
  const [savingWeights, setSavingWeights] = useState(false);

  // Match/Assign modal
  const [matchBooking, setMatchBooking] = useState<BookingRecord | null>(null);
  const [candidates, setCandidates] = useState<MatchCandidate[]>([]);
  const [overrideReason, setOverrideReason] = useState('Operational priority balance');
  const [loadingCandidates, setLoadingCandidates] = useState(false);

  // New coupon form
  const [couponForm, setCouponForm] = useState({
    code: '',
    title: '',
    discountType: 'FLAT' as 'FLAT' | 'PERCENT',
    discountValue: 50,
    maxDiscount: 50,
    minOrderValue: 149,
  });

  // Complaint resolution draft
  const [resolutionNotes, setResolutionNotes] = useState<Record<string, string>>({});
  const [priceDrafts, setPriceDrafts] = useState<Record<string, string>>({});

  const filteredBookings = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.bookings.filter((b) => {
      if (statusFilter !== 'ALL' && b.status !== statusFilter) return false;
      if (
        q &&
        !b.bookingCode.toLowerCase().includes(q) &&
        !b.customerName.toLowerCase().includes(q) &&
        !b.address.locality.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [data.bookings, search, statusFilter]);

  const openMatcher = async (booking: BookingRecord) => {
    setMatchBooking(booking);
    setLoadingCandidates(true);
    try {
      const res = await api.getBookingCandidates(booking.id);
      setCandidates(res.candidates);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to score candidates.');
    } finally {
      setLoadingCandidates(false);
    }
  };

  const handleAssignOverride = async (professionalId: string) => {
    if (!matchBooking) return;
    try {
      await api.assignBooking(matchBooking.id, professionalId, overrideReason || 'Manual override');
      onNotify('success', `Assignment updated for ${matchBooking.bookingCode} with audit log.`);
      setMatchBooking(null);
      onRefresh();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Assignment failed.');
    }
  };

  const handleSaveWeights = async () => {
    setSavingWeights(true);
    try {
      await api.updateMatchingWeights(weights);
      onNotify('success', 'Smart matching weights saved.');
      onRefresh();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to save weights.');
    } finally {
      setSavingWeights(false);
    }
  };

  const handleKyc = async (proId: string, status: 'APPROVED' | 'REJECTED') => {
    try {
      await api.decideKyc(proId, status, status === 'APPROVED' ? 'Documents verified' : 'Re-upload clear scan');
      onNotify('success', `Professional KYC ${status.toLowerCase()}.`);
      onRefresh();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to update KYC.');
    }
  };

  const handleToggleService = async (serviceId: string, active: boolean) => {
    try {
      await api.updateService(serviceId, { active });
      onNotify('success', `Service ${active ? 'activated' : 'paused'} across Customer App.`);
      onRefresh();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Could not update service.');
    }
  };

  const handleUpdatePrice = async (serviceId: string) => {
    const val = Number(priceDrafts[serviceId]);
    if (!val || val < 49) return;
    try {
      await api.updateService(serviceId, { price: Math.round(val) });
      onNotify('success', `Service price updated to ${formatINR(val)}.`);
      setPriceDrafts((prev) => ({ ...prev, [serviceId]: '' }));
      onRefresh();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to update price.');
    }
  };

  const handleProcessRefund = async (refundId: string, status: 'PROCESSED' | 'REJECTED') => {
    try {
      await api.processRefund(refundId, status);
      onNotify('success', `Refund marked ${status.toLowerCase()}.`);
      onRefresh();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Refund action failed.');
    }
  };

  const handleResolveComplaint = async (id: string) => {
    const note = resolutionNotes[id]?.trim() || 'Resolved by Operations Desk';
    try {
      await api.resolveComplaint(id, note);
      onNotify('success', 'Complaint marked resolved.');
      onRefresh();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to resolve complaint.');
    }
  };

  const handleCreateCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.createCoupon({
        ...couponForm,
        description: `Save ${couponForm.discountType === 'FLAT' ? formatINR(couponForm.discountValue) : `${couponForm.discountValue}%`} on orders above ${formatINR(couponForm.minOrderValue)}`,
      });
      setCouponForm({ code: '', title: '', discountType: 'FLAT', discountValue: 50, maxDiscount: 50, minOrderValue: 149 });
      onNotify('success', 'Offer coupon published.');
      onRefresh();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Coupon creation failed.');
    }
  };

  const handleExportCsv = () => {
    const header = ['Booking Code', 'Customer', 'Locality', 'Status', 'Professional', 'Total INR', 'Payment Status'];
    const rows = filteredBookings.map((b) => [
      b.bookingCode,
      b.customerName,
      b.address.locality,
      b.status,
      b.assignedProfessionalName || 'Unassigned',
      b.pricing.grandTotal,
      b.paymentStatus,
    ]);
    const csv = [header, ...rows]
      .map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `home-sathi-bookings-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    onNotify('success', 'Exported bookings CSV.');
  };

  const handleResetDemo = async () => {
    try {
      await api.resetDemo();
      onNotify('info', 'Demo environment reset to baseline seed state.');
      onRefresh();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Could not reset demo data.');
    }
  };

  const sidebarItems: Array<{ id: AdminSection; label: string; icon: React.ComponentType<{ className?: string }>; badge?: number }> = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'bookings', label: 'Bookings & Dispatch', icon: FileText, badge: data.metrics.pendingBookings },
    { id: 'matching', label: 'Smart Matching', icon: Sliders },
    { id: 'kyc', label: 'Partners & KYC', icon: Users, badge: data.metrics.pendingKycCount },
    { id: 'services', label: 'Services & Pricing', icon: Layers },
    { id: 'finance', label: 'Refunds, Offers & Cases', icon: MessageSquareWarning, badge: data.metrics.openComplaints + data.metrics.pendingRefundsCount },
    { id: 'audit', label: 'Audit Logs', icon: ShieldCheck },
  ];

  const m = data.metrics;

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6">
      <div className="flex flex-col lg:flex-row gap-6">
        {/* Sidebar */}
        <aside className="lg:w-60 shrink-0">
          <div className="flex lg:flex-col gap-1 overflow-x-auto pb-2 lg:pb-0">
            {sidebarItems.map((item) => {
              const Icon = item.icon;
              const active = section === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSection(item.id)}
                  className={`flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                    active ? 'bg-[#DDF3E6] text-[#0F472D]' : 'text-[#526158] hover:bg-white hover:text-[#202923]'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{item.label}</span>
                  </span>
                  {item.badge ? (
                    <span className="font-mono text-xs tabular-nums text-[#176B45]">{item.badge}</span>
                  ) : null}
                </button>
              );
            })}
          </div>

          <div className="hidden lg:block mt-6 pt-5 border-t border-[#E2E8E3] px-3 space-y-2 text-xs text-[#526158]">
            <p className="font-medium text-[#202923]">Environment</p>
            <p>Payments: {data.integrations.razorpayLiveConfigured ? 'Razorpay Live' : 'Demo Verification'}</p>
            <p>Database: {data.integrations.supabaseConfigured ? 'Supabase Connected' : 'Local Server Store'}</p>
            <button
              type="button"
              onClick={handleResetDemo}
              className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-[#526158] hover:text-[#176B45]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset Demo Data
            </button>
          </div>
        </aside>

        {/* Main Viewport */}
        <div className="flex-1 min-w-0 space-y-6">
          {section === 'overview' && (
            <>
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#202923]">Operations Overview</h1>
                  <p className="text-xs text-[#526158] mt-1">
                    Demo operations workspace synced live with Customer and Professional apps.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleExportCsv}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-[#E2E8E3] bg-white text-xs font-semibold text-[#202923] hover:border-[#176B45]"
                >
                  <Download className="h-3.5 w-3.5" />
                  Export Bookings CSV
                </button>
              </div>

              {/* KPI Matrix */}
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
                {[
                  { label: 'Total Revenue', value: formatINR(m.totalRevenue), accent: true },
                  { label: 'Total Bookings', value: String(m.totalBookings) },
                  { label: "Today's Bookings", value: String(m.todayBookings) },
                  { label: 'Pending Assignment', value: String(m.pendingBookings) },
                  { label: 'Completed Visits', value: String(m.completedBookings) },
                  { label: 'Cancelled', value: String(m.cancelledBookings) },
                  { label: 'Partners Online', value: `${m.professionalsOnline} / ${m.activeProfessionals}` },
                  { label: 'Completion Rate', value: `${m.completionRate}%` },
                ].map((kpi) => (
                  <div key={kpi.label} className="bg-white rounded-2xl border border-[#E2E8E3] p-4">
                    <p className="text-xs text-[#526158]">{kpi.label}</p>
                    <p className={`font-mono text-2xl font-semibold mt-1 tabular-nums ${kpi.accent ? 'text-[#176B45]' : 'text-[#202923]'}`}>
                      {kpi.value}
                    </p>
                  </div>
                ))}
              </div>

              {/* Secondary SLA Metrics + Chart */}
              <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
                <div className="xl:col-span-8 bg-white rounded-2xl border border-[#E2E8E3] p-5">
                  <div className="flex items-center justify-between mb-4">
                    <div>
                      <h2 className="font-display text-base font-semibold text-[#202923]">Weekly booking revenue</h2>
                      <p className="text-xs text-[#526158]">INR gross value across active Bengaluru localities</p>
                    </div>
                  </div>
                  <div className="h-64 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={m.revenueSeries} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#E2E8E3" vertical={false} />
                        <XAxis dataKey="label" tick={{ fill: '#526158', fontSize: 12 }} axisLine={false} tickLine={false} />
                        <YAxis tick={{ fill: '#526158', fontSize: 12 }} axisLine={false} tickLine={false} />
                        <Tooltip
                          cursor={{ fill: '#F0F6F2' }}
                          contentStyle={{ borderRadius: 10, border: '1px solid #E2E8E3', fontSize: 12 }}
                        />
                        <Bar dataKey="revenue" fill="#176B45" radius={[6, 6, 0, 0]} maxBarSize={44} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="xl:col-span-4 bg-white rounded-2xl border border-[#E2E8E3] p-5 flex flex-col justify-between gap-4">
                  <div className="space-y-4">
                    <h2 className="font-display text-base font-semibold text-[#202923]">Dispatch health</h2>
                    <div className="space-y-3 divide-y divide-[#F0F3F0] text-sm">
                      <div className="flex justify-between pt-1">
                        <span className="text-[#526158]">Avg. assignment time</span>
                        <span className="font-mono font-semibold tabular-nums">{m.avgAssignmentMinutes} min</span>
                      </div>
                      <div className="flex justify-between pt-3">
                        <span className="text-[#526158]">Avg. arrival ETA</span>
                        <span className="font-mono font-semibold tabular-nums">{m.avgArrivalMinutes} min</span>
                      </div>
                      <div className="flex justify-between pt-3">
                        <span className="text-[#526158]">Pending KYC reviews</span>
                        <span className="font-mono font-semibold tabular-nums text-[#8C5A21]">{m.pendingKycCount}</span>
                      </div>
                      <div className="flex justify-between pt-3">
                        <span className="text-[#526158]">Open complaints / SOS</span>
                        <span className="font-mono font-semibold tabular-nums text-[#9B3B2B]">{m.openComplaints}</span>
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSection('bookings')}
                    className="w-full py-2.5 rounded-xl bg-[#176B45] text-white text-xs font-semibold hover:bg-[#125637]"
                  >
                    Manage Live Queue
                  </button>
                </div>
              </div>
            </>
          )}

          {section === 'bookings' && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h1 className="font-display text-2xl font-bold text-[#202923]">Bookings & Live Dispatch</h1>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative">
                    <Search className="h-4 w-4 text-[#6F7F75] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Search ID, customer..."
                      className="h-10 pl-9 pr-3 rounded-xl bg-white border border-[#E2E8E3] text-xs w-52"
                    />
                  </div>
                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    className="h-10 px-3 rounded-xl bg-white border border-[#E2E8E3] text-xs"
                  >
                    <option value="ALL">All Statuses</option>
                    {Object.entries(STATUS_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>{v}</option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={handleExportCsv}
                    className="h-10 px-3.5 rounded-xl bg-white border border-[#E2E8E3] text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <Download className="h-3.5 w-3.5" />
                    CSV
                  </button>
                </div>
              </div>

              <div className="bg-white rounded-2xl border border-[#E2E8E3] overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="bg-[#FAFAF7] text-xs text-[#526158]">
                      <tr>
                        <th className="text-left font-medium px-4 py-3">ID</th>
                        <th className="text-left font-medium px-4 py-3">Customer / Area</th>
                        <th className="text-left font-medium px-4 py-3">Services</th>
                        <th className="text-left font-medium px-4 py-3">Status</th>
                        <th className="text-left font-medium px-4 py-3">Partner</th>
                        <th className="text-right font-medium px-4 py-3">Total</th>
                        <th className="text-right font-medium px-4 py-3">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8E3]">
                      {filteredBookings.map((b) => (
                        <tr key={b.id} className="hover:bg-[#FAFAF7]">
                          <td className="px-4 py-3 font-mono text-xs text-[#202923] whitespace-nowrap">{b.bookingCode}</td>
                          <td className="px-4 py-3">
                            <p className="text-xs font-semibold text-[#202923]">{b.customerName}</p>
                            <p className="text-[11px] text-[#526158]">{b.address.locality} · {b.scheduledSlot}</p>
                          </td>
                          <td className="px-4 py-3 text-xs text-[#202923]">
                            {b.items.map((i) => i.serviceName).join(' + ')}
                          </td>
                          <td className="px-4 py-3"><StatusText status={b.status} /></td>
                          <td className="px-4 py-3 text-xs text-[#202923]">
                            {b.assignedProfessionalName || <span className="text-[#9B3B2B]">Unassigned</span>}
                          </td>
                          <td className="px-4 py-3 text-right font-mono text-xs tabular-nums">
                            {formatINR(b.pricing.grandTotal)}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <button
                              type="button"
                              onClick={() => openMatcher(b)}
                              className="px-3 py-1.5 rounded-lg bg-[#DDF3E6] text-[#0F472D] text-xs font-semibold hover:bg-[#C6EAD5] whitespace-nowrap"
                            >
                              Match / Override
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {section === 'matching' && (
            <div className="bg-white rounded-2xl border border-[#E2E8E3] p-6 space-y-6">
              <div>
                <h1 className="font-display text-2xl font-bold text-[#202923]">Smart Professional Matching Engine</h1>
                <p className="text-sm text-[#526158] mt-1">
                  Adjust the weighted scoring algorithm used to rank eligible verified professionals for incoming bookings.
                </p>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {(
                  [
                    ['availability', 'Online availability weight'],
                    ['distance', 'Distance & travel ETA weight'],
                    ['skills', 'Service skill match weight'],
                    ['rating', 'Customer rating weight'],
                    ['workload', 'Low workload fairness weight'],
                    ['completionRate', 'Completion reliability weight'],
                    ['preferenceBonus', 'Preferred partner bonus'],
                  ] as const
                ).map(([key, label]) => (
                  <div key={key} className="space-y-2">
                    <div className="flex justify-between text-xs font-medium text-[#202923]">
                      <span>{label}</span>
                      <span className="font-mono tabular-nums">{weights[key]} pts</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={key === 'preferenceBonus' ? 25 : 50}
                      value={weights[key]}
                      onChange={(e) => setWeights((prev) => ({ ...prev, [key]: Number(e.target.value) }))}
                      className="w-full accent-[#176B45]"
                    />
                  </div>
                ))}
              </div>
              <div className="flex justify-end pt-3 border-t border-[#E2E8E3]">
                <button
                  type="button"
                  disabled={savingWeights}
                  onClick={handleSaveWeights}
                  className="px-5 py-2.5 rounded-xl bg-[#176B45] text-white text-sm font-semibold hover:bg-[#125637]"
                >
                  {savingWeights ? 'Saving...' : 'Save Matching Configuration'}
                </button>
              </div>
            </div>
          )}

          {section === 'kyc' && (
            <div className="space-y-5">
              <h1 className="font-display text-2xl font-bold text-[#202923]">Professionals & KYC Verification</h1>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {data.professionals.map((pro) => (
                  <div key={pro.id} className="bg-white rounded-2xl border border-[#E2E8E3] p-5 space-y-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <Avatar name={pro.fullName} initials={pro.initials} photoUrl={pro.photoUrl} />
                        <div>
                          <p className="font-display text-base font-semibold text-[#202923]">{pro.fullName}</p>
                          <p className="text-xs text-[#526158]">{pro.locality} · {pro.phone}</p>
                        </div>
                      </div>
                      <span className={`text-xs font-semibold ${pro.kycStatus === 'APPROVED' ? 'text-[#176B45]' : pro.kycStatus === 'REJECTED' ? 'text-[#9B3B2B]' : 'text-[#8C5A21]'}`}>
                        {pro.kycStatus}
                      </span>
                    </div>
                    <div className="text-xs text-[#526158] space-y-1">
                      <p>Documents: {pro.documents.map((d) => `${d.type} (${d.maskedNumber})`).join(', ')}</p>
                      <p>Skills: {pro.skills.join(', ')}</p>
                      <p className="tabular-nums">Attendance {pro.attendanceRate}% · Completed {pro.completedJobs} visits</p>
                    </div>
                    <div className="flex gap-2 pt-2 border-t border-[#F0F3F0]">
                      {pro.kycStatus !== 'APPROVED' && (
                        <button
                          type="button"
                          onClick={() => handleKyc(pro.id, 'APPROVED')}
                          className="px-4 py-2 rounded-lg bg-[#176B45] text-white text-xs font-semibold"
                        >
                          Approve KYC
                        </button>
                      )}
                      {pro.kycStatus !== 'REJECTED' && (
                        <button
                          type="button"
                          onClick={() => handleKyc(pro.id, 'REJECTED')}
                          className="px-4 py-2 rounded-lg border border-[#E8C5BF] text-[#9B3B2B] text-xs font-semibold"
                        >
                          Reject
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {section === 'services' && (
            <div className="space-y-5">
              <div>
                <h1 className="font-display text-2xl font-bold text-[#202923]">Services & Pricing Management</h1>
                <p className="text-xs text-[#526158] mt-1">Changes propagate instantly to the Customer App service catalogue.</p>
              </div>
              <div className="bg-white rounded-2xl border border-[#E2E8E3] overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="bg-[#FAFAF7] text-xs text-[#526158]">
                      <tr>
                        <th className="text-left font-medium px-4 py-3">Service</th>
                        <th className="text-left font-medium px-4 py-3">Duration</th>
                        <th className="text-right font-medium px-4 py-3">Current Price</th>
                        <th className="text-left font-medium px-4 py-3">Update Price</th>
                        <th className="text-right font-medium px-4 py-3">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8E3]">
                      {data.services.map((srv) => (
                        <tr key={srv.id} className="hover:bg-[#FAFAF7]">
                          <td className="px-4 py-3">
                            <p className="text-xs font-semibold text-[#202923]">{srv.name}</p>
                            <p className="text-[11px] text-[#526158]">{srv.isLaunchCore ? 'Launch Core' : 'Future Rollout'}</p>
                          </td>
                          <td className="px-4 py-3 text-xs text-[#526158] tabular-nums">{formatDuration(srv.durationMinutes)}</td>
                          <td className="px-4 py-3 text-right font-mono text-xs font-semibold tabular-nums">{formatINR(srv.price)}</td>
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-1.5">
                              <input
                                type="number"
                                min={49}
                                value={priceDrafts[srv.id] || ''}
                                onChange={(e) => setPriceDrafts((prev) => ({ ...prev, [srv.id]: e.target.value }))}
                                placeholder={String(srv.price)}
                                className="w-20 h-8 px-2 rounded-lg border border-[#E2E8E3] font-mono text-xs"
                              />
                              <button
                                type="button"
                                onClick={() => handleUpdatePrice(srv.id)}
                                className="h-8 px-2.5 rounded-lg border border-[#E2E8E3] text-xs font-medium hover:border-[#176B45]"
                              >
                                Save
                              </button>
                            </div>
                          </td>
                          <td className="px-4 py-3 text-right">
                            <button
                              type="button"
                              onClick={() => handleToggleService(srv.id, !srv.active)}
                              className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                                srv.active ? 'bg-[#DDF3E6] text-[#0F472D]' : 'bg-[#F0F3F0] text-[#526158]'
                              }`}
                            >
                              {srv.active ? 'Active' : 'Enable'}
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {section === 'finance' && (
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
              {/* Refunds */}
              <div className="bg-white rounded-2xl border border-[#E2E8E3] p-5 space-y-4">
                <h2 className="font-display text-lg font-semibold text-[#202923]">Refund Queue</h2>
                <div className="divide-y divide-[#E2E8E3]">
                  {data.refunds.map((ref) => (
                    <div key={ref.id} className="py-3 flex items-center justify-between gap-3">
                      <div>
                        <p className="text-xs font-semibold text-[#202923]">{ref.bookingCode} · {ref.customerName}</p>
                        <p className="text-[11px] text-[#526158]">{ref.reason}</p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-mono text-xs font-semibold tabular-nums">{formatINR(ref.amount)}</span>
                        {ref.status === 'PENDING' ? (
                          <button
                            type="button"
                            onClick={() => handleProcessRefund(ref.id, 'PROCESSED')}
                            className="px-2.5 py-1 rounded-lg bg-[#176B45] text-white text-xs font-semibold"
                          >
                            Approve
                          </button>
                        ) : (
                          <span className="text-xs text-[#526158]">{ref.status}</span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Complaints & SOS */}
              <div className="bg-white rounded-2xl border border-[#E2E8E3] p-5 space-y-4">
                <h2 className="font-display text-lg font-semibold text-[#202923]">Complaints & Safety Tickets</h2>
                <div className="divide-y divide-[#E2E8E3]">
                  {data.complaints.map((cmp) => (
                    <div key={cmp.id} className="py-3 space-y-2">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="text-xs font-semibold text-[#202923]">
                            {cmp.category} · {cmp.bookingCode} ({cmp.severity})
                          </p>
                          <p className="text-xs text-[#526158] mt-0.5">{cmp.reporterName}: {cmp.description}</p>
                        </div>
                        <span className="text-xs font-medium text-[#526158]">{cmp.status}</span>
                      </div>
                      {cmp.status !== 'RESOLVED' && (
                        <div className="flex gap-2">
                          <input
                            value={resolutionNotes[cmp.id] || ''}
                            onChange={(e) => setResolutionNotes((p) => ({ ...p, [cmp.id]: e.target.value }))}
                            placeholder="Resolution note..."
                            className="flex-1 h-8 px-2.5 rounded-lg border border-[#E2E8E3] text-xs"
                          />
                          <button
                            type="button"
                            onClick={() => handleResolveComplaint(cmp.id)}
                            className="px-3 h-8 rounded-lg bg-[#176B45] text-white text-xs font-semibold"
                          >
                            Resolve
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {/* Create Coupon */}
              <form onSubmit={handleCreateCoupon} className="xl:col-span-2 bg-white rounded-2xl border border-[#E2E8E3] p-5 space-y-4">
                <div className="flex items-center gap-2">
                  <Tag className="h-4 w-4 text-[#176B45]" />
                  <h2 className="font-display text-lg font-semibold text-[#202923]">Create Offer Coupon</h2>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-5 gap-3">
                  <input
                    required
                    value={couponForm.code}
                    onChange={(e) => setCouponForm((p) => ({ ...p, code: e.target.value.toUpperCase() }))}
                    placeholder="Code (e.g. WEEKEND75)"
                    className="h-10 px-3 rounded-lg border border-[#E2E8E3] font-mono text-xs uppercase"
                  />
                  <input
                    required
                    value={couponForm.title}
                    onChange={(e) => setCouponForm((p) => ({ ...p, title: e.target.value }))}
                    placeholder="Short offer title"
                    className="sm:col-span-2 h-10 px-3 rounded-lg border border-[#E2E8E3] text-xs"
                  />
                  <input
                    type="number"
                    min={10}
                    value={couponForm.discountValue}
                    onChange={(e) => setCouponForm((p) => ({ ...p, discountValue: Number(e.target.value), maxDiscount: Number(e.target.value) }))}
                    placeholder="Discount ₹"
                    className="h-10 px-3 rounded-lg border border-[#E2E8E3] font-mono text-xs"
                  />
                  <button type="submit" className="h-10 rounded-lg bg-[#176B45] text-white text-xs font-semibold">
                    Publish Coupon
                  </button>
                </div>
              </form>
            </div>
          )}

          {section === 'audit' && (
            <div className="bg-white rounded-2xl border border-[#E2E8E3] overflow-hidden">
              <div className="px-5 py-4 border-b border-[#E2E8E3]">
                <h1 className="font-display text-lg font-semibold text-[#202923]">Immutable Audit Logs</h1>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-[#FAFAF7] text-[#526158]">
                    <tr>
                      <th className="text-left font-medium px-4 py-3">Time</th>
                      <th className="text-left font-medium px-4 py-3">Actor</th>
                      <th className="text-left font-medium px-4 py-3">Action</th>
                      <th className="text-left font-medium px-4 py-3">Entity</th>
                      <th className="text-left font-medium px-4 py-3">Details</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8E3]">
                    {data.auditLogs.map((log) => (
                      <tr key={log.id}>
                        <td className="px-4 py-3 font-mono whitespace-nowrap text-[#526158]">{formatTimeAgo(log.timestamp)}</td>
                        <td className="px-4 py-3 text-[#202923]">{log.actorName} ({log.actorRole})</td>
                        <td className="px-4 py-3 font-mono text-[#176B45]">{log.action}</td>
                        <td className="px-4 py-3 font-mono text-[#202923]">{log.entityId}</td>
                        <td className="px-4 py-3 text-[#526158]">{log.details}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Match / Manual Override Modal */}
      <Modal
        open={Boolean(matchBooking)}
        onClose={() => setMatchBooking(null)}
        wide
        title={matchBooking ? `Smart Matching · ${matchBooking.bookingCode}` : 'Smart Matching'}
        subtitle={matchBooking ? `${matchBooking.address.locality} · ${matchBooking.items.map((i) => i.serviceName).join(' + ')}` : ''}
      >
        <div className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-[#526158] mb-1">Audit reason for manual override</label>
            <input
              value={overrideReason}
              onChange={(e) => setOverrideReason(e.target.value)}
              className="w-full h-10 px-3 rounded-lg border border-[#E2E8E3] text-sm"
            />
          </div>

          {loadingCandidates ? (
            <p className="py-6 text-sm text-[#526158] text-center">Scoring professionals...</p>
          ) : (
            <div className="divide-y divide-[#E2E8E3]">
              {candidates.map((c) => (
                <div key={c.professionalId} className="py-3.5 flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-3 min-w-0">
                    <Avatar name={c.fullName} initials={c.initials} photoUrl={c.photoUrl} />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#202923]">{c.fullName}</p>
                      <p className="text-xs text-[#526158] tabular-nums">
                        {c.locality} · {c.distanceKm} km (~{c.etaMinutes}m) · {Math.round(c.skillMatchRatio * 100)}% skill match · {c.activeJobCount} active
                      </p>
                      {!c.isEligible && (
                        <p className="text-xs text-[#9B3B2B] mt-0.5">{c.ineligibilityReason}</p>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <div className="text-right">
                      <p className="font-mono text-base font-semibold text-[#176B45] tabular-nums">{c.score}</p>
                      <p className="text-[10px] text-[#526158]">Match score</p>
                    </div>
                    <button
                      type="button"
                      disabled={!c.isEligible}
                      onClick={() => handleAssignOverride(c.professionalId)}
                      className="px-3.5 py-2 rounded-lg bg-[#176B45] text-white text-xs font-semibold disabled:opacity-35 disabled:cursor-not-allowed"
                    >
                      Assign
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </Modal>
    </div>
  );
}
