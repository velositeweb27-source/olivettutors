import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  Database,
  Download,
  ExternalLink,
  KeyRound,
  Lock,
  ShieldCheck,
  TableProperties,
} from 'lucide-react';
import type { AdminUserSummary, BackendConnectionStatus, BackendMode } from '../shared/types';
import {
  claimAdminAccount,
  configureGasUrl,
  fetchGasTemplate,
  loginAdmin,
} from '../lib/api';
import { PWAInstallButton } from './PWAInstallButton';

interface AuthGateProps {
  status: BackendConnectionStatus;
  statusWarning?: string;
  onRefreshStatus: () => Promise<void>;
  onAuthenticated: (admin: AdminUserSummary, mode: BackendMode) => void;
  onNotify: (type: 'success' | 'error' | 'info', msg: string) => void;
}

export const AuthGate: React.FC<AuthGateProps> = ({
  status,
  statusWarning,
  onRefreshStatus,
  onAuthenticated,
  onNotify,
}) => {
  const [selectedMode, setSelectedMode] = useState<BackendMode>(status.gasConfigured ? 'gas' : 'sandbox');
  const [showSetupDrawer, setShowSetupDrawer] = useState(false);

  // GAS configuration fields
  const [gasUrlInput, setGasUrlInput] = useState('');
  const [gasSecretInput, setGasSecretInput] = useState('');
  const [connectingGas, setConnectingGas] = useState(false);
  const [gasCode, setGasCode] = useState('');
  const [copiedCode, setCopiedCode] = useState(false);

  // Auth form fields
  const [username, setUsername] = useState('admin');
  const [displayName, setDisplayName] = useState('Academy Owner');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (status.gasConfigured) {
      setSelectedMode('gas');
    }
  }, [status.gasConfigured]);

  const loadGasTemplate = async () => {
    if (gasCode) return;
    try {
      const res = await fetchGasTemplate();
      setGasCode(res.code);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to load Code.gs');
    }
  };

  const handleOpenSetup = () => {
    setShowSetupDrawer(true);
    loadGasTemplate();
  };

  const handleConnectGas = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!gasUrlInput.trim()) {
      onNotify('error', 'Please paste your deployed Google Apps Script Web App URL.');
      return;
    }
    setConnectingGas(true);
    try {
      const res = await configureGasUrl(gasUrlInput.trim(), gasSecretInput.trim() || undefined);
      onNotify(
        'success',
        `Connected to "${res.spreadsheetName}" (${res.sheetsCount} Google Sheets tabs verified).`
      );
      await onRefreshStatus();
      setSelectedMode('gas');
      setShowSetupDrawer(false);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to connect Google Apps Script.');
    } finally {
      setConnectingGas(false);
    }
  };

  const isClaimFlow =
    (selectedMode === 'gas' && status.gasConfigured && !status.hasAdmin) ||
    (selectedMode === 'sandbox' && !status.hasAdmin && !status.envPasscodeActive);

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedMode === 'gas' && !status.gasConfigured) {
      onNotify('error', 'Connect your Google Apps Script Web App URL first.');
      handleOpenSetup();
      return;
    }
    if (isClaimFlow) {
      if (password.length < 6) {
        onNotify('error', 'Please choose a password with at least 6 characters.');
        return;
      }
      if (password !== confirmPassword) {
        onNotify('error', 'Passwords do not match.');
        return;
      }
    }
    setSubmitting(true);
    try {
      if (isClaimFlow) {
        const res = await claimAdminAccount({
          mode: selectedMode,
          username: username.trim() || 'admin',
          displayName: displayName.trim() || 'Academy Owner',
          password,
        });
        onNotify('success', `Admin account created. Welcome, ${res.admin.displayName}.`);
        onAuthenticated(res.admin, res.mode);
      } else {
        const res = await loginAdmin({
          mode: selectedMode,
          username: username.trim() || 'admin',
          password,
        });
        onNotify('success', `Signed in as ${res.admin.displayName}.`);
        onAuthenticated(res.admin, res.mode);
      }
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyCode = async () => {
    if (!gasCode) return;
    await navigator.clipboard.writeText(gasCode);
    setCopiedCode(true);
    onNotify('success', 'Code.gs copied to clipboard.');
    setTimeout(() => setCopiedCode(false), 2500);
  };

  const handleDownloadCode = () => {
    if (!gasCode) return;
    const blob = new Blob([gasCode], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'Code.gs';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="min-h-dvh bg-[#F6F7F9] flex flex-col justify-between p-4 sm:p-6 lg:p-8">
      {/* Top Bar */}
      <div className="max-w-5xl w-full mx-auto flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#0B192C] flex items-center justify-center border border-[#C89B3C]/40 shrink-0">
            <span className="text-sm font-extrabold tracking-tight text-[#C89B3C]">OT</span>
          </div>
          <div>
            <span className="text-base font-extrabold tracking-tight text-[#0B192C] block leading-tight">
              OLIVET TUTORS
            </span>
            <span className="text-xs text-slate-500">Salisbury Park, Pune · 9822062881</span>
          </div>
        </div>
        <PWAInstallButton />
      </div>

      {/* Main Split Card */}
      <div className="max-w-5xl w-full mx-auto my-8 grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left: Academy Identity & Database Status */}
        <div className="lg:col-span-5 bg-[#0B192C] text-white rounded-2xl p-6 sm:p-8 flex flex-col justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-[#C89B3C]">
              Academy Administration
            </p>
            <h1 className="text-2xl sm:text-3xl font-bold mt-2 tracking-tight leading-snug text-balance">
              Music &amp; Educational Management Portal
            </h1>
            <p className="text-sm text-slate-300 mt-3 leading-relaxed">
              Manage student admissions, guitar and keyboard batches, 8th–12th &amp; graduation tuition, fee ledgers, receipts, attendance, and WhatsApp reminders.
            </p>

            <div className="mt-6 pt-6 border-t border-white/10 space-y-3 text-sm">
              <div className="flex items-start gap-3">
                <Database className="w-4 h-4 text-[#C89B3C] mt-0.5 shrink-0" />
                <div>
                  <p className="font-semibold text-white">Google Sheets Database</p>
                  <p className="text-xs text-slate-300 mt-0.5">
                    {status.gasConfigured
                      ? `Connected · ${status.spreadsheetName || status.gasUrlMasked}`
                      : 'Not connected yet · Configure Google Apps Script Web App'}
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <ShieldCheck className="w-4 h-4 text-[#C89B3C] mt-0.5 shrink-0" />
                <div>
                  <p className="font-semibold text-white">Protected Server-Verified Sessions</p>
                  <p className="text-xs text-slate-300 mt-0.5">
                    Salted cryptographic password hashing. No plaintext credentials stored.
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="mt-8 pt-4 border-t border-white/10">
            <button
              type="button"
              onClick={handleOpenSetup}
              className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-lg border border-[#C89B3C]/60 bg-[#C89B3C]/10 px-4 py-2.5 text-sm font-semibold text-[#E8C56E] hover:bg-[#C89B3C]/20 transition-colors"
            >
              <TableProperties className="w-4 h-4" />
              {status.gasConfigured ? 'Manage Google Sheets Connection' : 'Connect Google Sheets (Code.gs)'}
            </button>
          </div>
        </div>

        {/* Right: Authentication Panel */}
        <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 flex flex-col justify-center">
          {/* Mode Selector */}
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg mb-6">
            <button
              type="button"
              onClick={() => setSelectedMode('gas')}
              className={`flex-1 min-h-[40px] px-3 py-2 text-xs sm:text-sm font-semibold rounded-md transition-colors whitespace-nowrap ${
                selectedMode === 'gas'
                  ? 'bg-white text-[#0B192C] shadow-xs'
                  : 'text-slate-600 hover:text-[#0B192C]'
              }`}
            >
              Google Sheets Backend
            </button>
            <button
              type="button"
              onClick={() => setSelectedMode('sandbox')}
              className={`flex-1 min-h-[40px] px-3 py-2 text-xs sm:text-sm font-semibold rounded-md transition-colors whitespace-nowrap ${
                selectedMode === 'sandbox'
                  ? 'bg-white text-[#0B192C] shadow-xs'
                  : 'text-slate-600 hover:text-[#0B192C]'
              }`}
            >
              Preview Sandbox
            </button>
          </div>

          {statusWarning && selectedMode === 'gas' && (
            <div className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
              {statusWarning}
            </div>
          )}

          {selectedMode === 'gas' && !status.gasConfigured ? (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-5 space-y-4">
              <div className="flex items-start gap-3">
                <Database className="w-5 h-5 text-[#0B192C] mt-0.5 shrink-0" />
                <div>
                  <h2 className="text-base font-bold text-[#0B192C]">Google Sheets Backend Not Configured</h2>
                  <p className="text-sm text-slate-600 mt-1">
                    Deploy the included <span className="font-mono text-xs bg-white px-1.5 py-0.5 rounded border border-slate-200">Code.gs</span> file in Google Apps Script to automatically provision all 13 worksheets and store live academy records.
                  </p>
                </div>
              </div>
              <div className="flex flex-col sm:flex-row gap-3">
                <button
                  type="button"
                  onClick={handleOpenSetup}
                  className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 rounded-lg bg-[#0B192C] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#132945] transition-colors"
                >
                  <TableProperties className="w-4 h-4" />
                  Setup &amp; Connect Google Sheets
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedMode('sandbox')}
                  className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-[#0B192C] hover:bg-slate-50 transition-colors"
                >
                  Use Preview Sandbox
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleAuthSubmit} className="space-y-4">
              <div>
                <h2 className="text-xl font-bold text-[#0B192C]">
                  {isClaimFlow ? 'Create Initial Admin Account' : 'Administrator Sign In'}
                </h2>
                <p className="text-xs text-slate-500 mt-1">
                  {selectedMode === 'gas'
                    ? `Authenticating against Google Sheets (${status.spreadsheetName || 'Apps Script'})`
                    : 'Running in temporary Preview Sandbox (in-memory evaluation mode — not synced to Google Sheets)'}
                </p>
              </div>

              {isClaimFlow && (
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1.5">
                    Owner Display Name
                  </label>
                  <input
                    type="text"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    required
                    className="w-full min-h-[44px] rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-[#0B192C] focus:outline-none focus:ring-2 focus:ring-[#0B192C]"
                    placeholder="Academy Owner"
                  />
                </div>
              )}

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">
                  Admin Username
                </label>
                <input
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  required
                  autoComplete="username"
                  className="w-full min-h-[44px] rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-[#0B192C] focus:outline-none focus:ring-2 focus:ring-[#0B192C]"
                  placeholder="admin"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">
                  {isClaimFlow ? 'Create Admin Password (min 6 chars)' : 'Password'}
                </label>
                <div className="relative">
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    autoComplete={isClaimFlow ? 'new-password' : 'current-password'}
                    className="w-full min-h-[44px] rounded-lg border border-slate-300 pl-3.5 pr-10 py-2 text-sm text-[#0B192C] focus:outline-none focus:ring-2 focus:ring-[#0B192C]"
                    placeholder="Enter password"
                  />
                  <Lock className="w-4 h-4 text-slate-400 absolute right-3.5 top-3.5" />
                </div>
              </div>

              {isClaimFlow && (
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1.5">
                    Confirm Password
                  </label>
                  <input
                    type="password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    required
                    autoComplete="new-password"
                    className="w-full min-h-[44px] rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-[#0B192C] focus:outline-none focus:ring-2 focus:ring-[#0B192C]"
                    placeholder="Re-enter password"
                  />
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-lg bg-[#0B192C] px-4 py-3 text-sm font-semibold text-white hover:bg-[#132945] disabled:opacity-60 transition-colors"
              >
                <KeyRound className="w-4 h-4 text-[#C89B3C]" />
                {submitting
                  ? 'Verifying...'
                  : isClaimFlow
                  ? 'Claim Admin Access & Open Dashboard'
                  : 'Sign In to Academy Console'}
              </button>
            </form>
          )}
        </div>
      </div>

      {/* Footer */}
      <div className="max-w-5xl w-full mx-auto text-center text-xs text-slate-500">
        Olivet Tutors · Salisbury Park, Pune, Maharashtra · Contact: 9822062881
      </div>

      {/* Google Apps Script Setup Modal */}
      {showSetupDrawer && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0B192C]/60 backdrop-blur-xs p-0 sm:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowSetupDrawer(false);
          }}
        >
          <div className="w-full max-w-3xl bg-white rounded-t-2xl sm:rounded-xl border border-slate-200 shadow-2xl max-h-[92dvh] flex flex-col overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
              <div>
                <h3 className="text-lg font-bold text-[#0B192C]">Google Sheets &amp; Apps Script Setup</h3>
                <p className="text-xs text-slate-500">
                  Connect your Google Spreadsheet with all 13 automated worksheets
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowSetupDrawer(false)}
                className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 text-sm font-semibold"
              >
                Close
              </button>
            </div>

            <div className="overflow-y-auto p-5 space-y-6">
              <ol className="space-y-2 text-sm text-slate-700 list-decimal list-inside bg-slate-50 border border-slate-200 rounded-xl p-4">
                <li>
                  Create a new Google Sheet in{' '}
                  <a
                    href="https://sheets.google.com"
                    target="_blank"
                    rel="noreferrer"
                    className="text-[#0B192C] font-semibold underline inline-flex items-center gap-1"
                  >
                    Google Sheets <ExternalLink className="w-3 h-3" />
                  </a>{' '}
                  named <strong>Olivet Tutors Academy DB</strong>.
                </li>
                <li>
                  Open <strong>Extensions → Apps Script</strong> and paste the complete{' '}
                  <span className="font-mono text-xs">Code.gs</span> below.
                </li>
                <li>
                  Click <strong>Deploy → New deployment → Web app</strong> (Execute as: <strong>Me</strong>, Who has access: <strong>Anyone</strong>).
                </li>
                <li>Paste the deployed <span className="font-mono text-xs">/exec</span> URL below to initialize all 13 tabs.</li>
              </ol>

              <form onSubmit={handleConnectGas} className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1.5">
                    Google Apps Script Web App URL
                  </label>
                  <input
                    type="url"
                    required
                    value={gasUrlInput}
                    onChange={(e) => setGasUrlInput(e.target.value)}
                    placeholder="https://script.google.com/macros/s/AKfycb.../exec"
                    className="w-full min-h-[44px] rounded-lg border border-slate-300 px-3.5 py-2 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-[#0B192C]"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1.5">
                    Shared Secret (Optional — matches Script Property GAS_SHARED_SECRET)
                  </label>
                  <input
                    type="password"
                    value={gasSecretInput}
                    onChange={(e) => setGasSecretInput(e.target.value)}
                    placeholder="Leave blank if not configured in Script Properties"
                    className="w-full min-h-[44px] rounded-lg border border-slate-300 px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#0B192C]"
                  />
                </div>
                <button
                  type="submit"
                  disabled={connectingGas}
                  className="w-full min-h-[44px] rounded-lg bg-[#0B192C] text-white text-sm font-semibold hover:bg-[#132945] disabled:opacity-60 transition-colors"
                >
                  {connectingGas ? 'Connecting & Verifying 13 Sheets...' : 'Verify & Connect Google Sheets'}
                </button>
              </form>

              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                  <span className="text-sm font-semibold text-[#0B192C]">Backend Script (Code.gs)</span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleCopyCode}
                      className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-[#0B192C] hover:bg-slate-50"
                    >
                      {copiedCode ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                      {copiedCode ? 'Copied' : 'Copy Code.gs'}
                    </button>
                    <button
                      type="button"
                      onClick={handleDownloadCode}
                      className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-[#0B192C] hover:bg-slate-50"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Download
                    </button>
                  </div>
                </div>
                <pre className="max-h-60 overflow-auto rounded-xl bg-slate-950 text-slate-100 p-4 text-xs font-mono leading-relaxed">
                  {gasCode || 'Loading Code.gs...'}
                </pre>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
