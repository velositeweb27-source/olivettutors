import type { AcademyDataset, AdminUserSummary, BackendConnectionStatus, BackendMode } from '../shared/types';

// In-memory session token and optional UI-entered GAS URL (never stored in localStorage/sessionStorage)
let authTokenMemory: string | null = null;
let gasUrlMemory: string | null = null;

export function setAuthToken(token: string | null) {
  authTokenMemory = token;
}

export function getAuthToken(): string | null {
  return authTokenMemory;
}

async function requestJson<T>(url: string, options: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };
  if (authTokenMemory) {
    headers['Authorization'] = `Bearer ${authTokenMemory}`;
  }

  const res = await fetch(url, { ...options, headers });
  const data = await res.json().catch(() => ({ ok: false, error: `HTTP ${res.status}` }));
  if (!res.ok || data.ok === false) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export async function fetchBackendStatus(): Promise<{ status: BackendConnectionStatus; warning?: string }> {
  const query = gasUrlMemory ? `?gasUrl=${encodeURIComponent(gasUrlMemory)}` : '';
  return requestJson(`/api/status${query}`);
}

export async function fetchGasTemplate(): Promise<{ code: string }> {
  return requestJson('/api/gas/template');
}

export async function configureGasUrl(webAppUrl: string, sharedSecret?: string): Promise<{
  spreadsheetName: string;
  hasAdmin: boolean;
  sheetsCount: number;
  gasUrlMasked: string;
  validatedUrl?: string;
}> {
  const res = await requestJson<{
    spreadsheetName: string;
    hasAdmin: boolean;
    sheetsCount: number;
    gasUrlMasked: string;
    validatedUrl?: string;
  }>('/api/setup/gas', {
    method: 'POST',
    body: JSON.stringify({ webAppUrl, sharedSecret }),
  });
  if (res.validatedUrl) {
    gasUrlMemory = res.validatedUrl;
  }
  return res;
}

export async function disconnectGasBackend(): Promise<void> {
  await requestJson('/api/setup/disconnect-gas', { method: 'POST', body: JSON.stringify({}) });
  authTokenMemory = null;
  gasUrlMemory = null;
}

export async function claimAdminAccount(params: {
  mode: BackendMode;
  username: string;
  displayName: string;
  password: string;
}): Promise<{ token: string; admin: AdminUserSummary; mode: BackendMode }> {
  const res = await requestJson<{ token: string; admin: AdminUserSummary; mode: BackendMode }>('/api/auth/claim', {
    method: 'POST',
    body: JSON.stringify({ ...params, gasUrlHint: gasUrlMemory || undefined }),
  });
  authTokenMemory = res.token;
  return res;
}

export async function loginAdmin(params: {
  mode: BackendMode;
  username: string;
  password: string;
}): Promise<{ token: string; admin: AdminUserSummary; mode: BackendMode }> {
  const res = await requestJson<{ token: string; admin: AdminUserSummary; mode: BackendMode }>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ ...params, gasUrlHint: gasUrlMemory || undefined }),
  });
  authTokenMemory = res.token;
  return res;
}

export async function logoutAdmin(): Promise<void> {
  try {
    await requestJson('/api/auth/logout', { method: 'POST', body: JSON.stringify({}) });
  } finally {
    authTokenMemory = null;
  }
}

export async function fetchBootstrapData(): Promise<{ mode: BackendMode; data: AcademyDataset }> {
  return requestJson('/api/academy/bootstrap');
}

export async function executeAcademyAction<T = Record<string, unknown>>(
  action: string,
  payload: Record<string, unknown> = {}
): Promise<T> {
  return requestJson('/api/academy/action', {
    method: 'POST',
    body: JSON.stringify({ action, payload }),
  });
}

export function formatINR(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(Number.isFinite(amount) ? amount : 0);
}

export function formatDisplayDate(dateStr: string): string {
  if (!dateStr) return '—';
  const d = new Date(dateStr.length === 10 ? `${dateStr}T00:00:00` : dateStr);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function sanitizePhoneForWhatsApp(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.length === 10) return `91${digits}`;
  return digits;
}

export function exportToCsv(filename: string, headers: string[], rows: (string | number)[][]) {
  const escapeCell = (cell: string | number) => {
    const str = String(cell ?? '');
    if (/[",\n]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csvContent = [headers.map(escapeCell).join(','), ...rows.map((r) => r.map(escapeCell).join(','))].join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
