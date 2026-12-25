import React, { useCallback, useEffect, useState } from 'react';
import { ShoppingBag, RefreshCw } from 'lucide-react';
import type { AppWorkspace, EcosystemBootstrap } from './types/homesathi';
import { api } from './lib/api';
import { HomeSathiMark, Toast } from './components/ui/Primitives';
import { CustomerAppView } from './components/customer/CustomerAppView';
import type { CartEntry } from './components/customer/CartDrawer';
import { ProfessionalAppView } from './components/professional/ProfessionalAppView';
import { AdminDashboardView } from './components/admin/AdminDashboardView';

export default function App() {
  const [workspace, setWorkspace] = useState<AppWorkspace>('customer');
  const [data, setData] = useState<EcosystemBootstrap | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ type: 'success' | 'error' | 'info'; message: string } | null>(null);
  const [cart, setCart] = useState<CartEntry[]>([]);
  const [cartOpen, setCartOpen] = useState(false);

  const notify = useCallback((type: 'success' | 'error' | 'info', message: string) => {
    setToast({ type, message });
  }, []);

  const refresh = useCallback(async () => {
    try {
      const boot = await api.bootstrap();
      setData(boot);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach Home Sathi API.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const cartCount = cart.reduce((sum, entry) => sum + entry.quantity, 0);

  return (
    <div className="min-h-screen bg-[#FAFAF7] text-[#202923] flex flex-col">
      {/* Top Bar Contract: [Brand wordmark] — [Concise nav links] — [1 primary action] */}
      <header className="sticky top-0 z-40 h-16 bg-white/95 backdrop-blur-md border-b border-[#E2E8E3]">
        <div className="max-w-[1440px] mx-auto h-full px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <button
            type="button"
            onClick={() => setWorkspace('customer')}
            className="inline-flex items-center gap-2.5 text-lg font-display font-bold tracking-tight text-[#202923] whitespace-nowrap shrink-0"
          >
            <HomeSathiMark className="h-7 w-7 shrink-0" />
            <span>Home Sathi</span>
          </button>

          {/* Zone 2: Concise single-line navigation links */}
          <nav aria-label="Ecosystem workspaces" className="flex items-center gap-5 sm:gap-7 text-sm font-medium">
            {(
              [
                { id: 'customer', label: 'Customer' },
                { id: 'professional', label: 'Partner' },
                { id: 'admin', label: 'Admin' },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setWorkspace(item.id)}
                className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                  workspace === item.id
                    ? 'border-[#176B45] text-[#176B45]'
                    : 'border-transparent text-[#526158] hover:text-[#202923]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          {/* Zone 3: Single Primary Action */}
          <div className="flex items-center shrink-0">
            {workspace === 'customer' ? (
              <button
                type="button"
                onClick={() => setCartOpen(true)}
                className="inline-flex items-center gap-2 h-10 px-4 rounded-xl bg-[#176B45] text-white text-xs sm:text-sm font-semibold hover:bg-[#125637] transition-colors whitespace-nowrap shrink-0 tabular-nums"
              >
                <ShoppingBag className="h-4 w-4 shrink-0" />
                <span>{cartCount > 0 ? `Cart (${cartCount})` : 'Book Now'}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  refresh();
                  notify('info', 'Workspace synced with backend.');
                }}
                className="inline-flex items-center gap-2 h-10 px-4 rounded-xl bg-[#176B45] text-white text-xs sm:text-sm font-semibold hover:bg-[#125637] transition-colors whitespace-nowrap shrink-0"
              >
                <RefreshCw className="h-3.5 w-3.5 shrink-0" />
                <span>Sync</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <div className="flex-1">
        {loading ? (
          <div className="max-w-7xl mx-auto px-6 py-20 space-y-6">
            <div className="h-10 w-64 rounded-xl bg-[#EAEFEA] animate-pulse" />
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-6 h-72 rounded-2xl bg-[#EAEFEA] animate-pulse" />
              <div className="lg:col-span-6 h-72 rounded-2xl bg-[#EAEFEA] animate-pulse" />
            </div>
          </div>
        ) : error || !data ? (
          <div className="max-w-xl mx-auto px-6 py-24 text-center space-y-4">
            <h1 className="font-display text-2xl font-bold text-[#202923]">Unable to load Home Sathi</h1>
            <p className="text-sm text-[#526158]">{error || 'Backend server did not respond.'}</p>
            <button
              type="button"
              onClick={refresh}
              className="px-5 py-2.5 rounded-xl bg-[#176B45] text-white text-sm font-semibold"
            >
              Retry Connection
            </button>
          </div>
        ) : workspace === 'customer' ? (
          <CustomerAppView
            data={data}
            onRefresh={refresh}
            onNotify={notify}
            cart={cart}
            setCart={setCart}
            cartOpen={cartOpen}
            setCartOpen={setCartOpen}
          />
        ) : workspace === 'professional' ? (
          <ProfessionalAppView data={data} onRefresh={refresh} onNotify={notify} />
        ) : (
          <AdminDashboardView data={data} onRefresh={refresh} onNotify={notify} />
        )}
      </div>

      {/* Quiet Footer */}
      <footer className="hidden md:block border-t border-[#E2E8E3] bg-white">
        <div className="max-w-[1440px] mx-auto px-6 lg:px-8 py-5 flex flex-wrap items-center justify-between gap-4 text-xs text-[#526158]">
          <span>Home Sathi · Your Home. Our Responsibility.</span>
          <span>Demo marketplace preview · All bookings &amp; payments run in local sandbox mode</span>
        </div>
      </footer>

      <Toast toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}
