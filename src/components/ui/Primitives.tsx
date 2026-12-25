import React, { useEffect } from 'react';
import {
  CheckCircle2,
  Clock,
  AlertTriangle,
  XCircle,
  Truck,
  ShieldCheck,
  X,
  Fan,
  Utensils,
  Refrigerator,
  Sparkles,
  Home,
  Droplets,
  Wind,
  Shirt,
  Sun,
  ChefHat,
  Users,
} from 'lucide-react';
import type { BookingStatus, ServiceItem } from '../../types/homesathi';
import { STATUS_LABELS, STATUS_TONE } from '../../lib/constants';

export function HomeSathiMark({ className = 'w-6 h-6' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
      <rect width="32" height="32" rx="9" fill="#176B45" />
      <path
        d="M8 15.5L16 8.5L24 15.5V22.5C24 23.33 23.33 24 22.5 24H9.5C8.67 24 8 23.33 8 22.5V15.5Z"
        stroke="#FAFAF7"
        strokeWidth="1.9"
        strokeLinejoin="round"
      />
      <path
        d="M13 24V19C13 18.45 13.45 18 14 18H18C18.55 18 19 18.45 19 19V24"
        stroke="#DDF3E6"
        strokeWidth="1.8"
      />
      <circle cx="21.5" cy="10.5" r="2.2" fill="#F4A261" />
    </svg>
  );
}

const SERVICE_ICON_MAP: Record<string, React.ComponentType<{ className?: string }>> = {
  'fan-cleaning': Fan,
  'utensils-cleaning': Utensils,
  'fridge-cleaning': Refrigerator,
  'sweeping-mopping': Home,
  'bathroom-cleaning': Droplets,
  'kitchen-cleaning': ChefHat,
  'dusting-wiping': Wind,
  'window-cleaning': Sun,
  laundry: Shirt,
  'ironing-folding': Shirt,
  'balcony-cleaning': Sun,
  'kitchen-preparation': ChefHat,
  'hourly-home-help': Users,
  'pre-party-cleaning': Sparkles,
  'after-party-cleaning': Sparkles,
};

const TONE_GRADIENTS: Record<ServiceItem['visualTone'], string> = {
  sage: 'bg-[#E6F2EB] text-[#176B45]',
  sand: 'bg-[#F3ECE2] text-[#6B5032]',
  slate: 'bg-[#E8ECE9] text-[#2B3B32]',
  forest: 'bg-[#DDEBE3] text-[#0F472D]',
};

export function ServiceMedia({
  service,
  className = 'aspect-[4/3] w-full',
}: {
  service: ServiceItem;
  className?: string;
}) {
  const Icon = SERVICE_ICON_MAP[service.slug] || Home;
  const toneClass = TONE_GRADIENTS[service.visualTone] || TONE_GRADIENTS.sage;
  const [imgFailed, setImgFailed] = React.useState(false);

  if (service.imageUrl && !imgFailed) {
    return (
      <div className={`relative overflow-hidden bg-[#ECEFE9] ${className}`}>
        <img
          src={service.imageUrl}
          alt={service.name}
          referrerPolicy="no-referrer"
          loading="lazy"
          onError={() => setImgFailed(true)}
          className="h-full w-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.03]"
        />
      </div>
    );
  }

  return (
    <div className={`relative flex flex-col justify-between p-5 ${toneClass} ${className}`}>
      <div className="flex items-start justify-between">
        <span className="font-mono text-[11px] uppercase tracking-wider opacity-75">
          {service.isLaunchCore ? 'Core' : 'Planned'}
        </span>
        <Icon className="h-7 w-7 opacity-80" />
      </div>
      <div>
        <p className="font-display text-lg font-semibold leading-snug">{service.name}</p>
        <p className="mt-0.5 text-xs opacity-75 tabular-nums">{service.durationMinutes} min visit</p>
      </div>
    </div>
  );
}

