import { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import api from '../../services/api';
import toast from 'react-hot-toast';
import { priceLabel } from '../../utils/format';

// ─── Status badge ─────────────────────────────────────────────────────────────
const STATUS_COLORS = {
  pending_verification: 'bg-amber-100 text-amber-700',
  active:              'bg-green-100 text-green-700',
  rejected:            'bg-red-100 text-red-700',
  suspended:           'bg-gray-100 text-gray-500',
  id_needed:           'bg-orange-100 text-orange-700',
  pending:             'bg-amber-100 text-amber-700',
  success:             'bg-green-100 text-green-700',
  failed:              'bg-red-100 text-red-700',
};

function StatusBadge({ status }) {
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${STATUS_COLORS[status] || 'bg-gray-100 text-gray-500'}`}>
      {status?.replace(/_/g, ' ')}
    </span>
  );
}

function timeAgo(date) {
  const diff = Date.now() - new Date(date).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

const AVATAR_PALETTE = [
  ['bg-primary/10', 'text-primary'],
  ['bg-secondary/10', 'text-secondary'],
  ['bg-blue-100', 'text-blue-600'],
  ['bg-purple-100', 'text-purple-600'],
  ['bg-teal-100', 'text-teal-600'],
  ['bg-rose-100', 'text-rose-600'],
];
function avatarColor(name) {
  let h = 0;
  for (let i = 0; i < (name || '').length; i++) h = (h * 31 + name.charCodeAt(i)) & 0xffff;
  return AVATAR_PALETTE[h % AVATAR_PALETTE.length];
}

// ─── Shared components ────────────────────────────────────────────────────────
function Empty({ text }) {
  return (
    <div className="text-center py-16 bg-white rounded-2xl border border-gray-100">
      <div className="w-12 h-12 bg-green-100 rounded-2xl flex items-center justify-center mx-auto mb-3">
        <svg className="w-6 h-6 text-green-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
        </svg>
      </div>
      <p className="text-gray-400 font-medium text-sm">{text}</p>
    </div>
  );
}

function DocLightbox({ url, onClose }) {
  if (!url) return null;
  const isPdf = /\.pdf$/i.test(url);
  const isImage = !isPdf && (/\.(jpg|jpeg|png|webp|gif)$/i.test(url) || url.includes('/image/upload/'));
  return (
    <div className="fixed inset-0 bg-black/85 z-[60] flex items-center justify-center p-4" onClick={onClose}>
      <div
        className="relative w-full max-w-4xl bg-white rounded-2xl shadow-2xl overflow-hidden"
        onClick={e => e.stopPropagation()}
      >
        <div className="absolute top-3 right-3 z-10 flex items-center gap-2">
          {!isImage && (
            <a
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              className="bg-black/60 hover:bg-black/80 text-white text-xs px-3 py-1.5 rounded-full transition-colors"
              onClick={e => e.stopPropagation()}
            >
              Open in new tab ↗
            </a>
          )}
          <button
            onClick={onClose}
            className="bg-black/60 hover:bg-black/80 text-white rounded-full w-8 h-8 flex items-center justify-center transition-colors"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
        {isImage ? (
          <img
            src={url}
            alt="Document"
            style={{ display: 'block', width: '100%', maxHeight: '88vh', objectFit: 'contain' }}
          />
        ) : (
          <iframe
            src={url}
            title="Document"
            style={{ display: 'block', width: '100%', height: '82vh', border: 'none' }}
          />
        )}
      </div>
    </div>
  );
}

const DECLINE_PRESETS = {
  landlord: [
    'Photo is blurry — please resubmit a clear, well-lit photo.',
    "Name on the document doesn't match your account name.",
    'Document is expired — please submit a valid, current document.',
    "Wrong document type — we need a passport, driver's licence or National ID.",
    'Document not fully visible — please ensure all four corners are showing.',
    'Other — please contact info@hausfindrr.com for details.',
  ],
  listing: [
    'Listing price appears incorrect or unrealistic. Please review and resubmit.',
    'Photos are missing, blurry, or do not show the property clearly.',
    'Property description is insufficient. Please add more details.',
    'Listing location does not match the address provided.',
    'Listing appears to duplicate an existing active listing.',
    'This listing does not meet our content standards. Please contact info@hausfindrr.com.',
  ],
};

function RejectModal({ title, onConfirm, onCancel, variant = 'landlord' }) {
  const [reason, setReason] = useState('');
  const presets = DECLINE_PRESETS[variant] || DECLINE_PRESETS.landlord;
  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4" onClick={onCancel}>
      <div className="bg-white rounded-2xl p-6 w-full max-w-md shadow-2xl" onClick={e => e.stopPropagation()}>
        <h3 className="font-bold text-gray-900 mb-1">{title || 'Rejection Reason'}</h3>
        <p className="text-sm text-gray-500 mb-3">Select a preset or write a custom reason.</p>
        <div className="flex flex-wrap gap-1.5 mb-3">
          {presets.map((p, i) => (
            <button
              key={i}
              type="button"
              onClick={() => setReason(p)}
              className="text-xs px-2.5 py-1 rounded-full border border-gray-200 text-gray-600 hover:border-primary hover:text-primary transition-colors text-left"
            >
              {p.length > 50 ? p.slice(0, 48) + '…' : p}
            </button>
          ))}
        </div>
        <textarea
          className="input h-20 resize-none mb-4 text-sm"
          value={reason}
          onChange={e => setReason(e.target.value)}
          placeholder="Or type a custom reason…"
          autoFocus
        />
        <div className="flex gap-3">
          <button
            className="flex-1 bg-red-500 text-white py-2.5 rounded-xl font-semibold hover:bg-red-600 transition-colors text-sm disabled:opacity-40"
            disabled={!reason.trim()}
            onClick={() => onConfirm(reason.trim())}
          >
            Confirm Rejection
          </button>
          <button className="flex-1 btn-outline text-sm py-2.5" onClick={onCancel}>Cancel</button>
        </div>
      </div>
    </div>
  );
}

const REVOKE_DEFAULT_REASON = 'Please upload your ID so we can verify you again.';

function RevokeModal({ landlordName, onConfirm, onCancel }) {
  const [reason, setReason] = useState(REVOKE_DEFAULT_REASON);
  const [pauseListings, setPauseListings] = useState(false);
  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4" onClick={onCancel}>
      <div className="bg-white rounded-2xl p-6 w-full max-w-md shadow-2xl" onClick={e => e.stopPropagation()}>
        <h3 className="font-bold text-gray-900 mb-1">Revoke verification</h3>
        <p className="text-sm text-gray-500 mb-4">
          {landlordName ? `${landlordName}'s` : "This landlord's"} Verified badge will be hidden until they re-upload their ID.
        </p>
        <label className="block text-xs font-semibold text-gray-600 mb-1.5">Reason shown to landlord</label>
        <textarea
          className="input h-20 resize-none mb-4 text-sm"
          value={reason}
          onChange={e => setReason(e.target.value)}
          autoFocus
        />
        <label className="flex items-start gap-2.5 cursor-pointer select-none mb-5">
          <input
            type="checkbox"
            checked={pauseListings}
            onChange={e => setPauseListings(e.target.checked)}
            className="mt-0.5 w-4 h-4 accent-primary flex-shrink-0"
          />
          <span className="text-sm text-gray-700">Also pause listings (hide from Browse until re-verified)</span>
        </label>
        <div className="flex gap-3">
          <button
            className="flex-1 bg-orange-500 text-white py-2.5 rounded-xl font-semibold hover:bg-orange-600 transition-colors text-sm disabled:opacity-40"
            disabled={!reason.trim()}
            onClick={() => onConfirm(reason.trim(), pauseListings)}
          >
            Revoke verification
          </button>
          <button className="flex-1 btn-outline text-sm py-2.5" onClick={onCancel}>Cancel</button>
        </div>
      </div>
    </div>
  );
}

