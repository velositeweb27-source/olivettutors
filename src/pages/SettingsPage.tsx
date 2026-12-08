import React, { useState } from 'react';
import {
  Save,
  Database,
  Copy,
  Download,
  CheckCircle2,
  RotateCcw,
  Trash2,
  Smartphone,
} from 'lucide-react';
import type { AcademyDataset, BackendConnectionStatus, BackendMode } from '../shared/types';
import {
  configureGasUrl,
  disconnectGasBackend,
  executeAcademyAction,
  fetchGasTemplate,
} from '../lib/api';
import { PWAInstallButton } from '../components/PWAInstallButton';

interface SettingsPageProps {
  data: AcademyDataset;
  mode: BackendMode;
  status: BackendConnectionStatus;
  onRefresh: () => Promise<void>;
  onStatusRefresh: () => Promise<void>;
  onLogout: () => Promise<void>;
  onNotify: (type: 'success' | 'error' | 'info', msg: string) => void;
}

export const SettingsPage: React.FC<SettingsPageProps> = ({
  data,
  mode,
  status,
  onRefresh,
  onStatusRefresh,
  onLogout,
  onNotify,
}) => {
  const [academyName, setAcademyName] = useState(data.settings.academyName || 'OLIVET TUTORS');
  const [location, setLocation] = useState(
    data.settings.location || 'Salisbury Park, Pune, Maharashtra, India'
  );
  const [contactPhone, setContactPhone] = useState(data.settings.contactPhone || '9822062881');
  const [defaultFeeDueDay, setDefaultFeeDueDay] = useState(data.settings.defaultFeeDueDay || '5');
  const [savingSettings, setSavingSettings] = useState(false);

  const [gasUrl, setGasUrl] = useState('');
  const [gasSecret, setGasSecret] = useState('');
  const [connectingGas, setConnectingGas] = useState(false);
  const [gasCode, setGasCode] = useState('');
  const [copied, setCopied] = useState(false);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    try {
      await executeAcademyAction('save_settings', {
        academyName,
        location,
        contactPhone,
        defaultFeeDueDay,
      });
      await onRefresh();
      onNotify('success', 'Academy settings saved.');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to save settings.');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleLoadCode = async () => {
    try {
      const res = await fetchGasTemplate();
      setGasCode(res.code);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to fetch Code.gs');
    }
  };

  const handleConnectGas = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!gasUrl.trim()) return;
    setConnectingGas(true);
    try {
      const res = await configureGasUrl(gasUrl.trim(), gasSecret.trim() || undefined);
      await onStatusRefresh();
      onNotify(
        'success',
        `Connected to "${res.spreadsheetName}". Please sign in with your Google Sheets Admin credentials.`
      );
      await onLogout();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Connection failed.');
    } finally {
      setConnectingGas(false);
    }
  };

  const handleInitSheets = async () => {
    try {
      await executeAcademyAction('init_spreadsheet', {});
      await onRefresh();
      onNotify('success', 'Verified and initialized all 13 Google Sheets worksheets.');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Initialization failed.');
    }
  };

  const handleDisconnectGas = async () => {
    try {
      await disconnectGasBackend();
      await onStatusRefresh();
      await onLogout();
      onNotify('info', 'Disconnected Google Sheets backend.');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to disconnect.');
    }
  };

  const handleSandboxAction = async (action: 'sandbox_reset' | 'sandbox_clear') => {
    try {
      const res = await executeAcademyAction<{ message: string }>(action, {});
      await onRefresh();
      onNotify('success', res.message || 'Sandbox updated.');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Action failed.');
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-[#0B192C]">Settings &amp; Backend</h1>
        <p className="text-xs sm:text-sm text-slate-500">
          Academy branding, Google Sheets database connection, and PWA installation
        </p>
      </div>

      {/* Academy Profile Settings */}
      <form onSubmit={handleSaveSettings} className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
        <h2 className="text-base font-bold text-[#0B192C]">Academy Information</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Academy Name</label>
            <input
              type="text"
              value={academyName}
              onChange={(e) => setAcademyName(e.target.value)}
              className="w-full min-h-[44px] rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Contact Phone</label>
            <input
              type="text"
              value={contactPhone}
              onChange={(e) => setContactPhone(e.target.value)}
              className="w-full min-h-[44px] rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono-num"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Location</label>
            <input
              type="text"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              className="w-full min-h-[44px] rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Default Fee Due Day</label>
            <input
              type="number"
              min={1}
              max={28}
              value={defaultFeeDueDay}
              onChange={(e) => setDefaultFeeDueDay(e.target.value)}
              className="w-full min-h-[44px] rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono-num"
            />
          </div>
        </div>
        <button
          type="submit"
          disabled={savingSettings}
          className="min-h-[44px] inline-flex items-center gap-2 rounded-lg bg-[#0B192C] px-5 py-2 text-sm font-semibold text-white hover:bg-[#132945]"
        >
          <Save className="w-4 h-4 text-[#C89B3C]" />
          {savingSettings ? 'Saving...' : 'Save Academy Settings'}
        </button>
      </form>

      {/* Google Sheets & Apps Script Connection */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Database className="w-5 h-5 text-[#0B192C]" />
            <div>
              <h2 className="text-base font-bold text-[#0B192C]">Google Sheets &amp; Apps Script Backend</h2>
              <p className="text-xs text-slate-500">
                {mode === 'gas'
                  ? `Live Connection Active · ${status.spreadsheetName || status.gasUrlMasked}`
                  : 'Currently running in Preview Sandbox (in-memory evaluation mode)'}
              </p>
            </div>
          </div>
          {mode === 'gas' && (
            <div className="flex gap-2">
              <button
                type="button"
                onClick={handleInitSheets}
                className="min-h-[40px] px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-[#0B192C]"
              >
                Verify 13 Sheets
              </button>
              <button
                type="button"
                onClick={handleDisconnectGas}
                className="min-h-[40px] px-3 py-1.5 rounded-lg border border-red-200 text-xs font-semibold text-red-700 hover:bg-red-50"
              >
                Disconnect
              </button>
            </div>
          )}
        </div>

        <form onSubmit={handleConnectGas} className="space-y-3 pt-2 border-t border-slate-100">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Apps Script Web App URL (/exec)
            </label>
            <input
              type="url"
              value={gasUrl}
              onChange={(e) => setGasUrl(e.target.value)}
              placeholder="https://script.google.com/macros/s/.../exec"
              className="w-full min-h-[44px] rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Shared Secret (Optional)
            </label>
            <input
              type="password"
              value={gasSecret}
              onChange={(e) => setGasSecret(e.target.value)}
              placeholder="Matches GAS_SHARED_SECRET Script Property"
              className="w-full min-h-[44px] rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="submit"
              disabled={connectingGas}
              className="min-h-[44px] px-4 py-2 rounded-lg bg-[#0B192C] text-white text-xs sm:text-sm font-semibold"
            >
              {connectingGas ? 'Connecting...' : 'Connect Google Apps Script'}
            </button>
            <button
              type="button"
              onClick={handleLoadCode}
              className="min-h-[44px] px-4 py-2 rounded-lg border border-slate-300 text-xs sm:text-sm font-semibold text-[#0B192C]"
            >
              View Code.gs Source
            </button>
          </div>
        </form>

        {gasCode && (
          <div className="space-y-2 pt-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-700">google-apps-script/Code.gs</span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    await navigator.clipboard.writeText(gasCode);
                    setCopied(true);
                    setTimeout(() => setCopied(false), 2000);
                  }}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold inline-flex items-center gap-1"
                >
                  {copied ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  {copied ? 'Copied' : 'Copy'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const blob = new Blob([gasCode], { type: 'text/plain;charset=utf-8' });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = 'Code.gs';
                    a.click();
                    URL.revokeObjectURL(url);
                  }}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold inline-flex items-center gap-1"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download
                </button>
              </div>
            </div>
            <pre className="max-h-56 overflow-auto rounded-lg bg-slate-950 text-slate-100 p-3 text-xs font-mono">
              {gasCode}
            </pre>
          </div>
        )}
      </div>

      {/* Sandbox Controls + PWA Install */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
          <div className="flex items-center gap-2">
            <Smartphone className="w-5 h-5 text-[#0B192C]" />
            <h2 className="text-base font-bold text-[#0B192C]">Install Android / Mobile App</h2>
          </div>
          <p className="text-xs text-slate-600">
            Add Olivet Tutors to your Android home screen for full-screen standalone access.
          </p>
          <PWAInstallButton variant="card" />
        </div>

        {mode === 'sandbox' && (
          <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
            <h2 className="text-base font-bold text-[#0B192C]">Preview Sandbox Data Controls</h2>
            <p className="text-xs text-slate-600">
              Reset sample Pune academy records or clear everything to start from scratch.
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => handleSandboxAction('sandbox_reset')}
                className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-[#0B192C] hover:bg-slate-50"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset Sample
              </button>
              <button
                type="button"
                onClick={() => handleSandboxAction('sandbox_clear')}
                className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-lg border border-red-200 text-xs font-semibold text-red-700 hover:bg-red-50"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Start Empty
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Recent Activity Logs */}
      <div className="bg-white rounded-xl border border-slate-200 p-5">
        <h2 className="text-base font-bold text-[#0B192C] mb-3">Recent Activity Audit Log</h2>
        {data.activityLogs.length === 0 ? (
          <p className="text-sm text-slate-500">No activity logs recorded yet.</p>
        ) : (
          <div className="divide-y divide-slate-100 max-h-64 overflow-y-auto text-xs">
            {data.activityLogs.slice(0, 20).map((log) => (
              <div key={log.id} className="py-2.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <span className="font-semibold text-[#0B192C]">{log.action}</span>{' '}
                  <span className="text-slate-600">· {log.summary}</span>
                </div>
                <span className="font-mono-num text-slate-400 shrink-0">
                  {log.timestamp.slice(0, 16).replace('T', ' ')}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
