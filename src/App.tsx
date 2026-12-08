import React, { useCallback, useEffect, useState } from 'react';
import {
  LayoutDashboard,
  Users,
  BookOpen,
  Layers,
  Wallet,
  CreditCard,
  ClipboardCheck,
  CalendarDays,
  BellRing,
  BarChart3,
  Settings,
  Menu,
  X,
  ArrowLeft,
  RefreshCw,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
} from 'lucide-react';
import type {
  AcademyDataset,
  AdminUserSummary,
  BackendConnectionStatus,
  BackendMode,
  FeeRecord,
  PaymentTransaction,
} from './shared/types';
import {
  fetchBackendStatus,
  fetchBootstrapData,
  logoutAdmin,
} from './lib/api';
import { AuthGate } from './components/AuthGate';
import { OfflineBanner, PWAInstallButton } from './components/PWAInstallButton';
import { ReceiptModal } from './components/ReceiptModal';
import { ToastContainer, ToastMessage } from './components/Modal';
import { DashboardPage } from './pages/DashboardPage';
import { StudentsPage } from './pages/StudentsPage';
import { CoursesPage } from './pages/CoursesPage';
import { BatchesPage } from './pages/BatchesPage';
import { FeesPage } from './pages/FeesPage';
import { PaymentsPage } from './pages/PaymentsPage';
import { AttendancePage } from './pages/AttendancePage';
import { TimetablePage } from './pages/TimetablePage';
import { RemindersPage } from './pages/RemindersPage';
import { ReportsPage } from './pages/ReportsPage';
import { SettingsPage } from './pages/SettingsPage';

type NavKey =
  | 'dashboard'
  | 'students'
  | 'courses'
  | 'batches'
  | 'fees'
  | 'payments'
  | 'attendance'
  | 'timetable'
  | 'reminders'
  | 'reports'
  | 'settings';

