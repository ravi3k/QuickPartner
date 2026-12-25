import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  MapPin,
  Navigation,
  ShieldCheck,
  UserPlus,
  Wallet,
} from 'lucide-react';
import type { BookingRecord, EcosystemBootstrap } from '../../types/homesathi';
import { api } from '../../lib/api';
import { formatDuration, formatINR } from '../../lib/constants';
import { Avatar, Modal, StatusText } from '../ui/Primitives';

interface ProfessionalAppViewProps {
  data: EcosystemBootstrap;
  onRefresh: () => void;
  onNotify: (type: 'success' | 'error' | 'info', message: string) => void;
}

export function ProfessionalAppView({ data, onRefresh, onNotify }: ProfessionalAppViewProps) {
  const [selectedProId, setSelectedProId] = useState(data.professionals[0]?.id || '');
  const [subTab, setSubTab] = useState<'jobs' | 'earnings' | 'welfare'>('jobs');
  const [otpInputs, setOtpInputs] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [registerOpen, setRegisterOpen] = useState(false);
  const [regForm, setRegForm] = useState({
    fullName: '',
    phone: '+91 ',
    locality: 'Indiranagar',
    aadhaarLast4: '',
    bankLast4: '',
    skills: ['fan-cleaning', 'sweeping-mopping'],
  });
  const [welfareIssue, setWelfareIssue] = useState('');
  const [welfareType, setWelfareType] = useState('Unsafe Working Condition');

  const pro = data.professionals.find((p) => p.id === selectedProId) || data.professionals[0];

  const myJobs = useMemo(
    () =>
      data.bookings.filter(
        (b) =>
          b.assignedProfessionalId === pro?.id &&
          !['CANCELLED', 'REFUNDED', 'FAILED'].includes(b.status),
      ),
    [data.bookings, pro?.id],
  );

  const openRequests = useMemo(
    () =>
      data.bookings.filter(
        (b) =>
          !b.assignedProfessionalId &&
          ['ASSIGNING', 'REASSIGNMENT_REQUIRED'].includes(b.status),
      ),
    [data.bookings],
  );

  const myPayouts = useMemo(
    () => data.payouts.filter((p) => p.professionalId === pro?.id),
    [data.payouts, pro?.id],
  );

  if (!pro) return null;

  const isApproved = pro.kycStatus === 'APPROVED' && pro.backgroundVerified;

  const handleToggleOnline = async () => {
    setBusyId('toggle');
    try {
      await api.toggleProOnline(pro.id, !pro.isOnline);
      onNotify('success', !pro.isOnline ? `${pro.fullName} is now Online for dispatch.` : `${pro.fullName} is now Offline.`);
      onRefresh();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to update availability.');
    } finally {
      setBusyId(null);
    }
  };

  const handleJobAction = async (booking: BookingRecord, nextStatus: BookingRecord['status'], reason: string, otp?: string) => {
    setBusyId(booking.id);
    try {
      await api.transitionBooking(booking.id, {
        nextStatus,
        actorRole: 'professional',
        actorName: pro.fullName,
        reason,
        otp,
      });
      onNotify('success', `${booking.bookingCode} updated to ${nextStatus.replace(/_/g, ' ')}.`);
      setOtpInputs((prev) => ({ ...prev, [booking.id]: '' }));
      onRefresh();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Action failed.');
    } finally {
      setBusyId(null);
    }
  };

  const handleAcceptOpenRequest = async (booking: BookingRecord) => {
    if (!isApproved) {
      onNotify('error', 'KYC verification must be approved before accepting jobs.');
      return;
    }
    setBusyId(booking.id);
    try {
      await api.assignBooking(booking.id, pro.id, `Accepted by ${pro.fullName} via Partner App`);
      onNotify('success', `Accepted ${booking.bookingCode}.`);
      onRefresh();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Could not accept job.');
    } finally {
      setBusyId(null);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const created = (await api.registerPro(regForm)) as { id: string; fullName: string };
      setSelectedProId(created.id);
      setRegisterOpen(false);
      onNotify('success', `${created.fullName} registered. Pending Admin KYC approval.`);
      onRefresh();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Registration failed.');
    }
  };

  const handleWelfareSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!welfareIssue.trim()) return;
    try {
      await api.fileComplaint({
        bookingId: myJobs[0]?.id || 'GENERAL',
        reporterRole: 'professional',
        reporterName: pro.fullName,
        category: welfareType,
        severity: welfareType === 'Emergency Assistance' ? 'CRITICAL' : 'HIGH',
        description: welfareIssue.trim(),
      });
      setWelfareIssue('');
      onNotify('success', 'Welfare ticket logged with Home Sathi Partner Care.');
      onRefresh();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to submit report.');
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-8">
      {/* Header & Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-6 border-b border-[#E2E8E3]">
        <div className="flex items-center gap-4 min-w-0">
          <Avatar name={pro.fullName} initials={pro.initials} photoUrl={pro.photoUrl} size="lg" />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-display text-2xl font-bold text-[#202923] truncate">{pro.fullName}</h1>
              <span className={`text-xs font-medium ${isApproved ? 'text-[#176B45]' : 'text-[#8C5A21]'}`}>
                · {isApproved ? 'KYC Verified Partner' : 'KYC Pending Review'}
              </span>
            </div>
            <p className="text-xs text-[#526158] mt-0.5 tabular-nums">
              {pro.locality}, {pro.city} · Rating {pro.rating || 'New'} · Bank ••{pro.bankLast4}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <select
            aria-label="Switch partner profile"
            value={pro.id}
            onChange={(e) => setSelectedProId(e.target.value)}
            className="h-10 px-3 rounded-xl bg-white border border-[#E2E8E3] text-xs font-medium text-[#202923]"
          >
            {data.professionals.map((p) => (
              <option key={p.id} value={p.id}>
                {p.fullName} ({p.kycStatus})
              </option>
            ))}
          </select>

          <button
            type="button"
            disabled={busyId === 'toggle'}
            onClick={handleToggleOnline}
            className={`h-10 px-4 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap ${
              pro.isOnline
                ? 'bg-[#176B45] text-white hover:bg-[#125637]'
                : 'bg-white border border-[#E2E8E3] text-[#202923] hover:border-[#176B45]'
            }`}
          >
            {pro.isOnline ? 'Online · Receiving Jobs' : 'Offline · Go Online'}
          </button>

          <button
            type="button"
            onClick={() => setRegisterOpen(true)}
            className="inline-flex items-center gap-1.5 h-10 px-4 rounded-xl border border-[#176B45] text-[#176B45] text-xs font-semibold hover:bg-[#DDF3E6]"
          >
            <UserPlus className="h-3.5 w-3.5" />
            New Partner KYC
          </button>
        </div>
      </div>

      {/* Unverified Partner Guard Banner */}
      {!isApproved && (
        <div className="p-4 rounded-2xl bg-[#FDF4E7] border border-[#ECCEA6] flex items-start gap-3">
          <AlertTriangle className="h-5 w-5 text-[#9B5B14] shrink-0 mt-0.5" />
          <div>
            <p className="text-sm font-semibold text-[#202923]">Live jobs locked until Admin approves KYC</p>
            <p className="text-xs text-[#526158] mt-0.5">
              Unverified professionals cannot go online or accept customer bookings. Switch to Admin → KYC Verification to approve {pro.fullName}.
            </p>
          </div>
        </div>
      )}

      {/* Partner KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-[#E2E8E3] p-5">
          <p className="text-xs text-[#526158]">Today&apos;s earnings</p>
          <p className="font-mono text-2xl font-semibold text-[#202923] mt-1 tabular-nums">{formatINR(pro.todayEarnings)}</p>
        </div>
        <div className="bg-white rounded-2xl border border-[#E2E8E3] p-5">
          <p className="text-xs text-[#526158]">Weekly earnings</p>
          <p className="font-mono text-2xl font-semibold text-[#176B45] mt-1 tabular-nums">{formatINR(pro.weeklyEarnings)}</p>
        </div>
        <div className="bg-white rounded-2xl border border-[#E2E8E3] p-5">
          <p className="text-xs text-[#526158]">Completed visits</p>
          <p className="font-mono text-2xl font-semibold text-[#202923] mt-1 tabular-nums">{pro.completedJobs}</p>
        </div>
        <div className="bg-white rounded-2xl border border-[#E2E8E3] p-5">
          <p className="text-xs text-[#526158]">Attendance / Score</p>
          <p className="font-mono text-2xl font-semibold text-[#202923] mt-1 tabular-nums">
            {pro.attendanceRate}% · {pro.performanceScore}
          </p>
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex items-center gap-1 p-1 bg-[#ECEFE9] rounded-xl w-fit">
        {(
          [
            { id: 'jobs', label: `Jobs (${myJobs.length})` },
            { id: 'earnings', label: 'Earnings & Payouts' },
            { id: 'welfare', label: 'Welfare & Safety' },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setSubTab(t.id)}
            className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
              subTab === t.id ? 'bg-white text-[#202923] shadow-sm' : 'text-[#526158] hover:text-[#202923]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {subTab === 'jobs' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 space-y-4">
            <h2 className="font-display text-lg font-semibold text-[#202923]">Assigned & upcoming visits</h2>
            {myJobs.length === 0 ? (
              <div className="bg-white rounded-2xl border border-[#E2E8E3] p-8 text-center">
                <p className="text-sm font-medium text-[#202923]">No active visits assigned right now</p>
                <p className="text-xs text-[#526158] mt-1">Keep your status online to receive nearby job matches.</p>
              </div>
            ) : (
              myJobs.map((job) => (
                <div key={job.id} className="bg-white rounded-2xl border border-[#E2E8E3] p-5 space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2 text-xs">
                        <StatusText status={job.status} />
                        <span className="text-[#6F7F75]" aria-hidden="true">·</span>
                        <span className="font-mono text-[#202923]">{job.bookingCode}</span>
                      </div>
                      <h3 className="font-display text-lg font-semibold text-[#202923] mt-1">
                        {job.items.map((i) => `${i.quantity}x ${i.serviceName}`).join(' + ')}
                      </h3>
                      <p className="text-xs text-[#526158] mt-1 inline-flex items-center gap-1.5">
                        <MapPin className="h-3.5 w-3.5 text-[#176B45]" />
                        {job.address.locality} · {job.scheduledSlot} · {formatDuration(job.estimatedDurationMinutes)}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-[11px] text-[#526158]">Expected payout</p>
                      <p className="font-mono text-lg font-semibold text-[#176B45] tabular-nums">
                        {formatINR(job.pricing.professionalPayout.netPayout)}
                      </p>
                    </div>
                  </div>

                  {/* Action Controls aligned to server-side booking state machine */}
                  <div className="pt-3 border-t border-[#F0F3F0] flex flex-wrap items-center gap-2">
                    {job.status === 'ASSIGNED' && (
                      <button
                        type="button"
                        disabled={busyId === job.id}
                        onClick={() => handleJobAction(job, 'PROFESSIONAL_ON_THE_WAY', `Started navigation to ${job.address.locality}`)}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#176B45] text-white text-xs font-semibold"
                      >
                        <Navigation className="h-3.5 w-3.5" />
                        Start Navigation
                      </button>
                    )}

                    {job.status === 'PROFESSIONAL_ON_THE_WAY' && (
                      <button
                        type="button"
                        disabled={busyId === job.id}
                        onClick={() => handleJobAction(job, 'ARRIVED', 'Reached customer doorstep')}
                        className="px-4 py-2 rounded-xl bg-[#176B45] text-white text-xs font-semibold"
                      >
                        Mark Arrived
                      </button>
                    )}

                    {job.status === 'ARRIVED' && (
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="text"
                          maxLength={4}
                          value={otpInputs[job.id] || ''}
                          onChange={(e) => setOtpInputs((prev) => ({ ...prev, [job.id]: e.target.value.replace(/\D/g, '') }))}
                          placeholder={`Start OTP (${job.startOtp})`}
                          className="h-9 w-36 px-3 rounded-lg border border-[#E2E8E3] font-mono text-xs"
                        />
                        <button
                          type="button"
                          disabled={busyId === job.id}
                          onClick={() =>
                            handleJobAction(job, 'IN_PROGRESS', 'Start OTP verified in person', otpInputs[job.id] || '')
                          }
                          className="px-4 py-2 rounded-lg bg-[#176B45] text-white text-xs font-semibold"
                        >
                          Verify Start & Begin
                        </button>
                      </div>
                    )}

                    {job.status === 'IN_PROGRESS' && (
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="text"
                          maxLength={4}
                          value={otpInputs[job.id] || ''}
                          onChange={(e) => setOtpInputs((prev) => ({ ...prev, [job.id]: e.target.value.replace(/\D/g, '') }))}
                          placeholder={`Finish OTP (${job.completionOtp})`}
                          className="h-9 w-36 px-3 rounded-lg border border-[#E2E8E3] font-mono text-xs"
                        />
                        <button
                          type="button"
                          disabled={busyId === job.id}
                          onClick={() =>
                            handleJobAction(job, 'COMPLETED', 'Completion OTP verified', otpInputs[job.id] || '')
                          }
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#176B45] text-white text-xs font-semibold"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Complete Visit
                        </button>
                      </div>
                    )}

                    {['ASSIGNED', 'PROFESSIONAL_ON_THE_WAY'].includes(job.status) && (
                      <button
                        type="button"
                        disabled={busyId === job.id}
                        onClick={() => handleJobAction(job, 'REASSIGNMENT_REQUIRED', 'Partner requested emergency reassignment')}
                        className="px-3 py-2 rounded-lg border border-[#E2E8E3] text-xs font-medium text-[#526158] hover:text-[#9B3B2B]"
                      >
                        Request Reassignment
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="lg:col-span-5 space-y-4">
            <h2 className="font-display text-lg font-semibold text-[#202923]">Open job requests</h2>
            {openRequests.length === 0 ? (
              <div className="bg-white rounded-2xl border border-[#E2E8E3] p-6 text-xs text-[#526158]">
                No unassigned requests waiting in Bengaluru right now.
              </div>
            ) : (
              openRequests.map((req) => (
                <div key={req.id} className="bg-white rounded-2xl border border-[#E2E8E3] p-5 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-mono text-xs text-[#526158]">{req.bookingCode} · {req.address.locality}</p>
                      <h3 className="font-display text-base font-semibold text-[#202923] mt-0.5">
                        {req.items.map((i) => i.serviceName).join(' + ')}
                      </h3>
                      <p className="text-xs text-[#526158] mt-1 tabular-nums">
                        {req.scheduledSlot} · {formatDuration(req.estimatedDurationMinutes)}
                      </p>
                    </div>
                    <p className="font-mono text-base font-semibold text-[#176B45] tabular-nums">
                      {formatINR(req.pricing.professionalPayout.netPayout)}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={busyId === req.id || !isApproved}
                      onClick={() => handleAcceptOpenRequest(req)}
                      className="flex-1 py-2 rounded-xl bg-[#176B45] text-white text-xs font-semibold disabled:opacity-40"
                    >
                      Accept Job
                    </button>
                  </div>
                </div>
              ))
            )}

            <div className="bg-white rounded-2xl border border-[#E2E8E3] p-5">
              <p className="text-xs font-semibold text-[#202923] mb-2">Verified service skills</p>
              <p className="text-xs text-[#526158] leading-relaxed">
                {pro.skills.map((s) => s.replace(/-/g, ' ')).join(' · ')}
              </p>
            </div>
          </div>
        </div>
      )}

      {subTab === 'earnings' && (
        <div className="bg-white rounded-2xl border border-[#E2E8E3] overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E2E8E3] flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Wallet className="h-4 w-4 text-[#176B45]" />
              <h2 className="font-display text-base font-semibold text-[#202923]">Transparent payout ledger</h2>
            </div>
            <span className="text-xs text-[#526158]">20% platform fee · Travel allowance included</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-[#FAFAF7] text-xs text-[#526158]">
                <tr>
                  <th className="text-left font-medium px-5 py-3">Booking</th>
                  <th className="text-left font-medium px-4 py-3">Week</th>
                  <th className="text-right font-medium px-4 py-3">Gross</th>
                  <th className="text-right font-medium px-4 py-3">Deduction</th>
                  <th className="text-right font-medium px-4 py-3">Travel + Bonus</th>
                  <th className="text-right font-medium px-4 py-3">Net Payout</th>
                  <th className="text-left font-medium px-5 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8E3]">
                {myPayouts.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-5 py-8 text-center text-xs text-[#526158]">
                      Complete a verified visit to generate your first payout entry.
                    </td>
                  </tr>
                ) : (
                  myPayouts.map((pay) => (
                    <tr key={pay.id} className="hover:bg-[#FAFAF7]">
                      <td className="px-5 py-3 font-mono text-xs text-[#202923]">{pay.bookingCode}</td>
                      <td className="px-4 py-3 text-xs text-[#526158]">{pay.settlementWeek}</td>
                      <td className="px-4 py-3 text-right font-mono text-xs tabular-nums">{formatINR(pay.grossAmount)}</td>
                      <td className="px-4 py-3 text-right font-mono text-xs text-[#9B3B2B] tabular-nums">
                        -{formatINR(pay.platformDeduction)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs text-[#176B45] tabular-nums">
                        +{formatINR(pay.travelAllowance + pay.incentive + pay.cancellationCompensation)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs font-semibold text-[#202923] tabular-nums">
                        {formatINR(pay.netPayout)}
                      </td>
                      <td className="px-5 py-3 text-xs font-medium text-[#176B45]">{pay.status}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {subTab === 'welfare' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <form onSubmit={handleWelfareSubmit} className="bg-white rounded-2xl border border-[#E2E8E3] p-6 space-y-4">
            <h2 className="font-display text-lg font-semibold text-[#202923]">Safety & welfare reporting</h2>
            <p className="text-xs text-[#526158]">
              Home Sathi guarantees immediate support for unsafe conditions, misconduct, or emergency assistance.
            </p>
            <select
              value={welfareType}
              onChange={(e) => setWelfareType(e.target.value)}
              className="w-full h-11 px-3 rounded-xl border border-[#E2E8E3] text-sm bg-white"
            >
              <option value="Unsafe Working Condition">Unsafe Working Condition</option>
              <option value="Customer Misconduct">Customer Misconduct</option>
              <option value="Emergency Assistance">Emergency Assistance</option>
              <option value="Payout Clarification">Payout Clarification</option>
            </select>
            <textarea
              rows={3}
              required
              value={welfareIssue}
              onChange={(e) => setWelfareIssue(e.target.value)}
              placeholder="Share details with Partner Care..."
              className="w-full p-3 rounded-xl border border-[#E2E8E3] text-sm"
            />
            <button type="submit" className="px-5 py-2.5 rounded-xl bg-[#176B45] text-white text-sm font-semibold">
              Submit Welfare Ticket
            </button>
          </form>

          <div className="bg-white rounded-2xl border border-[#E2E8E3] p-6 space-y-4">
            <div className="flex items-center gap-2 text-[#176B45]">
              <ShieldCheck className="h-5 w-5" />
              <h2 className="font-display text-lg font-semibold text-[#202923]">Partner charter & protection</h2>
            </div>
            <ul className="space-y-3 text-sm text-[#526158]">
              <li>· Guaranteed ₹25 cancellation compensation if a customer cancels after dispatch.</li>
              <li>· Fair weighted job allocation that prevents overlapping schedules or fatigue.</li>
              <li>· Free safety equipment refresh & hygiene training modules every quarter.</li>
              <li>· Weekly automated bank settlement directly to account ending in ••{pro.bankLast4}.</li>
            </ul>
          </div>
        </div>
      )}

      {/* Partner Registration / KYC Modal */}
      <Modal open={registerOpen} onClose={() => setRegisterOpen(false)} title="Partner Registration & KYC">
        <form onSubmit={handleRegister} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#526158] mb-1">Full Name</label>
              <input
                required
                value={regForm.fullName}
                onChange={(e) => setRegForm((p) => ({ ...p, fullName: e.target.value }))}
                className="w-full h-10 px-3 rounded-lg border border-[#E2E8E3] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#526158] mb-1">Phone</label>
              <input
                required
                value={regForm.phone}
                onChange={(e) => setRegForm((p) => ({ ...p, phone: e.target.value }))}
                className="w-full h-10 px-3 rounded-lg border border-[#E2E8E3] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#526158] mb-1">Preferred Locality</label>
              <input
                required
                value={regForm.locality}
                onChange={(e) => setRegForm((p) => ({ ...p, locality: e.target.value }))}
                className="w-full h-10 px-3 rounded-lg border border-[#E2E8E3] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#526158] mb-1">Aadhaar (last 4 digits)</label>
              <input
                required
                maxLength={4}
                value={regForm.aadhaarLast4}
                onChange={(e) => setRegForm((p) => ({ ...p, aadhaarLast4: e.target.value.replace(/\D/g, '') }))}
                className="w-full h-10 px-3 rounded-lg border border-[#E2E8E3] text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#526158] mb-1">Bank Account (last 4)</label>
              <input
                required
                maxLength={4}
                value={regForm.bankLast4}
                onChange={(e) => setRegForm((p) => ({ ...p, bankLast4: e.target.value.replace(/\D/g, '') }))}
                className="w-full h-10 px-3 rounded-lg border border-[#E2E8E3] text-sm font-mono"
              />
            </div>
          </div>
          <p className="text-xs text-[#526158]">
            New partners start with status <strong>PENDING</strong> and cannot receive jobs until verified in Admin KYC desk.
          </p>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setRegisterOpen(false)} className="px-4 py-2 rounded-lg border border-[#E2E8E3] text-sm">
              Cancel
            </button>
            <button type="submit" className="px-5 py-2 rounded-lg bg-[#176B45] text-white text-sm font-semibold">
              Submit for Verification
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