export function StatusText({ status, className = '' }: { status: BookingStatus; className?: string }) {
  const tone = STATUS_TONE[status] || 'text-[#526158]';
  const label = STATUS_LABELS[status] || status;

  let Icon = Clock;
  if (['COMPLETED', 'PAYMENT_CONFIRMED', 'ASSIGNED'].includes(status)) Icon = CheckCircle2;
  else if (status === 'PROFESSIONAL_ON_THE_WAY') Icon = Truck;
  else if (status === 'ARRIVED' || status === 'IN_PROGRESS') Icon = ShieldCheck;
  else if (['CANCELLED', 'FAILED'].includes(status)) Icon = XCircle;
  else if (['REASSIGNMENT_REQUIRED', 'REFUND_PENDING'].includes(status)) Icon = AlertTriangle;

  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap shrink-0 ${tone} ${className}`}>
      <Icon className="h-3.5 w-3.5 shrink-0" />
      <span>{label}</span>
    </span>
  );
}

export function Avatar({
  name,
  initials,
  photoUrl,
  size = 'md',
}: {
  name: string;
  initials: string;
  photoUrl?: string | null;
  size?: 'sm' | 'md' | 'lg';
}) {
  const [failed, setFailed] = React.useState(false);
  const sizeClass =
    size === 'sm' ? 'h-8 w-8 text-xs' : size === 'lg' ? 'h-14 w-14 text-lg' : 'h-10 w-10 text-sm';

  if (photoUrl && !failed) {
    return (
      <img
        src={photoUrl}
        alt={name}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={`${sizeClass} rounded-full object-cover border border-[#E2E8E3] shrink-0`}
      />
    );
  }
  return (
    <div
      className={`${sizeClass} rounded-full bg-[#DDF3E6] text-[#176B45] font-display font-semibold flex items-center justify-center shrink-0`}
      aria-label={name}
    >
      {initials}
    </div>
  );
}

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  children,
  wide = false,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  wide?: boolean;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#202923]/45 backdrop-blur-[2px] p-0 sm:p-4">
      <div
        className={`relative w-full ${wide ? 'sm:max-w-3xl' : 'sm:max-w-xl'} max-h-[92vh] flex flex-col bg-white rounded-t-2xl sm:rounded-2xl border border-[#E2E8E3] shadow-xl animate-hs-in`}
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <div className="flex items-start justify-between gap-4 px-5 py-4 border-b border-[#E2E8E3]">
          <div className="min-w-0">
            <h2 className="font-display text-lg font-semibold text-[#202923] truncate">{title}</h2>
            {subtitle && <p className="text-xs text-[#526158] mt-0.5">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="h-9 w-9 rounded-lg flex items-center justify-center text-[#526158] hover:bg-[#FAFAF7] hover:text-[#202923] transition-colors shrink-0"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="overflow-y-auto hs-scroll flex-1 p-5">{children}</div>
      </div>
    </div>
  );
}

export function Toast({
  toast,
  onDismiss,
}: {
  toast: { type: 'success' | 'error' | 'info'; message: string } | null;
  onDismiss: () => void;
}) {
  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(onDismiss, 4000);
    return () => window.clearTimeout(t);
  }, [toast, onDismiss]);

  if (!toast) return null;

  const tone =
    toast.type === 'error'
      ? 'bg-[#202923] text-white border-[#9B3B2B]'
      : toast.type === 'success'
      ? 'bg-[#176B45] text-white border-[#0F472D]'
      : 'bg-[#202923] text-white border-[#202923]';

  return (
    <div className="fixed bottom-20 sm:bottom-6 right-4 sm:right-6 z-[60] max-w-sm animate-hs-in">
      <div className={`flex items-start gap-3 px-4 py-3 rounded-xl border shadow-lg text-sm ${tone}`}>
        <span className="flex-1 leading-snug">{toast.message}</span>
        <button
          type="button"
          onClick={onDismiss}
          className="opacity-80 hover:opacity-100 shrink-0"
          aria-label="Dismiss notification"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