function StatCard({ label, value, sub, icon, color }) {
  return (
    <div className="bg-white rounded-2xl p-5 border border-gray-100 shadow-sm flex items-start gap-4">
      <div className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 ${color || 'bg-primary/10 text-primary'}`}>
        {icon}
      </div>
      <div>
        <p className="text-2xl font-bold text-gray-900 leading-none">{value}</p>
        <p className="text-sm text-gray-500 mt-1">{label}</p>
        {sub && <p className="text-xs text-gray-400 mt-0.5">{sub}</p>}
      </div>
    </div>
  );
}

// ─── Sidebar nav config ───────────────────────────────────────────────────────
const NAV = [
  {
    key: 'dashboard', label: 'Dashboard',
    icon: <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><rect x="3" y="3" width="7" height="7" rx="1" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round"/><rect x="14" y="3" width="7" height="7" rx="1" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round"/><rect x="3" y="14" width="7" height="7" rx="1" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round"/><rect x="14" y="14" width="7" height="7" rx="1" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round"/></svg>,
  },
  {
    key: 'pending_landlords', label: 'Pending Landlords', pendingKey: 'pendingLandlords',
    icon: <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h11m2-5a3 3 0 11-6 0 3 3 0 016 0zm0 0v1m0-4v1" /></svg>,
  },
  {
    key: 'pending_listings', label: 'Pending Listings', pendingKey: 'pendingListings',
    icon: <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" /></svg>,
  },
  {
    key: 'all_landlords', label: 'All Landlords',
    icon: <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z" /></svg>,
  },
  {
    key: 'all_listings', label: 'All Listings',
    icon: <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" /></svg>,
  },
  {
    key: 'messages', label: 'Messages',
    icon: <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" /></svg>,
  },
  {
    key: 'complaints', label: 'Complaints', pendingKey: 'complaints',
    icon: <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" /></svg>,
  },
  {
    key: 'consent_logs', label: 'Consent Logs',
    icon: <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" /></svg>,
  },
  {
    key: 'data_requests', label: 'Data Requests',
    icon: <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" /></svg>,
  },
  {
    key: 'security', label: 'Security',
    icon: <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" /></svg>,
  },
  {
    key: 'funnel', label: 'Funnel',
    icon: <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M3 4a1 1 0 011-1h16a1 1 0 011 1v2a1 1 0 01-.293.707L13 13.414V19a1 1 0 01-.553.894l-4 2A1 1 0 017 21v-7.586L3.293 6.707A1 1 0 013 6V4z" /></svg>,
  },
];

// ─── Sidebar (must be top-level — defining inside AdminDashboard causes remount on every render) ──
function AdminSidebar({ section, pendingCounts, onNavigate, onLogout }) {
  return (
    <div className="flex flex-col h-full">
      <div className="px-5 py-5 border-b border-white/10">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 bg-white/20 rounded-xl flex items-center justify-center flex-shrink-0">
            <span className="text-white font-bold text-base">H</span>
          </div>
          <div>
            <p className="font-bold text-white leading-none">HausFindrr</p>
            <p className="text-white/50 text-xs mt-0.5">Admin Console</p>
          </div>
        </div>
      </div>

      <nav className="flex-1 px-3 py-4 overflow-y-auto space-y-0.5">
        {NAV.map(item => {
          const active = section === item.key;
          const count = item.pendingKey ? pendingCounts[item.pendingKey] : 0;
          return (
            <button
              key={item.key}
              onClick={() => onNavigate(item.key)}
              className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-medium transition-all group ${
                active ? 'bg-white/15 text-white' : 'text-white/60 hover:bg-white/10 hover:text-white'
              }`}
            >
              <span className="flex items-center gap-3">
                <span className={active ? 'text-white' : 'text-white/50 group-hover:text-white/80 transition-colors'}>
                  {item.icon}
                </span>
                {item.label}
              </span>
              {count > 0 && (
                <span className="bg-amber-400 text-amber-900 text-[10px] font-bold px-1.5 py-0.5 rounded-full min-w-[20px] text-center">
                  {count}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="px-3 pb-2">
        <button
          onClick={onLogout}
          className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm font-medium text-white/60 hover:bg-white/10 hover:text-white transition-all group w-full"
        >
          <span className="text-white/50 group-hover:text-white/80 transition-colors">
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
            </svg>
          </span>
          Logout
        </button>
      </div>

      <div className="px-4 py-3 border-t border-white/10">
        <p className="text-white/30 text-xs text-center">HausFindrr Admin · 2026</p>
      </div>
    </div>
  );
}

// ─── Main shell ───────────────────────────────────────────────────────────────
export default function AdminDashboard() {
  const { logout } = useAuth();
  const [section, setSection] = useState('dashboard');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [pendingCounts, setPendingCounts] = useState({ pendingLandlords: 0, pendingListings: 0, complaints: 0 });
  const [messageTarget, setMessageTarget] = useState(null); // { userId, userName } pre-fill in Messages

  useEffect(() => {
    Promise.all([
      api.get('/admin/analytics'),
      api.get('/admin/complaints'),
    ]).then(([analytics, complaints]) => {
      setPendingCounts({
        pendingLandlords: analytics.data.pendingLandlords ?? 0,
        pendingListings:  analytics.data.pendingListings ?? 0,
        complaints: complaints.data.complaints?.filter(c => c.status === 'new').length ?? 0,
      });
    }).catch(() => setPendingCounts({ pendingLandlords: 0, pendingListings: 0, complaints: 0 }));
  }, [section]);

  function goMessages(target) {
    setMessageTarget(target);
    setSection('messages');
    setSidebarOpen(false);
  }

  function go(key) {
    setSection(key);
    setSidebarOpen(false);
  }

  function handleLogout() {
    logout();
    window.location.href = '/';
  }

  return (
    <div className="min-h-screen bg-gray-50 flex">
      {/* Desktop sidebar */}
      <aside className="hidden md:block w-64 fixed inset-y-0 left-0 bg-primary z-30">
        <AdminSidebar section={section} pendingCounts={pendingCounts} onNavigate={go} onLogout={handleLogout} />
      </aside>

      {/* Mobile sidebar overlay */}
      {sidebarOpen && (
        <div className="md:hidden fixed inset-0 z-40 flex">
          <div className="absolute inset-0 bg-black/50" onClick={() => setSidebarOpen(false)} />
          <aside className="relative w-64 flex flex-col bg-primary z-10">
            <AdminSidebar section={section} pendingCounts={pendingCounts} onNavigate={go} onLogout={handleLogout} />
          </aside>
        </div>
      )}

      {/* Page content */}
      <div className="flex-1 md:ml-64 flex flex-col min-h-screen">
        {/* Mobile top bar */}
        <header className="md:hidden sticky top-0 z-30 bg-white border-b border-gray-100 flex items-center gap-3 px-4 h-14 shadow-sm">
          <button onClick={() => setSidebarOpen(true)} className="p-2 -ml-2 rounded-lg hover:bg-gray-100 transition-colors">
            <svg className="w-5 h-5 text-gray-700" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
            </svg>
          </button>
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 bg-primary rounded-lg flex items-center justify-center">
              <span className="text-white text-xs font-bold">H</span>
            </div>
            <span className="font-bold text-gray-900 text-sm">Admin Console</span>
          </div>
          {(pendingCounts.pendingLandlords + pendingCounts.pendingListings) > 0 && (
            <span className="ml-auto bg-amber-400 text-amber-900 text-xs font-bold px-2 py-0.5 rounded-full">
              {pendingCounts.pendingLandlords + pendingCounts.pendingListings} pending
            </span>
          )}
        </header>

        <main className="flex-1 p-4 md:p-8">
          {section === 'dashboard'         && <DashboardSection />}
          {section === 'pending_landlords' && <PendingLandlordsSection onCountChange={n => setPendingCounts(p => ({ ...p, pendingLandlords: n }))} />}
          {section === 'pending_listings'  && <PendingListingsSection  onCountChange={n => setPendingCounts(p => ({ ...p, pendingListings: n }))} />}
          {section === 'all_landlords'     && <AllLandlordsSection />}
          {section === 'all_listings'      && <AllListingsSection />}
          {section === 'messages'    && <MessagesSection messageTarget={messageTarget} onClearTarget={() => setMessageTarget(null)} />}
          {section === 'complaints'   && <ComplaintsSection onMessageLandlord={goMessages} onCountChange={n => setPendingCounts(p => ({ ...p, complaints: n }))} />}
          {section === 'consent_logs' && <ConsentLogsSection />}
          {section === 'data_requests' && <DataRequestsSection />}
          {section === 'security'     && <SecuritySection />}
          {section === 'funnel'       && <FunnelSection />}
        </main>
      </div>
    </div>
  );
}

const EMPTY_ANALYTICS = {
  totalLandlords: 0, totalTenants: 0, totalActiveListings: 0,
  pendingLandlords: 0, pendingListings: 0,
  recentActivity: [],
  registrationChart: ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map(label => ({ label, landlords: 0, tenants: 0 })),
};

// ─── Dashboard ────────────────────────────────────────────────────────────────
function DashboardSection() {
  const [data, setData] = useState(null);

  useEffect(() => {
    setData(null);
    api.get('/admin/analytics')
      .then(({ data: d }) => setData(d))
      .catch(() => setData(EMPTY_ANALYTICS));
  }, []);

  if (!data) {
    return (
      <div className="space-y-4">
        {[1, 2, 3].map(i => <div key={i} className="h-28 bg-gray-100 animate-pulse rounded-2xl" />)}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-gray-900">Dashboard</h1>
        <p className="text-sm text-gray-400 mt-0.5">Platform overview</p>
      </div>

      {/* Stat cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4">
        <StatCard
          label="Active Landlords" value={data.totalLandlords}
          color="bg-primary/10 text-primary"
          icon={<svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z" /></svg>}
        />
        <StatCard
          label="Tenants" value={data.totalTenants}
          color="bg-secondary/10 text-secondary"
          icon={<svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" /></svg>}
        />
        <StatCard
          label="Active Listings" value={data.totalActiveListings}
          color="bg-blue-100 text-blue-600"
          icon={<svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" /></svg>}
        />
        <StatCard
          label="Pending Review" value={(data.pendingLandlords || 0) + (data.pendingListings || 0)}
          sub="landlords + listings"
          color="bg-amber-100 text-amber-600"
          icon={<svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" /></svg>}
        />
      </div>

      {/* Pending alerts */}
      {(data.pendingLandlords > 0 || data.pendingListings > 0) && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {data.pendingLandlords > 0 && (
            <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex items-center gap-3">
              <div className="w-9 h-9 bg-amber-100 rounded-xl flex items-center justify-center flex-shrink-0">
                <svg className="w-5 h-5 text-amber-600" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" /></svg>
              </div>
              <div>
                <p className="font-semibold text-amber-900 text-sm">{data.pendingLandlords} landlord{data.pendingLandlords !== 1 ? 's' : ''} pending review</p>
                <p className="text-amber-700 text-xs">Awaiting identity verification</p>
              </div>
            </div>
          )}
          {data.pendingListings > 0 && (
            <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex items-center gap-3">
              <div className="w-9 h-9 bg-amber-100 rounded-xl flex items-center justify-center flex-shrink-0">
                <svg className="w-5 h-5 text-amber-600" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" /></svg>
              </div>
              <div>
                <p className="font-semibold text-amber-900 text-sm">{data.pendingListings} listing{data.pendingListings !== 1 ? 's' : ''} pending review</p>
                <p className="text-amber-700 text-xs">Awaiting property approval</p>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Charts */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Registrations stacked bar */}
        <div className="bg-white rounded-2xl p-5 border border-gray-100 shadow-sm">
          <p className="text-sm font-semibold text-gray-700 mb-0.5">New Registrations (7d)</p>
          <p className="text-xs text-gray-400 mb-4">Landlords + Tenants</p>
          {data.registrationChart && (() => {
            const maxVal = Math.max(...data.registrationChart.map(d => (d.landlords || 0) + (d.tenants || 0)), 1);
            return (
              <div className="flex items-end gap-1.5 h-20">
                {data.registrationChart.map((d, i) => {
                  const total = (d.landlords || 0) + (d.tenants || 0);
                  return (
                    <div key={i} className="flex-1 flex flex-col items-center gap-1 min-w-0">
                      <div
                        className="w-full flex flex-col rounded-t overflow-hidden"
                        style={{ height: `${Math.max((total / maxVal) * 72, total ? 4 : 0)}px` }}
                      >
                        <div style={{ flex: d.landlords || 0, backgroundColor: '#41271b', minHeight: d.landlords > 0 ? 2 : 0 }} />
                        <div style={{ flex: d.tenants || 0, backgroundColor: '#975536', minHeight: d.tenants > 0 ? 2 : 0 }} />
                      </div>
                      <span className="text-[9px] text-gray-400">{d.label}</span>
                    </div>
                  );
                })}
              </div>
            );
          })()}
          <div className="flex gap-4 mt-3">
            <span className="flex items-center gap-1.5 text-xs text-gray-500">
              <span className="w-2.5 h-2.5 rounded-sm inline-block" style={{ backgroundColor: '#41271b' }} />Landlords
            </span>
            <span className="flex items-center gap-1.5 text-xs text-gray-500">
              <span className="w-2.5 h-2.5 rounded-sm inline-block" style={{ backgroundColor: '#975536' }} />Tenants
            </span>
          </div>
        </div>

      </div>

      {/* Activity feed */}
      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-gray-50">
          <p className="font-semibold text-gray-900 text-sm">Recent Activity</p>
        </div>
        {data.recentActivity.length === 0
          ? <p className="px-5 py-8 text-center text-gray-400 text-sm">No recent activity</p>
          : (
            <div className="divide-y divide-gray-50">
              {data.recentActivity.map((ev, i) => {
                const iconProps = {
                  landlord_register: { bg: 'bg-primary/10', color: 'text-primary', d: 'M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z' },
                  listing_active:    { bg: 'bg-blue-100',   color: 'text-blue-500', d: 'M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6' },
                  tenant_register:   { bg: 'bg-secondary/10', color: 'text-secondary', d: 'M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z' },
                  message:           { bg: 'bg-gray-100',   color: 'text-gray-400', d: 'M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z' },
                }[ev.type] || { bg: 'bg-gray-100', color: 'text-gray-400', d: 'M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z' };
                return (
                  <div key={i} className="px-5 py-3 flex items-center gap-3">
                    <div className={`w-8 h-8 rounded-xl flex items-center justify-center flex-shrink-0 ${iconProps.bg}`}>
                      <svg className={`w-4 h-4 ${iconProps.color}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d={iconProps.d} />
                      </svg>
                    </div>
                    <p className="text-sm text-gray-700 flex-1">{ev.text}</p>
                    <p className="text-xs text-gray-400 flex-shrink-0">{timeAgo(ev.time)}</p>
                  </div>
                );
              })}
            </div>
          )
        }
      </div>
    </div>
  );
}

// ─── Pending Landlords ────────────────────────────────────────────────────────
function PendingLandlordsSection({ onCountChange }) {
  const [landlords, setLandlords] = useState([]);
  const [noIdLandlords, setNoIdLandlords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [lightbox, setLightbox] = useState(null);
  const [rejectTarget, setRejectTarget] = useState(null);
  const [acting, setActing] = useState(null);

  useEffect(() => {
    setError(false);
    api.get('/admin/landlords/pending')
      .then(({ data }) => {
        setLandlords(data.landlords ?? []);
        setNoIdLandlords(data.noIdLandlords ?? []);
        onCountChange?.(data.landlords?.length ?? 0);
      })
      .catch(() => { setError(true); onCountChange?.(0); })
      .finally(() => setLoading(false));
  }, []);

  async function act(id, action, reason = '') {
    setActing(id);
    try {
      await api.patch(`/admin/landlords/${id}/verify`, { action, reason });
      toast.success(`Landlord ${action}d`);
      setLandlords(prev => { const u = prev.filter(l => l.id !== id); onCountChange?.(u.length); return u; });
      setRejectTarget(null);
    } catch (err) { toast.error('Action failed: ' + (err.response?.data?.error || err.message || 'unknown')); }
    finally { setActing(null); }
  }

  return (
    <div className="space-y-5">
      {lightbox && <DocLightbox url={lightbox} onClose={() => setLightbox(null)} />}
      {rejectTarget && (
        <RejectModal title="Reject Landlord" variant="landlord" onConfirm={r => act(rejectTarget, 'reject', r)} onCancel={() => setRejectTarget(null)} />
      )}
      <div>
        <h1 className="text-xl font-bold text-gray-900">Pending Landlords</h1>
        <p className="text-sm text-gray-400 mt-0.5">{loading ? '…' : landlords.length} awaiting identity verification</p>
      </div>
      {loading
        ? <div className="space-y-3">{[1,2].map(i => <div key={i} className="h-44 bg-gray-100 animate-pulse rounded-2xl" />)}</div>
        : error
          ? (
            <div className="text-center py-16 bg-white rounded-2xl border border-red-100">
              <div className="w-12 h-12 bg-red-100 rounded-2xl flex items-center justify-center mx-auto mb-3">
                <svg className="w-6 h-6 text-red-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                </svg>
              </div>
              <p className="text-red-500 font-medium text-sm">Failed to load pending landlords</p>
              <p className="text-gray-400 text-xs mt-1">Check the network tab or server logs for details.</p>
            </div>
          )
          : landlords.length === 0 && noIdLandlords.length === 0
            ? <Empty text="All landlords verified — inbox clear!" />
            : (
            <div className="space-y-4">
              {landlords.map(l => (
                <div key={l.id} className="bg-white rounded-2xl p-6 border border-gray-100 shadow-sm">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                    <div className="flex items-start gap-4">
                      {(() => { const [bg, text] = avatarColor(l.name); return (
                        <div className={`w-12 h-12 ${bg} rounded-2xl flex items-center justify-center flex-shrink-0`}>
                          <span className={`${text} font-bold text-lg`}>{l.name?.[0]?.toUpperCase()}</span>
                        </div>
                      ); })()}
                      <div>
                        <p className="font-semibold text-gray-900">{l.name}</p>
                        <p className="text-gray-500 text-sm">{l.email}</p>
                        {l.phone && <p className="text-gray-500 text-sm">{l.phone}</p>}
                        {l.accountCode && (
                          <p className="text-xs text-primary/70 font-mono font-semibold mt-0.5">{l.accountCode}</p>
                        )}
                        <p className="text-gray-400 text-xs mt-1">
                          Registered {new Date(l.createdAt).toLocaleDateString('en-PG', { day: 'numeric', month: 'short', year: 'numeric' })}
                        </p>
                      </div>
                    </div>
                    <div className="flex gap-2 flex-shrink-0">
                      <button
                        onClick={() => act(l.id, 'approve')}
                        disabled={acting === l.id}
                        className="bg-green-500 text-white text-sm px-4 py-2 rounded-xl hover:bg-green-600 transition-colors font-medium disabled:opacity-50"
                      >
                        {acting === l.id ? '…' : 'Approve'}
                      </button>
                      <button
                        onClick={() => setRejectTarget(l.id)}
                        disabled={acting === l.id}
                        className="bg-red-100 text-red-600 text-sm px-4 py-2 rounded-xl hover:bg-red-200 transition-colors font-medium"
                      >
                        Reject
                      </button>
                    </div>
                  </div>

                  {l.landlordIdDocuments?.length > 0 && (
                    <div className="mt-4 pt-4 border-t border-gray-50">
                      <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-2.5">ID Documents</p>
                      <div className="flex flex-wrap gap-2">
                        {l.landlordIdDocuments.map(d => {
                          const isImg = /\.(jpg|jpeg|png|webp)$/i.test(d.filePath) || d.filePath.includes('/image/upload/');
                          return (
                            <button
                              key={d.id}
                              onClick={() => setLightbox(d.filePath)}
                              className="flex items-center gap-1.5 text-xs bg-secondary/10 text-secondary hover:bg-secondary/20 px-3 py-2 rounded-xl transition-colors font-medium"
                            >
                              {isImg
                                ? <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" /></svg>
                                : <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" /></svg>
                              }
                              {d.docType.replace(/_/g, ' ')}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )
      }

      {/* Registered but no ID uploaded yet — informational only, not counted in badge */}
      {!loading && !error && noIdLandlords.length > 0 && (
        <div className="mt-6">
          <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-3">
            Registered — no ID uploaded yet ({noIdLandlords.length})
          </p>
          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm divide-y divide-gray-50">
            {noIdLandlords.map(l => (
              <div key={l.id} className="flex items-center gap-3 px-5 py-3.5">
                {(() => { const [bg, text] = avatarColor(l.name); return (
                  <div className={`w-9 h-9 ${bg} rounded-xl flex items-center justify-center flex-shrink-0`}>
                    <span className={`${text} font-bold text-sm`}>{l.name?.[0]?.toUpperCase()}</span>
                  </div>
                ); })()}
                <div className="flex-1 min-w-0">
                  <p className="font-medium text-gray-900 text-sm truncate">{l.name}</p>
                  <p className="text-gray-400 text-xs truncate">{l.email}</p>
                </div>
                <div className="flex-shrink-0 text-right">
                  <span className="text-xs bg-gray-100 text-gray-500 px-2.5 py-1 rounded-full">No ID</span>
                  <p className="text-[11px] text-gray-400 mt-0.5">
                    {new Date(l.createdAt).toLocaleDateString('en-PG', { day: 'numeric', month: 'short' })}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Pending Listings ─────────────────────────────────────────────────────────
function PendingListingsSection({ onCountChange }) {
  const [properties, setProperties] = useState([]);
  const [loading, setLoading] = useState(true);
  const [lightbox, setLightbox] = useState(null);
  const [rejectTarget, setRejectTarget] = useState(null);
  const [acting, setActing] = useState(null);
  const [openMapId, setOpenMapId] = useState(null);

  useEffect(() => {
    api.get('/admin/properties/pending')
      .then(({ data }) => { setProperties(data.properties); onCountChange?.(data.properties.length); })
      .catch(() => { setProperties([]); onCountChange?.(0); })
      .finally(() => setLoading(false));
  }, []);

  async function act(id, action, reason = '') {
    setActing(id);
    try {
      await api.patch(`/admin/properties/${id}/review`, { action, reason });
      toast.success(`Listing ${action}d`);
      setProperties(prev => { const u = prev.filter(p => p.id !== id); onCountChange?.(u.length); return u; });
      setRejectTarget(null);
    } catch (err) { toast.error('Action failed: ' + (err.response?.data?.error || err.message || 'unknown')); }
    finally { setActing(null); }
  }

  return (
    <div className="space-y-5">
      {lightbox && <DocLightbox url={lightbox} onClose={() => setLightbox(null)} />}
      {rejectTarget && (
        <RejectModal title="Reject Listing" variant="listing" onConfirm={r => act(rejectTarget, 'reject', r)} onCancel={() => setRejectTarget(null)} />
      )}
      <div>
        <h1 className="text-xl font-bold text-gray-900">Pending Listings</h1>
        <p className="text-sm text-gray-400 mt-0.5">{loading ? '…' : properties.length} awaiting approval</p>
      </div>
      {loading
        ? <div className="space-y-3">{[1,2].map(i => <div key={i} className="h-56 bg-gray-100 animate-pulse rounded-2xl" />)}</div>
        : properties.length === 0
          ? <Empty text="No pending listings — inbox clear!" />
          : (
            <div className="space-y-4">
              {properties.map(p => (
                <div key={p.id} className="bg-white rounded-2xl p-6 border border-gray-100 shadow-sm">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 mb-4">
                    <div>
                      <div className="flex items-center gap-2 mb-1.5 flex-wrap">
                        <span className={`text-xs font-semibold px-2.5 py-0.5 rounded-full ${p.listingType === 'rent' ? 'bg-primary/10 text-primary' : 'bg-secondary/10 text-secondary'}`}>
                          For Rent
                        </span>
                        <span className="text-xs text-gray-400 capitalize">{p.propertyType}</span>
                      </div>
                      <p className="font-semibold text-gray-900">{p.title}</p>
                      <p className="text-gray-500 text-sm mt-0.5">
                        {[p.locationGeneral, priceLabel(p.price, p.listingType, p.rentFrequency), p.bedrooms && `${p.bedrooms}bd`, p.bathrooms && `${p.bathrooms}ba`].filter(Boolean).join(' · ')}
                      </p>
                      <p className="text-gray-400 text-xs mt-1">By {p.landlord?.name} ({p.landlord?.email})</p>
                    </div>
                    <div className="flex gap-2 flex-shrink-0">
                      <button
                        onClick={() => act(p.id, 'approve')}
                        disabled={acting === p.id}
                        className="bg-green-500 text-white text-sm px-4 py-2 rounded-xl hover:bg-green-600 transition-colors font-medium disabled:opacity-50"
                      >
                        {acting === p.id ? '…' : 'Approve'}
                      </button>
                      <button
                        onClick={() => setRejectTarget(p.id)}
                        disabled={acting === p.id}
                        className="bg-red-100 text-red-600 text-sm px-4 py-2 rounded-xl hover:bg-red-200 transition-colors font-medium"
                      >
                        Reject
                      </button>
                    </div>
                  </div>

                  {p.photos?.length > 0 && (
                    <div className="flex gap-2 flex-wrap mb-3">
                      {p.photos.map(ph => (
                        <button key={ph.id} onClick={() => setLightbox(ph.filePath)} className="flex-shrink-0">
                          <img src={ph.filePath} className="w-20 h-14 object-cover rounded-xl border border-gray-100 hover:opacity-90 transition-opacity" alt="" />
                        </button>
                      ))}
                    </div>
                  )}

                  {p.titleDocuments?.length > 0 && (
                    <div className="mb-3">
                      <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-2">Ownership Docs</p>
                      <div className="flex flex-wrap gap-2">
                        {p.titleDocuments.map(d => (
                          <button
                            key={d.id}
                            onClick={() => setLightbox(d.filePath)}
                            className="flex items-center gap-1.5 text-xs bg-secondary/10 text-secondary hover:bg-secondary/20 px-3 py-1.5 rounded-xl transition-colors font-medium"
                          >
                            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" /></svg>
                            {d.docType}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Description */}
                  {p.description && (
                    <div className="mb-3">
                      <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-1">Description</p>
                      <p className="text-sm text-gray-600 leading-relaxed">{p.description}</p>
                    </div>
                  )}

                  {/* Exact address + collapsible map */}
                  {(p.locationExact || p.locationLat) && (
                    <div className="mb-3">
                      <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-1">Exact Address</p>
                      <div className="flex items-start justify-between gap-3">
                        <p className="text-sm text-gray-600">📍 {p.locationExact || `${p.locationLat}, ${p.locationLng}`}</p>
                        <button
                          onClick={() => setOpenMapId(openMapId === p.id ? null : p.id)}
                          className="flex-shrink-0 flex items-center gap-1.5 text-xs font-medium text-primary bg-primary/10 hover:bg-primary/20 px-3 py-1.5 rounded-xl transition-colors"
                        >
                          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
                          </svg>
                          {openMapId === p.id ? 'Hide Map' : 'View on Map'}
                        </button>
                      </div>
                      {/* Collapsible map */}
                      <div
                        style={{
                          maxHeight: openMapId === p.id ? '300px' : '0px',
                          overflow: 'hidden',
                          transition: 'max-height 0.35s ease',
                        }}
                      >
                        {openMapId === p.id && (() => {
                          const hasCoords = p.locationLat != null && p.locationLng != null;
                          const mapSrc = hasCoords
                            ? `https://maps.google.com/maps?q=${p.locationLat},${p.locationLng}&t=k&output=embed`
                            : p.locationExact
                              ? `https://maps.google.com/maps?q=${encodeURIComponent(p.locationExact)}&t=k&output=embed`
                              : null;
                          const mapsHref = hasCoords
                            ? `https://www.google.com/maps/search/?api=1&query=${p.locationLat},${p.locationLng}`
                            : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(p.locationExact || '')}`;
                          return (
                            <div className="mt-2.5 rounded-xl overflow-hidden border border-gray-200">
                              {mapSrc ? (
                                <>
                                  <iframe
                                    title="Property location"
                                    src={mapSrc}
                                    width="100%"
                                    height="280"
                                    style={{ display: 'block', border: 'none' }}
                                    loading="lazy"
                                    referrerPolicy="no-referrer-when-downgrade"
                                    allowFullScreen
                                  />
                                  <div className="flex justify-end px-3 py-2 bg-gray-50 border-t border-gray-200">
                                    <a
                                      href={mapsHref}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="flex items-center gap-1 text-xs text-primary font-medium hover:underline"
                                    >
                                      Open in Google Maps
                                      <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
                                      </svg>
                                    </a>
                                  </div>
                                </>
                              ) : (
                                <div className="flex items-center justify-center h-16 text-gray-400 text-sm bg-gray-50">
                                  Location not available
                                </div>
                              )}
                            </div>
                          );
                        })()}
                      </div>
                    </div>
                  )}

                  {/* Property-type metadata */}
                  {p.metadata && Object.keys(p.metadata).length > 0 && (
                    <div className="mb-3">
                      <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-2">Property Details</p>
                      <div className="flex flex-wrap gap-2">
                        {Object.entries(p.metadata).map(([k, v]) => v != null && v !== '' && (
                          <span key={k} className="text-xs bg-primary/5 text-primary px-2.5 py-1 rounded-full">
                            {k.replace(/([A-Z])/g, ' $1').replace(/^./, s => s.toUpperCase())}: {String(v)}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {p.amenities?.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {p.amenities.map(a => (
                        <span key={a.id} className="text-xs bg-gray-100 text-gray-500 px-2.5 py-1 rounded-full">{a.amenityName}</span>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )
      }
    </div>
  );
}

// ─── All Landlords ────────────────────────────────────────────────────────────
const STAGE_LABELS = {
  no_id:       'No ID',
  under_review:'Under Review',
  rejected:    'Rejected',
  id_needed:   'ID Needed',
  no_listing:  'No Listing',
  live:        'Live',
  suspended:   'Suspended',
};

function AllLandlordsSection() {
  const [landlords, setLandlords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [stageFilter, setStageFilter] = useState('all');
  const [acting, setActing] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(null);
  const [expandedId, setExpandedId] = useState(null);
  const [lightbox, setLightbox] = useState(null);
  const [revokeTarget, setRevokeTarget] = useState(null); // { id, name }

  useEffect(() => {
    api.get('/admin/landlords')
      .then(({ data }) => setLandlords(data.landlords))
      .catch(() => setLandlords([]))
      .finally(() => setLoading(false));
  }, []);

  async function suspend(id) {
    setActing(id + '_s');
    try {
      const { data } = await api.patch(`/admin/landlords/${id}/suspend`);
      setLandlords(prev => prev.map(l => l.id === id ? { ...l, status: data.status } : l));
      toast.success(data.status === 'suspended' ? 'Landlord suspended' : 'Landlord reactivated');
    } catch (err) { toast.error('Action failed: ' + (err.response?.data?.error || err.message || 'unknown')); }
    finally { setActing(null); }
  }

  async function remove(id) {
    setActing(id + '_d');
    try {
      await api.delete(`/admin/landlords/${id}`);
      setLandlords(prev => prev.filter(l => l.id !== id));
      toast.success('Landlord deleted');
      setConfirmDelete(null);
    } catch { toast.error('Delete failed'); }
    finally { setActing(null); }
  }

  async function revoke(id, reason, pauseListings) {
    setActing(id + '_r');
    try {
      const { data } = await api.patch(`/admin/landlords/${id}/revoke`, { reason, pauseListings });
      setLandlords(prev => prev.map(l => l.id === id
        ? { ...l, status: data.status, revocationReason: reason }
        : l
      ));
      toast.success(pauseListings && data.pausedCount > 0
        ? `Verification revoked — ${data.pausedCount} listing${data.pausedCount !== 1 ? 's' : ''} paused`
        : 'Verification revoked'
      );
      setRevokeTarget(null);
    } catch (err) {
      const msg = err.response?.data?.error || err.message || 'unknown';
      toast.error('Revoke failed: ' + msg);
      console.error('[revoke]', err.response?.data || err);
    }
    finally { setActing(null); }
  }

  const filtered = landlords.filter(l => {
    if (search && !l.name?.toLowerCase().includes(search.toLowerCase()) && !l.email?.toLowerCase().includes(search.toLowerCase())) return false;
    if (stageFilter !== 'all' && l.onboardingStage !== stageFilter) return false;
    return true;
  });

  return (
    <div className="space-y-5">
      {lightbox && <DocLightbox url={lightbox} onClose={() => setLightbox(null)} />}
      {revokeTarget && (
        <RevokeModal
          landlordName={revokeTarget.name}
          onConfirm={(reason, pauseListings) => revoke(revokeTarget.id, reason, pauseListings)}
          onCancel={() => setRevokeTarget(null)}
        />
      )}
      {confirmDelete && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl p-6 w-full max-w-sm shadow-2xl">
            <h3 className="font-bold text-gray-900 mb-2">Delete Landlord?</h3>
            <p className="text-sm text-gray-500 mb-4">This permanently deletes the landlord and all their listings and messages. This cannot be undone.</p>
            <div className="flex gap-3">
              <button
                className="flex-1 bg-red-500 text-white py-2.5 rounded-xl font-semibold hover:bg-red-600 text-sm disabled:opacity-50"
                onClick={() => remove(confirmDelete)}
                disabled={acting === confirmDelete + '_d'}
              >
                {acting === confirmDelete + '_d' ? '…' : 'Delete'}
              </button>
              <button className="flex-1 btn-outline text-sm" onClick={() => setConfirmDelete(null)}>Cancel</button>
            </div>
          </div>
        </div>
      )}

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-gray-900">All Landlords</h1>
          <p className="text-sm text-gray-400 mt-0.5">{landlords.length} registered</p>
        </div>
        <div className="relative">
          <svg className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" /></svg>
          <input className="input pl-9 pr-4 py-2.5 text-sm w-full sm:w-64" placeholder="Search name or email…" value={search} onChange={e => setSearch(e.target.value)} />
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        {['all', ...Object.keys(STAGE_LABELS)].map(s => (
          <button
            key={s}
            onClick={() => setStageFilter(s)}
            className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors ${
              stageFilter === s
                ? 'bg-primary text-white border-primary'
                : 'bg-white text-gray-600 border-gray-200 hover:border-primary/40'
            }`}
          >
            {s === 'all' ? 'All' : STAGE_LABELS[s]}
          </button>
        ))}
      </div>

      {loading
        ? <div className="space-y-2">{[1,2,3,4].map(i => <div key={i} className="h-16 bg-gray-100 animate-pulse rounded-2xl" />)}</div>
        : filtered.length === 0
          ? <Empty text={search ? 'No landlords match your search' : 'No landlords yet'} />
          : (
            <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
              <div>
                {filtered.map(l => (
                  <div key={l.id} className="border-b border-gray-50 last:border-0">
                    <div className="flex items-center justify-between gap-3 px-5 py-4">
                      <div className="flex items-center gap-3 min-w-0">
                        {(() => { const [bg, text] = avatarColor(l.name); return (
                          <div className={`w-9 h-9 ${bg} rounded-xl flex items-center justify-center flex-shrink-0`}>
                            <span className={`${text} font-bold text-sm`}>{l.name?.[0]?.toUpperCase()}</span>
                          </div>
                        ); })()}
                        <div className="min-w-0">
                          <p className="font-medium text-gray-900 text-sm truncate">{l.name}</p>
                          <p className="text-gray-400 text-xs truncate">{l.email}</p>
                          <div className="flex items-center gap-2 mt-0.5">
                            <p className="text-gray-400 text-xs">{l.properties?.length || 0} listing{l.properties?.length !== 1 ? 's' : ''}</p>
                            {l.accountCode && <span className="text-xs text-primary/60 font-mono font-semibold">{l.accountCode}</span>}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 flex-shrink-0">
                        <StatusBadge status={l.status} />
                        {l.onboardingStage && STAGE_LABELS[l.onboardingStage] && (
                          <span className="text-[11px] font-medium text-gray-500 bg-gray-100 px-2 py-0.5 rounded-full whitespace-nowrap">
                            {STAGE_LABELS[l.onboardingStage]}
                          </span>
                        )}
                        {(l.landlordIdDocuments?.length > 0 || l.verificationLogs?.length > 0 || l.revocationReason) && (
                          <button
                            onClick={() => setExpandedId(expandedId === l.id ? null : l.id)}
                            className="text-xs px-3 py-1.5 rounded-lg border border-secondary/30 text-secondary hover:bg-secondary/5 transition-colors font-medium"
                          >
                            Details {expandedId === l.id ? '▲' : '▼'}
                          </button>
                        )}
                        {l.status === 'active' && (
                          <button
                            onClick={() => setRevokeTarget({ id: l.id, name: l.name })}
                            disabled={acting === l.id + '_r'}
                            className="text-xs px-3 py-1.5 rounded-lg border border-orange-200 text-orange-600 hover:bg-orange-50 transition-colors font-medium"
                          >
                            {acting === l.id + '_r' ? '…' : 'Revoke'}
                          </button>
                        )}
                        <button
                          onClick={() => suspend(l.id)}
                          disabled={acting === l.id + '_s'}
                          className={`text-xs px-3 py-1.5 rounded-lg border font-medium transition-colors ${
                            l.status === 'suspended'
                              ? 'border-green-200 text-green-600 hover:bg-green-50'
                              : 'border-amber-200 text-amber-600 hover:bg-amber-50'
                          }`}
                        >
                          {acting === l.id + '_s' ? '…' : l.status === 'suspended' ? 'Reactivate' : 'Suspend'}
                        </button>
                        <button
                          onClick={() => setConfirmDelete(l.id)}
                          className="text-xs px-3 py-1.5 rounded-lg border border-red-100 text-red-500 hover:bg-red-50 transition-colors"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                    {expandedId === l.id && (
                      <div className="px-5 pb-4 pt-0 space-y-4">
                        {/* Revocation reason */}
                        {l.status === 'id_needed' && l.revocationReason && (
                          <div className="bg-orange-50 border border-orange-200 rounded-xl p-3">
                            <p className="text-xs font-semibold text-orange-700 mb-0.5">Revocation reason (shown to landlord)</p>
                            <p className="text-sm text-orange-800">{l.revocationReason}</p>
                          </div>
                        )}

                        {/* ID Documents */}
                        {l.landlordIdDocuments?.length > 0 && (
                          <div>
                            <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-2">ID Documents</p>
                            <div className="flex flex-wrap gap-2">
                              {l.landlordIdDocuments.map(d => {
                                const isImg = /\.(jpg|jpeg|png|webp)$/i.test(d.filePath) || d.filePath.includes('/image/upload/');
                                return (
                                  <button
                                    key={d.id}
                                    onClick={() => setLightbox(d.filePath)}
                                    className="flex items-center gap-1.5 text-xs bg-secondary/10 text-secondary hover:bg-secondary/20 px-3 py-2 rounded-xl transition-colors font-medium"
                                  >
                                    {isImg
                                      ? <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" /></svg>
                                      : <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" /></svg>
                                    }
                                    {d.docType.replace(/_/g, ' ')}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        )}

                        {/* Verification history */}
                        {l.verificationLogs?.length > 0 && (
                          <div>
                            <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-2">Verification history</p>
                            <div className="space-y-1.5">
                              {l.verificationLogs.map(log => {
                                const colorMap = {
                                  approved: 'text-green-600',
                                  rejected: 'text-red-500',
                                  revoked:  'text-orange-600',
                                  submitted: 'text-blue-500',
                                };
                                return (
                                  <div key={log.id} className="flex items-start gap-2 text-xs">
                                    <span className={`font-semibold capitalize flex-shrink-0 ${colorMap[log.action] || 'text-gray-500'}`}>
                                      {log.action}
                                    </span>
                                    {log.reason && <span className="text-gray-500 truncate">{log.reason}</span>}
                                    <span className="text-gray-400 flex-shrink-0 ml-auto">{timeAgo(log.createdAt)}</span>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )
      }
    </div>
  );
}

// ─── All Listings ─────────────────────────────────────────────────────────────
function AllListingsSection() {
  const [properties, setProperties] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [acting, setActing] = useState(null);
  const [rejectTarget, setRejectTarget] = useState(null);

  useEffect(() => {
    api.get('/admin/properties')
      .then(({ data }) => setProperties(data.properties))
      .catch(() => setProperties([]))
      .finally(() => setLoading(false));
  }, []);

  async function reviewProp(id, action, reason = '') {
    setActing(id + '_' + action);
    try {
      const { data } = await api.patch(`/admin/properties/${id}/review`, { action, reason });
      setProperties(prev => prev.map(p => p.id === id ? { ...p, status: data.property.status } : p));
      toast.success(`Listing ${action}d`);
      setRejectTarget(null);
    } catch (err) { toast.error('Action failed: ' + (err.response?.data?.error || err.message || 'unknown')); }
    finally { setActing(null); }
  }

  async function deleteProp(id) {
    if (!window.confirm('Delete this listing permanently?')) return;
    setActing(id + '_delete');
    try {
      await api.delete(`/properties/${id}`);
      setProperties(prev => prev.filter(p => p.id !== id));
      toast.success('Listing deleted');
    } catch { toast.error('Delete failed'); }
    finally { setActing(null); }
  }

  const filtered = properties.filter(p => {
    const q = search.toLowerCase();
    const matchSearch = !search || p.title?.toLowerCase().includes(q) || p.landlord?.name?.toLowerCase().includes(q);
    const matchStatus = statusFilter === 'all' || p.status === statusFilter;
    return matchSearch && matchStatus;
  });

  return (
    <div className="space-y-5">
      {rejectTarget && (
        <RejectModal title="Reject Listing" variant="listing" onConfirm={r => reviewProp(rejectTarget, 'reject', r)} onCancel={() => setRejectTarget(null)} />
      )}

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-gray-900">All Listings</h1>
          <p className="text-sm text-gray-400 mt-0.5">{properties.length} total</p>
        </div>
        <div className="flex gap-2">
          <div className="relative">
            <svg className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" /></svg>
            <input className="input pl-9 pr-4 py-2.5 text-sm w-full sm:w-44" placeholder="Search…" value={search} onChange={e => setSearch(e.target.value)} />
          </div>
          <select className="input py-2.5 text-sm" value={statusFilter} onChange={e => setStatusFilter(e.target.value)}>
            <option value="all">All</option>
            <option value="active">Active</option>
            <option value="pending">Pending</option>
            <option value="rejected">Rejected</option>
          </select>
        </div>
      </div>

      {loading
        ? <div className="space-y-2">{[1,2,3].map(i => <div key={i} className="h-16 bg-gray-100 animate-pulse rounded-2xl" />)}</div>
        : filtered.length === 0
          ? <Empty text="No listings match your filters" />
          : (
            <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
              <div className="divide-y divide-gray-50">
                {filtered.map(p => (
                  <div key={p.id} className="flex items-center gap-3 px-5 py-3.5">
                    {p.photos?.[0]
                      ? <img src={p.photos[0].filePath} className="w-12 h-9 object-cover rounded-xl flex-shrink-0" alt="" />
                      : <div className="w-12 h-9 bg-gray-100 rounded-xl flex-shrink-0 flex items-center justify-center"><svg className="w-4 h-4 text-gray-300" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" /></svg></div>
                    }
                    <div className="flex-1 min-w-0">
                      <p className="font-medium text-gray-900 text-sm truncate">{p.title}</p>
                      <p className="text-gray-400 text-xs truncate">{p.locationGeneral} · By {p.landlord?.name}</p>
                      <div className="flex items-center gap-3 mt-0.5 text-[11px] text-gray-400">
                        <span className="flex items-center gap-0.5">
                          <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" /></svg>
                          {p.stats?.viewsAllTime ?? 0}
                        </span>
                        <span className="flex items-center gap-0.5">
                          <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" /></svg>
                          {p.stats?.messageCount ?? 0}
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 flex-shrink-0">
                      <StatusBadge status={p.status} />
                      {p.status === 'pending' && (
                        <>
                          <button onClick={() => reviewProp(p.id, 'approve')} disabled={!!acting} className="text-xs px-2.5 py-1 rounded-lg bg-green-100 text-green-700 hover:bg-green-200 transition-colors font-medium">Approve</button>
                          <button onClick={() => setRejectTarget(p.id)} className="text-xs px-2.5 py-1 rounded-lg bg-red-100 text-red-600 hover:bg-red-200 transition-colors font-medium">Reject</button>
                        </>
                      )}
                      <button onClick={() => deleteProp(p.id)} disabled={acting === p.id + '_delete'} className="text-xs px-2.5 py-1 rounded-lg border border-red-100 text-red-500 hover:bg-red-50 transition-colors">
                        {acting === p.id + '_delete' ? '…' : 'Delete'}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )
      }
    </div>
  );
}


// ─── Messages ─────────────────────────────────────────────────────────────────
function MessagesSection({ messageTarget, onClearTarget }) {
  const [tab, setTab] = useState(messageTarget ? 'announcements' : 'threads');

  // Switch to announcements tab if a target was pre-set from Complaints
  useEffect(() => {
    if (messageTarget) setTab('announcements');
  }, [messageTarget]);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-gray-900">Messages</h1>
        <p className="text-sm text-gray-400 mt-0.5">Platform conversations and announcements</p>
      </div>

      <div className="flex gap-1 bg-gray-100 p-1 rounded-xl w-fit">
        {['threads', 'announcements'].map(t => (
          <button
            key={t}
            onClick={() => { setTab(t); if (t !== 'announcements') onClearTarget?.(); }}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors capitalize ${tab === t ? 'bg-white text-primary shadow-sm' : 'text-gray-500 hover:text-primary'}`}
          >
            {t}
          </button>
        ))}
      </div>

      {tab === 'threads' && <MessageThreadsTab />}
      {tab === 'announcements' && <AnnouncementsTab messageTarget={messageTarget} onClearTarget={onClearTarget} />}
    </div>
  );
}

function MessageThreadsTab() {
  const { user } = useAuth();
  const [threads, setThreads] = useState([]);
  const [loading, setLoading] = useState(true);
  const [openThread, setOpenThread] = useState(null); // thread object
  const [messages, setMessages] = useState([]);
  const [msgLoading, setMsgLoading] = useState(false);
  const [replyText, setReplyText] = useState('');
  const [sending, setSending] = useState(false);

  useEffect(() => {
    api.get('/admin/messages')
      .then(({ data }) => setThreads(data.threads))
      .catch(() => setThreads([]))
      .finally(() => setLoading(false));
  }, []);

  async function openConversation(thread) {
    setOpenThread(thread);
    setMessages([]);
    setMsgLoading(true);
    try {
      const otherId = thread.participantIds.find(id => id !== user.id);
      let data;
      if (thread.isDirect) {
        ({ data } = await api.get(`/messages/direct/${otherId}`));
      } else {
        ({ data } = await api.get(`/messages/${thread.propertyId}/${otherId}`));
      }
      setMessages(data.messages || []);
    } catch { /* silent */ } finally {
      setMsgLoading(false);
    }
  }

  async function sendReply(e) {
    e?.preventDefault();
    if (!replyText.trim() || !openThread) return;
    setSending(true);
    const content = replyText.trim();
    setReplyText('');
    const otherId = openThread.participantIds.find(id => id !== user.id);
    try {
      const { data } = await api.post(`/messages/direct/${otherId}`, { content });
      setMessages(prev => [...prev, data.message]);
      // Refresh thread list to update lastMessage
      api.get('/admin/messages').then(({ data }) => setThreads(data.threads)).catch(() => {});
    } catch {
      toast.error('Failed to send');
      setReplyText(content);
    } finally {
      setSending(false);
    }
  }

  if (loading) return <div className="space-y-2">{[1,2,3].map(i => <div key={i} className="h-16 bg-gray-100 animate-pulse rounded-2xl" />)}</div>;

  // Conversation view
  if (openThread) {
    const otherName = openThread.participants.find(n => n !== 'HausFindrr Admin') || openThread.participants[0];
    return (
      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden flex flex-col" style={{ minHeight: 480 }}>
        {/* Header */}
        <div className="flex items-center gap-3 px-5 py-3.5 border-b border-gray-100">
          <button
            onClick={() => { setOpenThread(null); setMessages([]); }}
            className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-gray-100 transition-colors -ml-1 flex-shrink-0"
          >
            <svg className="w-4 h-4 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
            </svg>
          </button>
          <div className="flex-1 min-w-0">
            <p className="font-semibold text-gray-900 text-sm">{otherName}</p>
            {openThread.property?.title && (
              <p className="text-xs text-gray-400 truncate">{openThread.property.title}</p>
            )}
          </div>
        </div>

        {/* Messages */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3" style={{ maxHeight: 380 }}>
          {msgLoading ? (
            <div className="flex justify-center pt-8">
              <div className="w-6 h-6 border-2 border-primary border-t-transparent rounded-full animate-spin" />
            </div>
          ) : messages.length === 0 ? (
            <p className="text-center text-gray-400 text-sm pt-8">No messages yet</p>
          ) : messages.map(m => {
            const mine = m.senderId === user.id;
            return (
              <div key={m.id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
                <div className={`max-w-[75%] px-4 py-2.5 rounded-2xl text-sm leading-relaxed ${
                  mine ? 'bg-primary text-white rounded-br-sm' : 'bg-gray-100 text-gray-800 rounded-bl-sm'
                }`}>
                  <p>{m.content}</p>
                  <p className={`text-[11px] mt-1 ${mine ? 'text-white/60' : 'text-gray-400'}`}>
                    {new Date(m.sentAt).toLocaleTimeString('en-PG', { hour: '2-digit', minute: '2-digit' })}
                  </p>
                </div>
              </div>
            );
          })}
        </div>

        {/* Reply input */}
        <div className="border-t border-gray-100 px-4 py-3">
          <form onSubmit={sendReply} className="flex gap-2 items-end">
            <textarea
              value={replyText}
              onChange={e => setReplyText(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendReply(); } }}
              placeholder={`Reply to ${otherName}…`}
              rows={1}
              disabled={sending}
              className="flex-1 resize-none rounded-xl border border-gray-200 px-4 py-2.5 text-sm text-gray-900 placeholder-gray-400 focus:outline-none focus:border-primary bg-gray-50 leading-normal"
              style={{ maxHeight: 100, overflowY: 'auto' }}
              onInput={e => {
                e.target.style.height = 'auto';
                e.target.style.height = Math.min(e.target.scrollHeight, 100) + 'px';
              }}
            />
            <button
              type="submit"
              disabled={sending || !replyText.trim()}
              className="w-10 h-10 rounded-xl bg-primary text-white flex items-center justify-center flex-shrink-0 disabled:opacity-40 hover:bg-primary/90 transition-colors"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8" />
              </svg>
            </button>
          </form>
        </div>
      </div>
    );
  }

  // Thread list
  if (threads.length === 0) return <Empty text="No messages yet" />;

  return (
    <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
      <div className="divide-y divide-gray-50">
        {threads.map(t => (
          <button
            key={t.key}
            onClick={() => openConversation(t)}
            className="w-full flex items-start gap-4 px-5 py-4 hover:bg-gray-50 active:bg-gray-100 transition-colors text-left"
          >
            <div className="w-9 h-9 bg-secondary/10 rounded-xl flex items-center justify-center flex-shrink-0">
              <svg className="w-4 h-4 text-secondary" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" /></svg>
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between gap-2">
                <p className="font-medium text-gray-900 text-sm">{t.participants.join(' ↔ ')}</p>
                <p className="text-gray-400 text-xs flex-shrink-0">{timeAgo(t.lastMessage.sentAt)}</p>
              </div>
              <p className="text-gray-400 text-xs mt-0.5 truncate">{t.property?.title}</p>
              <p className="text-gray-400 text-xs mt-0.5 truncate">{t.lastMessage.senderName}: {t.lastMessage.content}</p>
            </div>
            <div className="flex items-center gap-2 flex-shrink-0">
              <span className="bg-gray-100 text-gray-500 text-xs font-medium px-2 py-0.5 rounded-full">{t.messageCount}</span>
              <svg className="w-3.5 h-3.5 text-gray-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
              </svg>
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}

function AnnouncementsTab({ messageTarget, onClearTarget }) {
  const [landlordMode, setLandlordMode] = useState('broadcast'); // 'broadcast' | 'individual'
  const [tenantContent, setTenantContent] = useState('');
  const [landlordContent, setLandlordContent] = useState('');
  const [selectedLandlord, setSelectedLandlord] = useState(messageTarget || null);
  const [landlordSearch, setLandlordSearch] = useState(messageTarget?.userName || '');
  const [landlords, setLandlords] = useState([]);
  const [landlordResults, setLandlordResults] = useState([]);
  const [announcements, setAnnouncements] = useState([]);
  const [sending, setSending] = useState(false);
  const [activeAudienceTab, setActiveAudienceTab] = useState('tenants');

  useEffect(() => {
    api.get('/admin/announcements').then(({ data }) => setAnnouncements(data.announcements || [])).catch(() => {});
    api.get('/admin/landlords').then(({ data }) => setLandlords(data.landlords || [])).catch(() => {});
  }, []);

  // Pre-select landlord from complaints
  useEffect(() => {
    if (messageTarget) {
      setLandlordMode('individual');
      setSelectedLandlord(messageTarget);
      setLandlordSearch(messageTarget.userName);
      setActiveAudienceTab('landlords');
    }
  }, [messageTarget]);

  function searchLandlords(q) {
    setLandlordSearch(q);
    setSelectedLandlord(null);
    onClearTarget?.();
    if (!q.trim()) { setLandlordResults([]); return; }
    const filtered = landlords.filter(l =>
      l.name.toLowerCase().includes(q.toLowerCase()) ||
      l.email.toLowerCase().includes(q.toLowerCase())
    );
    setLandlordResults(filtered.slice(0, 6));
  }

  async function sendTenantAnnouncement() {
    if (!tenantContent.trim()) return;
    setSending(true);
    try {
      const { data } = await api.post('/admin/announcements', { targetRole: 'tenant', content: tenantContent.trim() });
      setAnnouncements(prev => [data.announcement, ...prev]);
      setTenantContent('');
      toast.success('Announcement sent to all tenants');
    } catch {
      toast.error('Failed to send announcement');
    } finally {
      setSending(false);
    }
  }

  async function sendLandlordMessage() {
    if (!landlordContent.trim()) return;
    if (landlordMode === 'individual' && !selectedLandlord) {
      toast.error('Select a landlord first');
      return;
    }
    setSending(true);
    try {
      if (landlordMode === 'broadcast') {
        const { data } = await api.post('/admin/announcements', { targetRole: 'landlord', content: landlordContent.trim() });
        setAnnouncements(prev => [data.announcement, ...prev]);
        toast.success('Announcement sent to all landlords');
      } else {
        await api.post('/admin/direct-message', { receiverId: selectedLandlord.userId, content: landlordContent.trim() });
        toast.success(`Message sent to ${selectedLandlord.userName}`);
      }
      setLandlordContent('');
    } catch {
      toast.error('Failed to send message');
    } finally {
      setSending(false);
    }
  }

  const shownAnnouncements = announcements.filter(a =>
    activeAudienceTab === 'tenants' ? a.targetRole === 'tenant' : a.targetRole === 'landlord'
  );

  return (
    <div className="space-y-6">
      {/* Audience tabs */}
      <div className="flex gap-1 bg-gray-100 p-1 rounded-xl w-fit">
        {[{k:'tenants',l:'Tenant Announcements'},{k:'landlords',l:'Landlord Messages'}].map(({k,l}) => (
          <button
            key={k}
            onClick={() => setActiveAudienceTab(k)}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${activeAudienceTab === k ? 'bg-white text-primary shadow-sm' : 'text-gray-500 hover:text-primary'}`}
          >
            {l}
          </button>
        ))}
      </div>

      {/* ── Tenants: always broadcast ── */}
      {activeAudienceTab === 'tenants' && (
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5 space-y-4">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 bg-primary/10 rounded-xl flex items-center justify-center flex-shrink-0">
              <svg className="w-4 h-4 text-primary" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5.882V19.24a1.76 1.76 0 01-3.417.592l-2.147-6.15M18 13a3 3 0 100-6M5.436 13.683A4.001 4.001 0 017 6h1.832c4.1 0 7.625-1.234 9.168-3v14c-1.543-1.766-5.067-3-9.168-3H7a3.988 3.988 0 01-1.564-.317z" />
              </svg>
            </div>
            <div>
              <p className="font-semibold text-gray-900 text-sm">Broadcast to All Tenants</p>
              <p className="text-xs text-gray-400">Appears as a HausFindrr Team announcement in tenant inboxes</p>
            </div>
          </div>
          <textarea
            className="input resize-none text-sm h-28"
            placeholder="Write your announcement…"
            value={tenantContent}
            onChange={e => setTenantContent(e.target.value)}
          />
          <button
            onClick={sendTenantAnnouncement}
            disabled={!tenantContent.trim() || sending}
            className="btn-primary text-sm disabled:opacity-40"
          >
            {sending ? 'Sending…' : 'Send to All Tenants'}
          </button>
        </div>
      )}

      {/* ── Landlords: broadcast or individual ── */}
      {activeAudienceTab === 'landlords' && (
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5 space-y-4">
          {/* Mode toggle */}
          <div className="flex items-center gap-3">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="radio" name="landlordMode" value="broadcast"
                checked={landlordMode === 'broadcast'}
                onChange={() => { setLandlordMode('broadcast'); setSelectedLandlord(null); setLandlordSearch(''); onClearTarget?.(); }}
                className="accent-primary"
              />
              <span className="text-sm font-medium text-gray-700">Send as Announcement</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="radio" name="landlordMode" value="individual"
                checked={landlordMode === 'individual'}
                onChange={() => setLandlordMode('individual')}
                className="accent-primary"
              />
              <span className="text-sm font-medium text-gray-700">Send to Individual</span>
            </label>
          </div>

          {landlordMode === 'broadcast' ? (
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 bg-secondary/10 rounded-xl flex items-center justify-center flex-shrink-0">
                <svg className="w-4 h-4 text-secondary" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5.882V19.24a1.76 1.76 0 01-3.417.592l-2.147-6.15M18 13a3 3 0 100-6M5.436 13.683A4.001 4.001 0 017 6h1.832c4.1 0 7.625-1.234 9.168-3v14c-1.543-1.766-5.067-3-9.168-3H7a3.988 3.988 0 01-1.564-.317z" />
                </svg>
              </div>
              <p className="text-xs text-gray-500">Sends to <strong>all landlords</strong> as a platform announcement</p>
            </div>
          ) : (
            <div className="relative">
              <input
                className="input text-sm pr-4"
                placeholder="Search landlord by name or email…"
                value={landlordSearch}
                onChange={e => searchLandlords(e.target.value)}
              />
              {landlordResults.length > 0 && (
                <div className="absolute top-full left-0 right-0 bg-white rounded-xl shadow-xl border border-gray-100 z-20 mt-1 overflow-hidden">
                  {landlordResults.map(l => (
                    <button
                      key={l.id}
                      className="w-full flex items-center gap-3 px-4 py-2.5 hover:bg-gray-50 transition-colors text-left"
                      onClick={() => { setSelectedLandlord({ userId: l.id, userName: l.name }); setLandlordSearch(l.name); setLandlordResults([]); }}
                    >
                      <div className="w-7 h-7 bg-primary/10 rounded-full flex items-center justify-center flex-shrink-0">
                        <span className="text-primary text-xs font-bold">{l.name[0]}</span>
                      </div>
                      <div>
                        <p className="text-sm font-medium text-gray-900">{l.name}</p>
                        <p className="text-xs text-gray-400">{l.email}</p>
                      </div>
                    </button>
                  ))}
                </div>
              )}
              {selectedLandlord && (
                <p className="text-xs text-primary mt-1">Sending to: <strong>{selectedLandlord.userName}</strong></p>
              )}
            </div>
          )}

          <textarea
            className="input resize-none text-sm h-28"
            placeholder={landlordMode === 'broadcast' ? 'Write announcement for all landlords…' : `Write a private message to ${selectedLandlord?.userName || 'landlord'}…`}
            value={landlordContent}
            onChange={e => setLandlordContent(e.target.value)}
          />
          <button
            onClick={sendLandlordMessage}
            disabled={!landlordContent.trim() || sending}
            className="btn-primary text-sm disabled:opacity-40"
          >
            {sending ? 'Sending…' : landlordMode === 'broadcast' ? 'Send to All Landlords' : `Send to ${selectedLandlord?.userName || 'Landlord'}`}
          </button>
        </div>
      )}

      {/* History */}
      {shownAnnouncements.length > 0 && (
        <div>
          <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-3">Sent History</p>
          <div className="space-y-2">
            {shownAnnouncements.map(a => (
              <div key={a.id} className="bg-white rounded-xl border border-gray-100 shadow-sm px-4 py-3 flex gap-3 items-start">
                <div className="w-7 h-7 bg-primary/10 rounded-lg flex items-center justify-center flex-shrink-0 mt-0.5">
                  <svg className="w-3.5 h-3.5 text-primary" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5.882V19.24a1.76 1.76 0 01-3.417.592l-2.147-6.15M18 13a3 3 0 100-6M5.436 13.683A4.001 4.001 0 017 6h1.832c4.1 0 7.625-1.234 9.168-3v14c-1.543-1.766-5.067-3-9.168-3H7a3.988 3.988 0 01-1.564-.317z" />
                  </svg>
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm text-gray-700 leading-relaxed">{a.content}</p>
                  <p className="text-xs text-gray-400 mt-1">{timeAgo(a.createdAt)} · to all {a.targetRole}s</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Complaints ────────────────────────────────────────────────────────────────
const COMPLAINT_TYPE_LABELS = {
  landlord_not_responding:   'Landlord not responding',
  listing_details_incorrect: 'Listing details incorrect',
  suspicious_activity:       'Suspicious activity',
  other:                     'Other',
  platform_feedback:         'Platform feedback',
};

const COMPLAINT_STATUS_COLORS = {
  new:          'bg-red-100 text-red-700',
  under_review: 'bg-amber-100 text-amber-700',
  resolved:     'bg-green-100 text-green-700',
};

function ComplaintsSection({ onMessageLandlord, onCountChange }) {
  const [complaints, setComplaints] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('all');
  const [expanded, setExpanded] = useState(null);

  function load() {
    api.get('/admin/complaints').then(({ data }) => {
      setComplaints(data.complaints || []);
      onCountChange?.(data.complaints?.filter(c => c.status === 'new').length || 0);
    }).catch(() => setComplaints([]))
      .finally(() => setLoading(false));
  }

  useEffect(() => { load(); }, []);

  async function updateStatus(id, status) {
    try {
      const { data } = await api.patch(`/admin/complaints/${id}/status`, { status });
      setComplaints(prev => prev.map(c => c.id === id ? { ...c, status: data.complaint.status } : c));
      const newCount = complaints.filter(c => c.id === id ? status === 'new' : c.status === 'new').length;
      onCountChange?.(newCount);
    } catch {
      toast.error('Failed to update status');
    }
  }

  const filtered = statusFilter === 'all' ? complaints : complaints.filter(c => c.status === statusFilter);

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-xl font-bold text-gray-900">Complaints</h1>
          <p className="text-sm text-gray-400 mt-0.5">
            {complaints.filter(c => c.status === 'new').length} new · {complaints.length} total
          </p>
        </div>
        <div className="flex gap-1 bg-gray-100 p-1 rounded-xl">
          {['all','new','under_review','resolved'].map(s => (
            <button
              key={s}
              onClick={() => setStatusFilter(s)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors capitalize ${statusFilter === s ? 'bg-white text-primary shadow-sm' : 'text-gray-500 hover:text-primary'}`}
            >
              {s.replace('_', ' ')}
            </button>
          ))}
        </div>
      </div>

      {loading
        ? <div className="space-y-2">{[1,2,3].map(i => <div key={i} className="h-20 bg-gray-100 animate-pulse rounded-2xl" />)}</div>
        : filtered.length === 0
          ? <Empty text="No complaints" />
          : (
            <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
              <div className="divide-y divide-gray-50">
                {filtered.map(c => (
                  <div key={c.id}>
                    <div
                      className="flex items-start gap-4 px-5 py-4 cursor-pointer hover:bg-gray-50/50 transition-colors"
                      onClick={() => setExpanded(expanded === c.id ? null : c.id)}
                    >
                      {/* Status dot */}
                      <div className="flex-shrink-0 mt-1">
                        <div className={`w-2.5 h-2.5 rounded-full ${c.status === 'new' ? 'bg-red-500' : c.status === 'under_review' ? 'bg-amber-400' : 'bg-green-500'}`} />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <p className="font-semibold text-gray-900 text-sm">{c.tenant?.name}</p>
                          <span className="text-gray-300 text-xs">·</span>
                          <span className="text-xs text-gray-500">{COMPLAINT_TYPE_LABELS[c.type] || c.type}</span>
                        </div>
                        {c.landlord && (
                          <p className="text-xs text-gray-400 mt-0.5">
                            About: <span className="text-gray-600">{c.landlord.name}</span>
                            <span className="ml-2 text-gray-400">{c.landlord.phone}</span>
                          </p>
                        )}
                        {c.property && (
                          <p className="text-xs text-gray-400 truncate">Listing: {c.property.title}</p>
                        )}
                        {c.details && (
                          <p className="text-xs text-gray-400 mt-0.5 truncate">{c.details}</p>
                        )}
                      </div>
                      <div className="flex flex-col items-end gap-1.5 flex-shrink-0">
                        <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${COMPLAINT_STATUS_COLORS[c.status]}`}>
                          {c.status.replace('_', ' ')}
                        </span>
                        <p className="text-xs text-gray-400">{timeAgo(c.createdAt)}</p>
                      </div>
                    </div>

                    {/* Expanded detail */}
                    {expanded === c.id && (
                      <div className="px-5 pb-5 pt-1 bg-gray-50/60 border-t border-gray-100 space-y-4">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                          <div>
                            <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-1">Tenant</p>
                            <p className="font-medium text-gray-900">{c.tenant?.name}</p>
                            <p className="text-gray-500">{c.tenant?.email}</p>
                            <p className="text-gray-500">{c.tenant?.phone}</p>
                          </div>
                          {c.landlord && (
                            <div>
                              <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-1">Landlord</p>
                              <p className="font-medium text-gray-900">{c.landlord.name}</p>
                              <p className="text-gray-500">{c.landlord.email}</p>
                              <p className="text-gray-500">{c.landlord.phone}</p>
                            </div>
                          )}
                        </div>
                        {c.details && (
                          <div>
                            <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-1">Details</p>
                            <p className="text-gray-700 text-sm leading-relaxed">{c.details}</p>
                          </div>
                        )}
                        <div className="flex items-center gap-3 flex-wrap">
                          <div>
                            <p className="text-xs text-gray-400 mb-1">Update status</p>
                            <div className="flex gap-1.5">
                              {['new','under_review','resolved'].map(s => (
                                <button
                                  key={s}
                                  onClick={() => updateStatus(c.id, s)}
                                  className={`px-3 py-1 rounded-lg text-xs font-medium transition-colors capitalize border ${c.status === s ? COMPLAINT_STATUS_COLORS[s] + ' border-transparent' : 'bg-white border-gray-200 text-gray-500 hover:border-gray-300'}`}
                                >
                                  {s.replace('_', ' ')}
                                </button>
                              ))}
                            </div>
                          </div>
                          {c.landlord && (
                            <button
                              onClick={() => onMessageLandlord?.({ userId: c.landlord.id, userName: c.landlord.name })}
                              className="ml-auto flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary text-white text-xs font-semibold hover:bg-primary/90 transition-colors"
                            >
                              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
                              </svg>
                              Message Landlord
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )
      }
    </div>
  );
}

// ─── Security / 2FA ───────────────────────────────────────────────────────────
function SecuritySection() {
  const [status, setStatus] = useState('idle'); // 'idle' | 'setup' | 'done' | 'disabling'
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [secret, setSecret] = useState('');
  const [confirmCode, setConfirmCode] = useState('');
  const [disableCode, setDisableCode] = useState('');
  const [backupCode, setBackupCode] = useState('');
  const [twoFaEnabled, setTwoFaEnabled] = useState(false);
  const [loading, setLoading] = useState(false);
  const [fetched, setFetched] = useState(false);

  useEffect(() => {
    api.get('/auth/me')
      .then(({ data }) => setTwoFaEnabled(!!data.user.twoFactorEnabled))
      .catch(() => {})
      .finally(() => setFetched(true));
  }, []);

  async function startSetup() {
    setLoading(true);
    try {
      const { data } = await api.get('/admin/2fa/setup');
      setQrDataUrl(data.qrDataUrl);
      setSecret(data.secret);
      setStatus('setup');
      setConfirmCode('');
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to start 2FA setup');
    } finally {
      setLoading(false);
    }
  }

  async function confirmSetup(e) {
    e.preventDefault();
    setLoading(true);
    try {
      const { data } = await api.post('/admin/2fa/confirm', { code: confirmCode });
      setBackupCode(data.backupCode);
      setTwoFaEnabled(true);
      setStatus('done');
    } catch (err) {
      toast.error(err.response?.data?.error || 'Invalid code — try again');
      setConfirmCode('');
    } finally {
      setLoading(false);
    }
  }

  async function disable2fa(e) {
    e.preventDefault();
    setLoading(true);
    try {
      await api.post('/admin/2fa/disable', { code: disableCode });
      setTwoFaEnabled(false);
      setStatus('idle');
      setDisableCode('');
      setQrDataUrl('');
      setSecret('');
      setBackupCode('');
      toast.success('Two-factor authentication disabled');
    } catch (err) {
      toast.error(err.response?.data?.error || 'Invalid code');
      setDisableCode('');
    } finally {
      setLoading(false);
    }
  }

  if (!fetched) {
    return (
      <div className="space-y-5">
        <div>
          <h1 className="text-xl font-bold text-gray-900">Security</h1>
          <p className="text-sm text-gray-400 mt-0.5">Two-factor authentication settings</p>
        </div>
        <div className="h-32 bg-gray-100 animate-pulse rounded-2xl" />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-gray-900">Security</h1>
        <p className="text-sm text-gray-400 mt-0.5">Two-factor authentication settings for your admin account</p>
      </div>

      {/* Status banner */}
      <div className={`flex items-center gap-3 px-5 py-4 rounded-2xl border ${twoFaEnabled ? 'bg-green-50 border-green-200' : 'bg-amber-50 border-amber-200'}`}>
        <div className={`w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 ${twoFaEnabled ? 'bg-green-100' : 'bg-amber-100'}`}>
          <svg className={`w-5 h-5 ${twoFaEnabled ? 'text-green-600' : 'text-amber-600'}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
            {twoFaEnabled
              ? <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
              : <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
            }
          </svg>
        </div>
        <div>
          <p className={`font-semibold text-sm ${twoFaEnabled ? 'text-green-800' : 'text-amber-800'}`}>
            {twoFaEnabled ? '2FA is enabled' : '2FA is not enabled'}
          </p>
          <p className={`text-xs mt-0.5 ${twoFaEnabled ? 'text-green-600' : 'text-amber-600'}`}>
            {twoFaEnabled
              ? 'Your account is protected with time-based one-time passwords.'
              : 'Enable two-factor authentication to add an extra layer of security.'}
          </p>
        </div>
      </div>

      {/* Setup flow */}
      {status === 'idle' && !twoFaEnabled && (
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6">
          <h2 className="font-semibold text-gray-900 mb-1">Enable Two-Factor Authentication</h2>
          <p className="text-sm text-gray-400 mb-5">
            Use an authenticator app like Google Authenticator or Authy to generate one-time codes.
          </p>
          <button className="btn-primary" onClick={startSetup} disabled={loading}>
            {loading ? 'Loading…' : 'Set up 2FA'}
          </button>
        </div>
      )}

      {status === 'setup' && (
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6 space-y-5">
          <div>
            <h2 className="font-semibold text-gray-900 mb-1">Scan QR Code</h2>
            <p className="text-sm text-gray-400">Open your authenticator app and scan the QR code below.</p>
          </div>
          {qrDataUrl && (
            <div className="flex justify-center">
              <img src={qrDataUrl} alt="2FA QR code" className="w-48 h-48 border border-gray-200 rounded-xl p-2" />
            </div>
          )}
          {secret && (
            <div>
              <p className="text-xs text-gray-400 mb-1">Or enter the key manually:</p>
              <code className="block bg-gray-50 border border-gray-200 rounded-lg px-3 py-2 text-sm font-mono text-gray-700 tracking-widest select-all break-all">
                {secret}
              </code>
            </div>
          )}
          <form onSubmit={confirmSetup} className="space-y-3">
            <div>
              <label className="label">Enter the 6-digit code to confirm</label>
              <input
                className="input text-center text-2xl tracking-widest font-mono"
                type="text"
                inputMode="numeric"
                pattern="\d{6}"
                maxLength={6}
                required
                autoFocus
                value={confirmCode}
                onChange={e => setConfirmCode(e.target.value.replace(/\D/g, ''))}
                placeholder="000000"
              />
            </div>
            <div className="flex gap-3">
              <button className="btn-primary flex-1" disabled={loading || confirmCode.length !== 6}>
                {loading ? 'Verifying…' : 'Enable 2FA'}
              </button>
              <button
                type="button"
                className="flex-1 px-4 py-2 rounded-xl border border-gray-200 text-sm text-gray-500 hover:bg-gray-50 transition-colors"
                onClick={() => { setStatus('idle'); setQrDataUrl(''); setSecret(''); setConfirmCode(''); }}
              >
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}

      {status === 'done' && (
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6 space-y-4">
          <div className="flex items-center gap-2">
            <svg className="w-5 h-5 text-green-500 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
            </svg>
            <h2 className="font-semibold text-gray-900">2FA enabled successfully!</h2>
          </div>
          <div>
            <p className="text-sm text-amber-700 font-medium mb-1">Save your backup code — it is shown only once.</p>
            <p className="text-xs text-gray-400 mb-2">
              Use this code to access your account if you lose your authenticator device. It is single-use.
            </p>
            <code className="block bg-gray-900 text-green-400 font-mono text-lg tracking-widest text-center rounded-xl px-4 py-4 select-all">
              {backupCode}
            </code>
          </div>
          <button
            className="w-full px-4 py-2 rounded-xl border border-gray-200 text-sm text-gray-500 hover:bg-gray-50 transition-colors"
            onClick={() => setStatus('idle')}
          >
            Done
          </button>
        </div>
      )}

      {/* Disable flow */}
      {twoFaEnabled && status === 'idle' && (
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6">
          <h2 className="font-semibold text-gray-900 mb-1">Disable Two-Factor Authentication</h2>
          <p className="text-sm text-gray-400 mb-5">
            You will need your current authenticator code to disable 2FA.
          </p>
          <button
            className="px-4 py-2 rounded-xl border border-red-200 text-sm text-red-600 hover:bg-red-50 transition-colors"
            onClick={() => setStatus('disabling')}
          >
            Disable 2FA
          </button>
        </div>
      )}

      {status === 'disabling' && (
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6 space-y-4">
          <h2 className="font-semibold text-gray-900">Confirm Disable 2FA</h2>
          <form onSubmit={disable2fa} className="space-y-3">
            <div>
              <label className="label">Enter your 6-digit authenticator code</label>
              <input
                className="input text-center text-2xl tracking-widest font-mono"
                type="text"
                inputMode="numeric"
                pattern="\d{6}"
                maxLength={6}
                required
                autoFocus
                value={disableCode}
                onChange={e => setDisableCode(e.target.value.replace(/\D/g, ''))}
                placeholder="000000"
              />
            </div>
            <div className="flex gap-3">
              <button
                className="flex-1 px-4 py-2 rounded-xl bg-red-500 text-white text-sm font-medium hover:bg-red-600 transition-colors disabled:opacity-50"
                disabled={loading || disableCode.length !== 6}
              >
                {loading ? 'Disabling…' : 'Confirm Disable'}
              </button>
              <button
                type="button"
                className="flex-1 px-4 py-2 rounded-xl border border-gray-200 text-sm text-gray-500 hover:bg-gray-50 transition-colors"
                onClick={() => { setStatus('idle'); setDisableCode(''); }}
              >
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

// ─── Consent Logs ───────────────────────────────────────────────────────────
function ConsentLogsSection() {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  useEffect(() => {
    api.get('/admin/consent-logs')
      .then(({ data }) => setLogs(data.logs || []))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const filtered = logs.filter(l =>
    !search ||
    l.document?.toLowerCase().includes(search.toLowerCase()) ||
    l.userId?.toLowerCase().includes(search.toLowerCase()) ||
    l.userEmail?.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <h2 className="text-xl font-bold text-gray-900">Consent Log</h2>
        <input
          className="input max-w-xs text-sm"
          placeholder="Search by event or user…"
          value={search}
          onChange={e => setSearch(e.target.value)}
        />
      </div>
      <p className="text-sm text-gray-500">Immutable record of all consent events. Rows are never modified or deleted.</p>
      {loading ? (
        <p className="text-sm text-gray-400">Loading…</p>
      ) : filtered.length === 0 ? (
        <p className="text-sm text-gray-400">No consent events found.</p>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-gray-100">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-gray-500 text-xs uppercase">
              <tr>
                <th className="px-4 py-3 text-left">Event</th>
                <th className="px-4 py-3 text-left">User</th>
                <th className="px-4 py-3 text-left">Version</th>
                <th className="px-4 py-3 text-left">IP</th>
                <th className="px-4 py-3 text-left">Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {filtered.map(l => (
                <tr key={l.id} className="hover:bg-gray-50">
                  <td className="px-4 py-3 font-mono text-xs text-primary">{l.document}</td>
                  <td className="px-4 py-3 text-gray-700">{l.userEmail || l.userId || <span className="text-gray-300">—</span>}</td>
                  <td className="px-4 py-3 text-gray-500">{l.version || '—'}</td>
                  <td className="px-4 py-3 text-gray-400 font-mono text-xs">{l.ipAddress || '—'}</td>
                  <td className="px-4 py-3 text-gray-400 text-xs whitespace-nowrap">{new Date(l.acceptedAt).toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

// ─── Data Requests ──────────────────────────────────────────────────────────
function DataRequestsSection() {
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);

  function load() {
    api.get('/admin/data-requests')
      .then(({ data }) => setRequests(data.requests || []))
      .catch(() => {})
      .finally(() => setLoading(false));
  }

  useEffect(() => { load(); }, []);

  async function markDone(id) {
    try {
      await api.patch(`/admin/data-requests/${id}/complete`);
      setRequests(prev => prev.map(r => r.id === id ? { ...r, status: 'completed' } : r));
      toast.success('Marked as completed');
    } catch {
      toast.error('Failed to update');
    }
  }

  const pending = requests.filter(r => r.status === 'pending');
  const done = requests.filter(r => r.status !== 'pending');

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-4">
        <h2 className="text-xl font-bold text-gray-900">Data Requests</h2>
        <span className="text-xs bg-yellow-100 text-yellow-700 px-2.5 py-1 rounded-full font-semibold">
          {pending.length} pending
        </span>
      </div>
      <p className="text-sm text-gray-500">
        Users may request a copy of their data or deletion of their account. Respond within 30 days per applicable law.
        Contact the user at their email to fulfil the request, then mark it complete here.
      </p>
      {loading ? (
        <p className="text-sm text-gray-400">Loading…</p>
      ) : requests.length === 0 ? (
        <p className="text-sm text-gray-400">No data requests yet.</p>
      ) : (
        <div className="space-y-3">
          {pending.length > 0 && (
            <>
              <h3 className="text-sm font-semibold text-gray-700">Pending</h3>
              {pending.map(r => (
                <div key={r.id} className="bg-white rounded-xl border border-yellow-100 p-4 flex items-start justify-between gap-4">
                  <div>
                    <p className="text-sm font-semibold text-gray-900">{r.type === 'export' ? 'Data Export' : 'Account Deletion'}</p>
                    <p className="text-xs text-gray-500 mt-0.5">{r.user?.email || r.userId}</p>
                    <p className="text-xs text-gray-400 mt-0.5">{new Date(r.createdAt).toLocaleString()}</p>
                    {r.notes && <p className="text-xs text-gray-600 mt-1 italic">&quot;{r.notes}&quot;</p>}
                  </div>
                  <button onClick={() => markDone(r.id)} className="text-xs bg-green-100 text-green-700 px-3 py-1.5 rounded-lg hover:bg-green-200 transition-colors font-semibold whitespace-nowrap">
                    Mark Done
                  </button>
                </div>
              ))}
            </>
          )}
          {done.length > 0 && (
            <>
              <h3 className="text-sm font-semibold text-gray-500 mt-4">Completed</h3>
              {done.map(r => (
                <div key={r.id} className="bg-gray-50 rounded-xl border border-gray-100 p-4 flex items-start justify-between gap-4 opacity-60">
                  <div>
                    <p className="text-sm font-semibold text-gray-700">{r.type === 'export' ? 'Data Export' : 'Account Deletion'}</p>
                    <p className="text-xs text-gray-500 mt-0.5">{r.user?.email || r.userId}</p>
                    <p className="text-xs text-gray-400 mt-0.5">{new Date(r.createdAt).toLocaleString()}</p>
                  </div>
                  <span className="text-xs text-green-600 font-semibold">Done</span>
                </div>
              ))}
            </>
          )}
        </div>
      )}
    </div>
  );
}

// ─── Funnel ───────────────────────────────────────────────────────────────────
const FUNNEL_EVENTS = ['page_opened', 'account_created', 'listing_started', 'listing_submitted', 'id_uploaded'];

function FunnelSection() {
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get('/admin/funnel/report')
      .then(r => setReport(r.data))
      .catch(() => toast.error('Failed to load funnel data'))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <div className="text-sm text-gray-400 py-8 text-center">Loading…</div>;
  if (!report) return null;

  const { totals = [], byDay = [] } = report;

  // Build pivot: campaign → event → count
  const campaigns = [...new Set(totals.map(r => r.campaign || '(no campaign)'))].sort();
  const totalsMap = {};
  for (const row of totals) {
    const camp = row.campaign || '(no campaign)';
    if (!totalsMap[camp]) totalsMap[camp] = {};
    totalsMap[camp][row.event] = Number(row.count);
  }

  // Last 14 days
  const days = [...new Set(byDay.map(r => r.day))].sort().slice(-14);

  return (
    <div className="space-y-8">
      <div>
        <h2 className="text-lg font-bold text-[#41271B] mb-1">Funnel</h2>
        <p className="text-sm text-gray-500">All-time counts by campaign</p>
      </div>

      {/* Totals by campaign × event */}
      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-gray-100">
              <th className="text-left px-4 py-3 font-semibold text-gray-600 whitespace-nowrap">Campaign</th>
              {FUNNEL_EVENTS.map(ev => (
                <th key={ev} className="text-right px-4 py-3 font-semibold text-gray-600 whitespace-nowrap">
                  {ev.replace(/_/g, ' ')}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-50">
            {campaigns.length === 0 ? (
              <tr><td colSpan={FUNNEL_EVENTS.length + 1} className="px-4 py-8 text-center text-gray-400">No data yet</td></tr>
            ) : campaigns.map(camp => (
              <tr key={camp} className="hover:bg-gray-50 transition-colors">
                <td className="px-4 py-3 font-medium text-[#41271B] whitespace-nowrap">{camp}</td>
                {FUNNEL_EVENTS.map(ev => (
                  <td key={ev} className="px-4 py-3 text-right text-gray-700 tabular-nums">
                    {totalsMap[camp]?.[ev] ?? 0}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* By day — last 14 days */}
      {days.length > 0 && (
        <div>
          <p className="text-sm font-semibold text-gray-600 mb-3">Last 14 days — all campaigns combined</p>
          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-100">
                  <th className="text-left px-4 py-3 font-semibold text-gray-600 whitespace-nowrap">Date</th>
                  {FUNNEL_EVENTS.map(ev => (
                    <th key={ev} className="text-right px-4 py-3 font-semibold text-gray-600 whitespace-nowrap">
                      {ev.replace(/_/g, ' ')}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {days.map(day => {
                  const counts = FUNNEL_EVENTS.map(ev =>
                    byDay
                      .filter(r => r.day === day && r.event === ev)
                      .reduce((acc, r) => acc + Number(r.count), 0)
                  );
                  return (
                    <tr key={day} className="hover:bg-gray-50 transition-colors">
                      <td className="px-4 py-3 font-mono text-gray-500 whitespace-nowrap">{day}</td>
                      {counts.map((n, i) => (
                        <td key={i} className="px-4 py-3 text-right text-gray-700 tabular-nums">{n}</td>
                      ))}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