const NAV_ITEMS: { id: NavKey; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'students', label: 'Students', icon: Users },
  { id: 'courses', label: 'Courses', icon: BookOpen },
  { id: 'batches', label: 'Batches', icon: Layers },
  { id: 'fees', label: 'Fees Management', icon: Wallet },
  { id: 'payments', label: 'Payments', icon: CreditCard },
  { id: 'attendance', label: 'Attendance', icon: ClipboardCheck },
  { id: 'timetable', label: 'Timetable', icon: CalendarDays },
  { id: 'reminders', label: 'Fee Reminders', icon: BellRing },
  { id: 'reports', label: 'Reports', icon: BarChart3 },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export default function App() {
  const [status, setStatus] = useState<BackendConnectionStatus | null>(null);
  const [statusWarning, setStatusWarning] = useState<string | undefined>();
  const [admin, setAdmin] = useState<AdminUserSummary | null>(null);
  const [mode, setMode] = useState<BackendMode>('sandbox');
  const [data, setData] = useState<AcademyDataset | null>(null);
  const [loadingData, setLoadingData] = useState(false);
  const [syncing, setSyncing] = useState(false);

  const [activeNav, setActiveNav] = useState<NavKey>('dashboard');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);

  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [receiptPayment, setReceiptPayment] = useState<PaymentTransaction | null>(null);
  const [preselectedFee, setPreselectedFee] = useState<FeeRecord | null>(null);

  // Quick action triggers
  const [addStudentSignal, setAddStudentSignal] = useState(0);
  const [addCourseSignal, setAddCourseSignal] = useState(0);
  const [recordPaymentSignal, setRecordPaymentSignal] = useState(0);

  const notify = useCallback((type: 'success' | 'error' | 'info', message: string) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev, { id, type, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4200);
  }, []);

  const loadStatus = useCallback(async () => {
    try {
      const res = await fetchBackendStatus();
      setStatus(res.status);
      setStatusWarning(res.warning);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Unable to check backend status.');
    }
  }, [notify]);

  useEffect(() => {
    loadStatus();
  }, [loadStatus]);

  const loadDataset = useCallback(async () => {
    setSyncing(true);
    try {
      const res = await fetchBootstrapData();
      setData(res.data);
      setMode(res.mode);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Unable to load academy records.');
    } finally {
      setSyncing(false);
      setLoadingData(false);
    }
  }, [notify]);

  const handleAuthenticated = async (authedAdmin: AdminUserSummary, authedMode: BackendMode) => {
    setAdmin(authedAdmin);
    setMode(authedMode);
    setLoadingData(true);
    await loadDataset();
  };

  const handleLogout = async () => {
    await logoutAdmin();
    setAdmin(null);
    setData(null);
    setActiveNav('dashboard');
    await loadStatus();
  };

  const navigateTo = (tab: string) => {
    setActiveNav(tab as NavKey);
    setMobileDrawerOpen(false);
  };

  if (!status) {
    return (
      <div className="min-h-dvh bg-[#F6F7F9] flex items-center justify-center p-6">
        <div className="text-center space-y-2">
          <div className="w-11 h-11 rounded-xl bg-[#0B192C] text-[#C89B3C] font-extrabold flex items-center justify-center mx-auto">
            OT
          </div>
          <p className="text-sm font-medium text-slate-600">Loading Olivet Tutors...</p>
        </div>
      </div>
    );
  }

  if (!admin) {
    return (
      <>
        <OfflineBanner />
        <AuthGate
          status={status}
          statusWarning={statusWarning}
          onRefreshStatus={loadStatus}
          onAuthenticated={handleAuthenticated}
          onNotify={notify}
        />
        <ToastContainer
          toasts={toasts}
          onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))}
        />
      </>
    );
  }

  const currentNavMeta = NAV_ITEMS.find((n) => n.id === activeNav) || NAV_ITEMS[0];

  const receiptStudent = receiptPayment
    ? data?.students.find((s) => s.id === receiptPayment.studentId)
    : undefined;
  const receiptCourse = receiptPayment
    ? data?.courses.find((c) => c.id === receiptPayment.courseId)
    : undefined;

  return (
    <div className="min-h-dvh bg-[#F6F7F9] flex flex-col lg:flex-row">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden lg:flex flex-col bg-[#0B192C] text-white shrink-0 transition-all duration-200 no-print ${
          sidebarCollapsed ? 'w-20' : 'w-64'
        }`}
      >
        <div className="h-16 px-4 flex items-center justify-between border-b border-white/10">
          {!sidebarCollapsed && (
            <div className="min-w-0">
              <p className="text-sm font-extrabold tracking-tight text-white truncate">OLIVET TUTORS</p>
              <p className="text-[11px] text-[#C89B3C] truncate">Salisbury Park, Pune</p>
            </div>
          )}
          <button
            type="button"
            onClick={() => setSidebarCollapsed((c) => !c)}
            className="p-2 rounded-lg text-slate-300 hover:bg-white/10 hover:text-white mx-auto"
            aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {sidebarCollapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto py-3 px-2.5 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeNav === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigateTo(item.id)}
                title={sidebarCollapsed ? item.label : undefined}
                className={`w-full min-h-[42px] flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                  active
                    ? 'bg-white/12 text-white font-semibold'
                    : 'text-slate-300 hover:bg-white/5 hover:text-white'
                }`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[#C89B3C]' : 'text-slate-400'}`} />
                {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-white/10">
          <button
            type="button"
            onClick={handleLogout}
            className="w-full min-h-[42px] flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium text-slate-300 hover:bg-white/10 hover:text-white transition-colors"
          >
            <LogOut className="w-4 h-4 shrink-0 text-slate-400" />
            {!sidebarCollapsed && <span>Sign Out</span>}
          </button>
        </div>
      </aside>

      {/* Mobile Navigation Drawer */}
      {mobileDrawerOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden flex bg-[#0B192C]/60 backdrop-blur-xs no-print"
          onClick={(e) => {
            if (e.target === e.currentTarget) setMobileDrawerOpen(false);
          }}
        >
          <div className="w-72 max-w-[85vw] bg-[#0B192C] text-white h-full flex flex-col shadow-2xl">
            <div className="h-16 px-4 flex items-center justify-between border-b border-white/10">
              <div>
                <p className="text-base font-extrabold tracking-tight">OLIVET TUTORS</p>
                <p className="text-xs text-[#C89B3C]">Salisbury Park, Pune · 9822062881</p>
              </div>
              <button
                type="button"
                onClick={() => setMobileDrawerOpen(false)}
                className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg text-slate-300 hover:bg-white/10"
                aria-label="Close navigation menu"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto py-3 px-3 space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeNav === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigateTo(item.id)}
                    className={`w-full min-h-[44px] flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium ${
                      active ? 'bg-white/15 text-white font-semibold' : 'text-slate-300 hover:bg-white/5'
                    }`}
                  >
                    <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[#C89B3C]' : 'text-slate-400'}`} />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
            <div className="p-3 border-t border-white/10 pb-safe">
              <button
                type="button"
                onClick={handleLogout}
                className="w-full min-h-[44px] flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium text-slate-300 hover:bg-white/10"
              >
                <LogOut className="w-4 h-4" />
                <span>Sign Out ({admin.displayName})</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Wrapper */}
      <div className="flex-1 flex flex-col min-w-0">
        <OfflineBanner />

        {/* Compact Top Header (56px, well below 15% mobile sticky cap) */}
        <header className="sticky top-0 z-30 h-14 bg-white border-b border-slate-200 px-3 sm:px-6 flex items-center justify-between gap-3 no-print">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setMobileDrawerOpen(true)}
              className="lg:hidden min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg text-[#0B192C] hover:bg-slate-100 shrink-0"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            {activeNav !== 'dashboard' && (
              <button
                type="button"
                onClick={() => navigateTo('dashboard')}
                className="lg:hidden min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 shrink-0"
                aria-label="Back to Dashboard"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            )}
            <span className="text-sm sm:text-base font-bold text-[#0B192C] truncate">
              {currentNavMeta.label}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="hidden md:inline text-xs text-slate-500">
              {mode === 'gas'
                ? `Google Sheets · ${status.spreadsheetName || 'Synced'}`
                : 'Preview Sandbox · Connect Google Sheets in Settings'}
            </span>
            <button
              type="button"
              onClick={loadDataset}
              disabled={syncing}
              className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 px-2.5 text-xs font-semibold text-[#0B192C] hover:bg-slate-50"
              title="Refresh records"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Sync</span>
            </button>
            <PWAInstallButton />
          </div>
        </header>

        {/* Main Viewport */}
        <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto pb-12">
          {loadingData || !data ? (
            <div className="space-y-4">
              <div className="h-28 rounded-xl bg-white border border-slate-200 animate-pulse" />
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                {[1, 2, 3, 4].map((i) => (
                  <div key={i} className="h-28 rounded-xl bg-white border border-slate-200 animate-pulse" />
                ))}
              </div>
            </div>
          ) : (
            <>
              {activeNav === 'dashboard' && (
                <DashboardPage
                  data={data}
                  onNavigate={navigateTo}
                  onQuickAddStudent={() => {
                    navigateTo('students');
                    setAddStudentSignal((n) => n + 1);
                  }}
                  onQuickRecordPayment={() => {
                    navigateTo('payments');
                    setRecordPaymentSignal((n) => n + 1);
                  }}
                  onQuickAddCourse={() => {
                    navigateTo('courses');
                    setAddCourseSignal((n) => n + 1);
                  }}
                  onOpenReceipt={(p) => setReceiptPayment(p)}
                />
              )}

              {activeNav === 'students' && (
                <StudentsPage
                  data={data}
                  onRefresh={loadDataset}
                  onNotify={notify}
                  onOpenReceipt={(p) => setReceiptPayment(p)}
                  openAddTrigger={addStudentSignal}
                />
              )}

              {activeNav === 'courses' && (
                <CoursesPage
                  data={data}
                  onRefresh={loadDataset}
                  onNotify={notify}
                  openAddTrigger={addCourseSignal}
                />
              )}

              {activeNav === 'batches' && (
                <BatchesPage data={data} onRefresh={loadDataset} onNotify={notify} />
              )}

              {activeNav === 'fees' && (
                <FeesPage
                  data={data}
                  onRefresh={loadDataset}
                  onNotify={notify}
                  onCollectPayment={(fee) => {
                    setPreselectedFee(fee);
                    navigateTo('payments');
                  }}
                />
              )}

              {activeNav === 'payments' && (
                <PaymentsPage
                  data={data}
                  onRefresh={loadDataset}
                  onNotify={notify}
                  onOpenReceipt={(p) => setReceiptPayment(p)}
                  preselectedFee={preselectedFee}
                  openModalSignal={recordPaymentSignal}
                  onClearPreselectedFee={() => setPreselectedFee(null)}
                />
              )}

              {activeNav === 'attendance' && (
                <AttendancePage data={data} onRefresh={loadDataset} onNotify={notify} />
              )}

              {activeNav === 'timetable' && (
                <TimetablePage data={data} onRefresh={loadDataset} onNotify={notify} />
              )}

              {activeNav === 'reminders' && (
                <RemindersPage data={data} onRefresh={loadDataset} onNotify={notify} />
              )}

              {activeNav === 'reports' && (
                <ReportsPage data={data} onRefresh={loadDataset} onNotify={notify} />
              )}

              {activeNav === 'settings' && (
                <SettingsPage
                  data={data}
                  mode={mode}
                  status={status}
                  onRefresh={loadDataset}
                  onStatusRefresh={loadStatus}
                  onLogout={handleLogout}
                  onNotify={notify}
                />
              )}
            </>
          )}
        </main>
      </div>

      {/* Receipt Modal */}
      {data && (
        <ReceiptModal
          open={Boolean(receiptPayment)}
          onClose={() => setReceiptPayment(null)}
          payment={receiptPayment}
          student={receiptStudent}
          course={receiptCourse}
          settings={data.settings}
        />
      )}

      <ToastContainer
        toasts={toasts}
        onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))}
      />
    </div>
  );
}
