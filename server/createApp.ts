import crypto from 'crypto';
import express, { Express, NextFunction, Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { computeFeeStatus, createInitialSandboxData } from './sandboxStore.ts';
import type {
  AcademyDataset,
  AdminUserSummary,
  AttendanceRecord,
  BackendConnectionStatus,
  Batch,
  Course,
  ExpenseRecord,
  FeeRecord,
  PaymentTransaction,
  ReminderLog,
  Student,
  TimetableSlot,
} from '../src/shared/types.ts';

const SESSION_TTL_MS = 6 * 60 * 60 * 1000;
const FALLBACK_RANDOM_SECRET = crypto.randomBytes(32).toString('hex');

function getSigningKey(): string {
  return (
    process.env.SESSION_SECRET ||
    process.env.GAS_SHARED_SECRET ||
    process.env.ADMIN_PASSCODE ||
    FALLBACK_RANDOM_SECRET
  );
}

interface StoredAdmin {
  id: string;
  username: string;
  displayName: string;
  role: string;
  passwordHash: string;
  salt: string;
}

interface TokenPayload {
  sid: string;
  admin: AdminUserSummary;
  mode: 'gas' | 'sandbox';
  gasSessionToken?: string;
  gasUrl?: string;
  exp: number;
}

// Runtime memory fallback (for single-node Express; on Netlify use env vars GAS_WEB_APP_URL)
let runtimeGasUrl = (process.env.GAS_WEB_APP_URL || '').trim();
let runtimeGasSecret = (process.env.GAS_SHARED_SECRET || '').trim();
let claimedSandboxAdmin: StoredAdmin | null = null;
let sandboxData: AcademyDataset = createInitialSandboxData();

/* ============================================================================
 * SECURITY & HELPER UTILITIES
 * ========================================================================== */

export function validateGasUrl(rawUrl: string): { valid: boolean; normalized?: string; error?: string } {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'https:') {
      return { valid: false, error: 'Google Apps Script URL must use HTTPS.' };
    }
    const allowedHosts = ['script.google.com', 'script.googleusercontent.com'];
    if (!allowedHosts.includes(parsed.hostname.toLowerCase())) {
      return {
        valid: false,
        error: 'URL host must be script.google.com or script.googleusercontent.com.',
      };
    }
    if (!parsed.pathname.includes('/macros/s/')) {
      return { valid: false, error: 'URL must be a deployed Apps Script Web App (/macros/s/.../exec).' };
    }
    return { valid: true, normalized: parsed.toString() };
  } catch {
    return { valid: false, error: 'Invalid URL format.' };
  }
}

function maskGasUrl(url: string): string | null {
  if (!url) return null;
  try {
    const u = new URL(url);
    const parts = u.pathname.split('/');
    const scriptId = parts[3] || '';
    const maskedId = scriptId.length > 10 ? `${scriptId.slice(0, 6)}...${scriptId.slice(-4)}` : '***';
    return `${u.origin}/macros/s/${maskedId}/exec`;
  } catch {
    return 'configured';
  }
}

function hashPassword(password: string, salt: string): string {
  return crypto.scryptSync(password, salt, 64).toString('hex');
}

function verifyPassword(password: string, salt: string, expectedHex: string): boolean {
  const candidate = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  if (candidate.length !== expected.length) return false;
  return crypto.timingSafeEqual(candidate, expected);
}

function verifyEnvPasscode(candidate: string): boolean {
  const configured = process.env.ADMIN_PASSCODE;
  if (!configured) return false;
  const a = Buffer.from(candidate);
  const b = Buffer.from(configured);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function signSessionPayload(payload: Omit<TokenPayload, 'sid' | 'exp'>): string {
  const fullPayload: TokenPayload = {
    ...payload,
    sid: crypto.randomBytes(12).toString('hex'),
    exp: Date.now() + SESSION_TTL_MS,
  };
  const encoded = Buffer.from(JSON.stringify(fullPayload), 'utf-8').toString('base64url');
  const sig = crypto.createHmac('sha256', getSigningKey()).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

function verifySessionToken(token: string): TokenPayload | null {
  const dotIdx = token.lastIndexOf('.');
  if (dotIdx <= 0) return null;
  const encoded = token.slice(0, dotIdx);
  const sig = token.slice(dotIdx + 1);
  const expectedSig = crypto.createHmac('sha256', getSigningKey()).update(encoded).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf-8')) as TokenPayload;
    if (!parsed || typeof parsed.exp !== 'number' || Date.now() > parsed.exp) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function getSessionFromReq(req: Request): TokenPayload | null {
  const auth = req.headers.authorization || '';
  if (!auth.startsWith('Bearer ')) return null;
  return verifySessionToken(auth.slice(7).trim());
}

function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const sess = getSessionFromReq(req);
  if (!sess) {
    res.status(401).json({ ok: false, error: 'Authentication required. Please sign in.' });
    return;
  }
  (req as Request & { adminSession?: TokenPayload }).adminSession = sess;
  next();
}

function resolveGasUrl(hintOrSessionUrl?: string): string {
  const envUrl = (process.env.GAS_WEB_APP_URL || '').trim();
  if (envUrl) return envUrl;
  if (runtimeGasUrl) return runtimeGasUrl;
  if (hintOrSessionUrl) {
    const check = validateGasUrl(hintOrSessionUrl);
    if (check.valid && check.normalized) return check.normalized;
  }
  return '';
}

async function callGasBackend(
  action: string,
  payload: Record<string, unknown> = {},
  gasSessionToken?: string,
  overrideGasUrl?: string
) {
  const targetUrl = resolveGasUrl(overrideGasUrl);
  if (!targetUrl) {
    throw new Error('Google Apps Script Web App URL is not configured.');
  }
  const check = validateGasUrl(targetUrl);
  if (!check.valid || !check.normalized) {
    throw new Error(check.error || 'Invalid Apps Script URL.');
  }

  const secret = (process.env.GAS_SHARED_SECRET || runtimeGasSecret || '').trim();
  const response = await fetch(check.normalized, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      action,
      payload,
      sessionToken: gasSessionToken || '',
      sharedSecret: secret,
    }),
    redirect: 'follow',
  });

  if (!response.ok) {
    throw new Error(`Google Apps Script returned HTTP ${response.status}`);
  }
  const text = await response.text();
  try {
    return JSON.parse(text);
  } catch {
    throw new Error('Google Apps Script returned non-JSON response. Ensure deployment access is set to "Anyone".');
  }
}

function parseJsonList(val: unknown): string[] {
  if (Array.isArray(val)) return val.map(String);
  if (typeof val === 'string' && val.trim().startsWith('[')) {
    try {
      const parsed = JSON.parse(val);
      return Array.isArray(parsed) ? parsed.map(String) : [];
    } catch {
      return [];
    }
  }
  return [];
}

function normalizeGasDataset(raw: Record<string, unknown>): AcademyDataset {
  const studentsRaw = Array.isArray(raw.students) ? raw.students : [];
  const batchesRaw = Array.isArray(raw.batches) ? raw.batches : [];
  const coursesRaw = Array.isArray(raw.courses) ? raw.courses : [];
  const feesRaw = Array.isArray(raw.fees) ? raw.fees : [];
  const paymentsRaw = Array.isArray(raw.payments) ? raw.payments : [];
  const expensesRaw = Array.isArray(raw.expenses) ? raw.expenses : [];

  return {
    students: studentsRaw.map((s: Record<string, unknown>) => ({
      id: String(s.id || ''),
      studentCode: String(s.studentCode || ''),
      fullName: String(s.fullName || ''),
      photoUrl: String(s.photoUrl || ''),
      mobile: String(s.mobile || ''),
      parentName: String(s.parentName || ''),
      parentMobile: String(s.parentMobile || ''),
      email: String(s.email || ''),
      address: String(s.address || ''),
      dob: String(s.dob || '').slice(0, 10),
      admissionDate: String(s.admissionDate || '').slice(0, 10),
      department: s.department === 'Education' ? 'Education' : 'Music',
      courses: parseJsonList(s.coursesJson ?? s.courses),
      subjects: parseJsonList(s.subjectsJson ?? s.subjects),
      standard: String(s.standard || ''),
      batchIds: parseJsonList(s.batchIdsJson ?? s.batchIds),
      monthlyFees: Number(s.monthlyFees || 0),
      feeDueDay: Number(s.feeDueDay || 5),
      status: (s.status as Student['status']) || 'Active',
      notes: String(s.notes || ''),
      createdAt: String(s.createdAt || ''),
      updatedAt: String(s.updatedAt || ''),
    })),
    courses: coursesRaw.map((c: Record<string, unknown>) => ({
      id: String(c.id || ''),
      name: String(c.name || ''),
      department: c.department === 'Education' ? 'Education' : 'Music',
      category: String(c.category || ''),
      monthlyFee: Number(c.monthlyFee || 0),
      durationMonths: Number(c.durationMonths || 6),
      description: String(c.description || ''),
      status: c.status === 'Archived' ? 'Archived' : 'Active',
      createdAt: String(c.createdAt || ''),
    })),
    enrollments: Array.isArray(raw.enrollments) ? (raw.enrollments as AcademyDataset['enrollments']) : [],
    batches: batchesRaw.map((b: Record<string, unknown>) => ({
      id: String(b.id || ''),
      batchName: String(b.batchName || ''),
      courseId: String(b.courseId || ''),
      department: b.department === 'Education' ? 'Education' : 'Music',
      days: parseJsonList(b.daysJson ?? b.days),
      startTime: String(b.startTime || ''),
      endTime: String(b.endTime || ''),
      maxStudents: Number(b.maxStudents || 10),
      status: (b.status as Batch['status']) || 'Active',
      instructor: String(b.instructor || ''),
      createdAt: String(b.createdAt || ''),
    })),
    fees: feesRaw.map((f: Record<string, unknown>) => ({
      id: String(f.id || ''),
      studentId: String(f.studentId || ''),
      courseId: String(f.courseId || ''),
      billingCycle: (f.billingCycle as FeeRecord['billingCycle']) || 'Monthly',
      periodLabel: String(f.periodLabel || ''),
      baseAmount: Number(f.baseAmount || 0),
      admissionFee: Number(f.admissionFee || 0),
      discount: Number(f.discount || 0),
      totalFee: Number(f.totalFee || 0),
      paidAmount: Number(f.paidAmount || 0),
      pendingAmount: Number(f.pendingAmount || 0),
      dueDate: String(f.dueDate || '').slice(0, 10),
      status: computeFeeStatus(
        Number(f.totalFee || 0),
        Number(f.paidAmount || 0),
        String(f.dueDate || '').slice(0, 10)
      ),
      notes: String(f.notes || ''),
      createdAt: String(f.createdAt || ''),
      updatedAt: String(f.updatedAt || ''),
    })),
    payments: paymentsRaw.map((p: Record<string, unknown>) => ({
      id: String(p.id || ''),
      receiptNumber: String(p.receiptNumber || ''),
      feeId: String(p.feeId || ''),
      studentId: String(p.studentId || ''),
      courseId: String(p.courseId || ''),
      amountReceived: Number(p.amountReceived || 0),
      remainingBalance: Number(p.remainingBalance || 0),
      paymentDate: String(p.paymentDate || '').slice(0, 10),
      paymentMethod: (p.paymentMethod as PaymentTransaction['paymentMethod']) || 'UPI',
      transactionRef: String(p.transactionRef || ''),
      notes: String(p.notes || ''),
      recordedBy: String(p.recordedBy || ''),
      createdAt: String(p.createdAt || ''),
    })),
    attendance: Array.isArray(raw.attendance) ? (raw.attendance as AttendanceRecord[]) : [],
    timetable: Array.isArray(raw.timetable) ? (raw.timetable as TimetableSlot[]) : [],
    reminders: Array.isArray(raw.reminders) ? (raw.reminders as ReminderLog[]) : [],
    expenses: expensesRaw.map((ex: Record<string, unknown>) => ({
      id: String(ex.id || ''),
      title: String(ex.title || ''),
      category: String(ex.category || ''),
      amount: Number(ex.amount || 0),
      expenseDate: String(ex.expenseDate || '').slice(0, 10),
      paymentMethod: (ex.paymentMethod as ExpenseRecord['paymentMethod']) || 'UPI',
      notes: String(ex.notes || ''),
      createdAt: String(ex.createdAt || ''),
    })),
    settings: (raw.settings as AcademyDataset['settings']) || {
      academyName: 'OLIVET TUTORS',
      location: 'Salisbury Park, Pune, Maharashtra, India',
      contactPhone: '9822062881',
      currencySymbol: '₹',
      defaultFeeDueDay: '5',
      reminderOffsets: '3,0,-3,-7',
    },
    activityLogs: Array.isArray(raw.activityLogs) ? (raw.activityLogs as AcademyDataset['activityLogs']) : [],
  };
}

function genId(prefix: string): string {
  return `${prefix}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
}

function logSandboxActivity(actor: string, action: string, entityType: string, entityId: string, summary: string) {
  sandboxData.activityLogs.unshift({
    id: genId('LOG'),
    timestamp: new Date().toISOString(),
    actor,
    action,
    entityType,
    entityId,
    summary,
  });
  if (sandboxData.activityLogs.length > 100) sandboxData.activityLogs.length = 100;
}

function loadCodeGsTemplate(): string {
  const candidates = [
    path.resolve(process.cwd(), 'google-apps-script', 'Code.gs'),
    path.resolve(process.cwd(), '..', '..', 'google-apps-script', 'Code.gs'),
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) {
      return fs.readFileSync(p, 'utf-8');
    }
  }
  throw new Error('Code.gs template file not found');
}

/* ============================================================================
 * EXPRESS APP FACTORY (SHARED BY SERVER.TS & NETLIFY FUNCTION)
 * ========================================================================== */

export function createApiApp(): Express {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  // Normalize Netlify function path prefix if invoked directly
  app.use((req, _res, next) => {
    if (req.url.startsWith('/.netlify/functions/api')) {
      req.url = req.url.replace('/.netlify/functions/api', '/api') || '/api';
    }
    next();
  });

  app.get('/api/gas/template', (_req, res) => {
    try {
      const code = loadCodeGsTemplate();
      res.json({ ok: true, code });
    } catch {
      res.status(500).json({ ok: false, error: 'Unable to load Code.gs template' });
    }
  });

  app.get('/api/status', async (req, res) => {
    const envPasscodeActive = Boolean(process.env.ADMIN_PASSCODE);
    const activeGasUrl = resolveGasUrl(
      typeof req.query.gasUrl === 'string' ? req.query.gasUrl : undefined
    );

    if (activeGasUrl) {
      try {
        const gasRes = await callGasBackend('auth_status', {}, undefined, activeGasUrl);
        const status: BackendConnectionStatus = {
          mode: 'gas',
          gasConfigured: true,
          gasUrlMasked: maskGasUrl(activeGasUrl),
          spreadsheetName: gasRes.spreadsheetName || 'Connected Google Sheet',
          hasAdmin: Boolean(gasRes.hasAdmin),
          envPasscodeActive,
        };
        res.json({ ok: true, status });
        return;
      } catch (err) {
        const status: BackendConnectionStatus = {
          mode: 'gas',
          gasConfigured: true,
          gasUrlMasked: maskGasUrl(activeGasUrl),
          hasAdmin: false,
          envPasscodeActive,
        };
        res.json({
          ok: true,
          status,
          warning: err instanceof Error ? err.message : 'Unable to reach Apps Script endpoint',
        });
        return;
      }
    }

    const status: BackendConnectionStatus = {
      mode: 'sandbox',
      gasConfigured: false,
      gasUrlMasked: null,
      hasAdmin: Boolean(claimedSandboxAdmin) || envPasscodeActive,
      envPasscodeActive,
    };
    res.json({ ok: true, status });
  });

  app.post('/api/setup/gas', async (req, res) => {
    const { webAppUrl, sharedSecret } = req.body || {};
    if (!webAppUrl || typeof webAppUrl !== 'string') {
      res.status(400).json({ ok: false, error: 'Web App URL is required.' });
      return;
    }
    const validation = validateGasUrl(webAppUrl);
    if (!validation.valid || !validation.normalized) {
      res.status(400).json({ ok: false, error: validation.error });
      return;
    }

    const previousUrl = runtimeGasUrl;
    const previousSecret = runtimeGasSecret;
    runtimeGasUrl = validation.normalized;
    if (typeof sharedSecret === 'string' && sharedSecret.trim()) {
      runtimeGasSecret = sharedSecret.trim();
    }

    try {
      const ping = await callGasBackend('auth_status', {}, undefined, validation.normalized);
      if (!ping.ok) {
        runtimeGasUrl = previousUrl;
        runtimeGasSecret = previousSecret;
        res.status(400).json({ ok: false, error: ping.error || 'Apps Script handshake failed.' });
        return;
      }
      res.json({
        ok: true,
        spreadsheetName: ping.spreadsheetName,
        hasAdmin: Boolean(ping.hasAdmin),
        sheetsCount: ping.sheetsCount || 13,
        gasUrlMasked: maskGasUrl(validation.normalized),
        validatedUrl: validation.normalized,
      });
    } catch (err) {
      runtimeGasUrl = previousUrl;
      runtimeGasSecret = previousSecret;
      res.status(400).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Failed to connect to Google Apps Script.',
      });
    }
  });

  app.post('/api/setup/disconnect-gas', requireAuth, (_req, res) => {
    runtimeGasUrl = '';
    runtimeGasSecret = '';
    res.json({ ok: true });
  });

  app.post('/api/auth/claim', async (req, res) => {
    const { mode, username, displayName, password, gasUrlHint } = req.body || {};
    const cleanUser = String(username || 'admin').trim().toLowerCase();
    const cleanName = String(displayName || 'Academy Owner').trim();
    const rawPass = String(password || '');

    if (!cleanUser || rawPass.length < 6) {
      res.status(400).json({ ok: false, error: 'Username and password (min 6 characters) are required.' });
      return;
    }

    const targetGasUrl = resolveGasUrl(typeof gasUrlHint === 'string' ? gasUrlHint : undefined);
    if (mode === 'gas' && targetGasUrl) {
      try {
        const gasRes = await callGasBackend(
          'auth_claim_admin',
          { username: cleanUser, displayName: cleanName, password: rawPass },
          undefined,
          targetGasUrl
        );
        if (!gasRes.ok) {
          res.status(400).json({ ok: false, error: gasRes.error || 'Failed to claim admin account.' });
          return;
        }
        const token = signSessionPayload({
          admin: gasRes.admin,
          mode: 'gas',
          gasSessionToken: gasRes.sessionToken,
          gasUrl: process.env.GAS_WEB_APP_URL ? undefined : targetGasUrl,
        });
        res.json({ ok: true, token, admin: gasRes.admin, mode: 'gas' });
        return;
      } catch (err) {
        res.status(502).json({ ok: false, error: err instanceof Error ? err.message : 'Apps Script error' });
        return;
      }
    }

    if (process.env.ADMIN_PASSCODE) {
      res.status(400).json({ ok: false, error: 'ADMIN_PASSCODE is configured on the server. Use Sign In.' });
      return;
    }
    if (claimedSandboxAdmin) {
      res.status(409).json({ ok: false, error: 'Admin account is already claimed. Please sign in.' });
      return;
    }

    const salt = crypto.randomBytes(16).toString('hex');
    claimedSandboxAdmin = {
      id: 'ADM-OWNER',
      username: cleanUser,
      displayName: cleanName,
      role: 'Owner',
      salt,
      passwordHash: hashPassword(rawPass, salt),
    };
    const adminSummary: AdminUserSummary = {
      id: claimedSandboxAdmin.id,
      username: claimedSandboxAdmin.username,
      displayName: claimedSandboxAdmin.displayName,
      role: claimedSandboxAdmin.role,
    };
    const token = signSessionPayload({ admin: adminSummary, mode: 'sandbox' });
    res.json({ ok: true, token, admin: adminSummary, mode: 'sandbox' });
  });

  app.post('/api/auth/login', async (req, res) => {
    const { mode, username, password, gasUrlHint } = req.body || {};
    const cleanUser = String(username || '').trim().toLowerCase();
    const rawPass = String(password || '');

    if (!cleanUser || !rawPass) {
      res.status(400).json({ ok: false, error: 'Username and password are required.' });
      return;
    }

    const targetGasUrl = resolveGasUrl(typeof gasUrlHint === 'string' ? gasUrlHint : undefined);
    if (mode === 'gas' && targetGasUrl) {
      try {
        const gasRes = await callGasBackend(
          'auth_login',
          { username: cleanUser, password: rawPass },
          undefined,
          targetGasUrl
        );
        if (!gasRes.ok) {
          res.status(401).json({ ok: false, error: gasRes.error || 'Invalid credentials.' });
          return;
        }
        const token = signSessionPayload({
          admin: gasRes.admin,
          mode: 'gas',
          gasSessionToken: gasRes.sessionToken,
          gasUrl: process.env.GAS_WEB_APP_URL ? undefined : targetGasUrl,
        });
        res.json({ ok: true, token, admin: gasRes.admin, mode: 'gas' });
        return;
      } catch (err) {
        res.status(502).json({ ok: false, error: err instanceof Error ? err.message : 'Apps Script error' });
        return;
      }
    }

    if (process.env.ADMIN_PASSCODE) {
      if (!verifyEnvPasscode(rawPass)) {
        res.status(401).json({ ok: false, error: 'Invalid admin credentials.' });
        return;
      }
      const adminSummary: AdminUserSummary = {
        id: 'ADM-ENV',
        username: cleanUser || 'admin',
        displayName: 'Academy Owner',
        role: 'Owner',
      };
      const token = signSessionPayload({ admin: adminSummary, mode: 'sandbox' });
      res.json({ ok: true, token, admin: adminSummary, mode: 'sandbox' });
      return;
    }

    if (!claimedSandboxAdmin) {
      res.status(400).json({ ok: false, error: 'No admin account claimed yet. Please set your initial admin password.' });
      return;
    }

    if (
      claimedSandboxAdmin.username !== cleanUser ||
      !verifyPassword(rawPass, claimedSandboxAdmin.salt, claimedSandboxAdmin.passwordHash)
    ) {
      res.status(401).json({ ok: false, error: 'Invalid username or password.' });
      return;
    }

    const adminSummary: AdminUserSummary = {
      id: claimedSandboxAdmin.id,
      username: claimedSandboxAdmin.username,
      displayName: claimedSandboxAdmin.displayName,
      role: claimedSandboxAdmin.role,
    };
    const token = signSessionPayload({ admin: adminSummary, mode: 'sandbox' });
    res.json({ ok: true, token, admin: adminSummary, mode: 'sandbox' });
  });

  app.post('/api/auth/logout', async (req, res) => {
    const sess = getSessionFromReq(req);
    if (sess?.mode === 'gas' && sess.gasSessionToken) {
      const targetUrl = resolveGasUrl(sess.gasUrl);
      if (targetUrl) {
        callGasBackend('auth_logout', {}, sess.gasSessionToken, targetUrl).catch(() => {});
      }
    }
    res.json({ ok: true });
  });

  app.get('/api/auth/me', requireAuth, (req, res) => {
    const sess = (req as Request & { adminSession: TokenPayload }).adminSession;
    res.json({ ok: true, admin: sess.admin, mode: sess.mode });
  });

  app.get('/api/academy/bootstrap', requireAuth, async (req, res) => {
    const sess = (req as Request & { adminSession: TokenPayload }).adminSession;
    if (sess.mode === 'gas') {
      try {
        const gasRes = await callGasBackend(
          'get_bootstrap_data',
          {},
          sess.gasSessionToken,
          sess.gasUrl
        );
        if (!gasRes.ok) {
          res.status(gasRes.code === 'UNAUTHORIZED' ? 401 : 400).json(gasRes);
          return;
        }
        res.json({ ok: true, mode: 'gas', data: normalizeGasDataset(gasRes.data) });
        return;
      } catch (err) {
        res.status(502).json({
          ok: false,
          error: err instanceof Error ? err.message : 'Failed to fetch from Google Sheets',
        });
        return;
      }
    }

    sandboxData.fees = sandboxData.fees.map((f) => ({
      ...f,
      status: computeFeeStatus(f.totalFee, f.paidAmount, f.dueDate),
    }));
    res.json({ ok: true, mode: 'sandbox', data: sandboxData });
  });

  app.post('/api/academy/action', requireAuth, async (req, res) => {
    const sess = (req as Request & { adminSession: TokenPayload }).adminSession;
    const { action, payload } = req.body || {};
    if (!action || typeof action !== 'string') {
      res.status(400).json({ ok: false, error: 'Action name is required.' });
      return;
    }

    if (sess.mode === 'gas') {
      try {
        const gasRes = await callGasBackend(
          action,
          payload || {},
          sess.gasSessionToken,
          sess.gasUrl
        );
        if (!gasRes.ok) {
          res.status(gasRes.code === 'UNAUTHORIZED' ? 401 : 400).json(gasRes);
          return;
        }
        res.json(gasRes);
        return;
      } catch (err) {
        res.status(502).json({
          ok: false,
          error: err instanceof Error ? err.message : 'Google Apps Script error',
        });
        return;
      }
    }

    try {
      const result = executeSandboxAction(action, payload || {}, sess.admin.displayName);
      res.json(result);
    } catch (err) {
      res.status(400).json({ ok: false, error: err instanceof Error ? err.message : 'Action failed' });
    }
  });

  return app;
}

function executeSandboxAction(action: string, p: Record<string, unknown>, actor: string): Record<string, unknown> {
  const now = new Date().toISOString();

  switch (action) {
    case 'sandbox_reset': {
      sandboxData = createInitialSandboxData();
      return { ok: true, message: 'Sandbox data restored to default sample dataset.' };
    }

    case 'sandbox_clear': {
      sandboxData = {
        ...createInitialSandboxData(),
        students: [],
        enrollments: [],
        fees: [],
        payments: [],
        attendance: [],
        reminders: [],
        expenses: [],
        activityLogs: [],
      };
      return { ok: true, message: 'Sandbox cleared for fresh data entry.' };
    }

    case 'save_student': {
      const fullName = String(p.fullName || '').trim();
      const mobile = String(p.mobile || '').trim();
      if (!fullName || !mobile) throw new Error('Student full name and mobile number are required.');

      const existingIdx = p.id ? sandboxData.students.findIndex((s) => s.id === p.id) : -1;
      const id = existingIdx >= 0 ? String(p.id) : genId('STU');
      const studentCode =
        String(p.studentCode || '') ||
        `OT-${String(1001 + sandboxData.students.length).padStart(4, '0')}`;

      const record: Student = {
        id,
        studentCode,
        fullName,
        photoUrl: String(p.photoUrl || ''),
        mobile,
        parentName: String(p.parentName || '').trim(),
        parentMobile: String(p.parentMobile || '').trim(),
        email: String(p.email || '').trim(),
        address: String(p.address || '').trim(),
        dob: String(p.dob || ''),
        admissionDate: String(p.admissionDate || now.slice(0, 10)),
        department: p.department === 'Education' ? 'Education' : 'Music',
        courses: Array.isArray(p.courses) ? p.courses.map(String) : [],
        subjects: Array.isArray(p.subjects) ? p.subjects.map(String) : [],
        standard: String(p.standard || ''),
        batchIds: Array.isArray(p.batchIds) ? p.batchIds.map(String) : [],
        monthlyFees: Number(p.monthlyFees || 0),
        feeDueDay: Number(p.feeDueDay || 5),
        status: (p.status as Student['status']) || 'Active',
        notes: String(p.notes || ''),
        createdAt: existingIdx >= 0 ? sandboxData.students[existingIdx].createdAt : now,
        updatedAt: now,
      };

      if (existingIdx >= 0) {
        sandboxData.students[existingIdx] = record;
        logSandboxActivity(actor, 'UPDATE_STUDENT', 'Students', id, `Updated student ${record.fullName}`);
      } else {
        sandboxData.students.unshift(record);
        logSandboxActivity(actor, 'ADD_STUDENT', 'Students', id, `Registered student ${record.fullName}`);
      }
      return { ok: true, student: record };
    }

    case 'archive_student': {
      const id = String(p.id || '');
      const st = sandboxData.students.find((s) => s.id === id);
      if (!st) throw new Error('Student not found.');
      st.status = 'Archived';
      st.updatedAt = now;
      logSandboxActivity(actor, 'ARCHIVE_STUDENT', 'Students', id, `Archived ${st.fullName}`);
      return { ok: true };
    }

    case 'save_course': {
      const name = String(p.name || '').trim();
      if (!name) throw new Error('Course name is required.');
      const existingIdx = p.id ? sandboxData.courses.findIndex((c) => c.id === p.id) : -1;
      const record: Course = {
        id: existingIdx >= 0 ? String(p.id) : genId('CRS'),
        name,
        department: p.department === 'Education' ? 'Education' : 'Music',
        category: String(p.category || ''),
        monthlyFee: Number(p.monthlyFee || 0),
        durationMonths: Number(p.durationMonths || 6),
        description: String(p.description || ''),
        status: p.status === 'Archived' ? 'Archived' : 'Active',
        createdAt: existingIdx >= 0 ? sandboxData.courses[existingIdx].createdAt : now,
      };
      if (existingIdx >= 0) {
        sandboxData.courses[existingIdx] = record;
        logSandboxActivity(actor, 'UPDATE_COURSE', 'Courses', record.id, `Updated course ${record.name}`);
      } else {
        sandboxData.courses.unshift(record);
        logSandboxActivity(actor, 'ADD_COURSE', 'Courses', record.id, `Added course ${record.name}`);
      }
      return { ok: true, course: record };
    }

    case 'archive_course': {
      const c = sandboxData.courses.find((item) => item.id === p.id);
      if (!c) throw new Error('Course not found.');
      c.status = 'Archived';
      logSandboxActivity(actor, 'ARCHIVE_COURSE', 'Courses', c.id, `Archived ${c.name}`);
      return { ok: true };
    }

    case 'save_batch': {
      const batchName = String(p.batchName || '').trim();
      const courseId = String(p.courseId || '');
      if (!batchName || !courseId) throw new Error('Batch name and course are required.');
      const existingIdx = p.id ? sandboxData.batches.findIndex((b) => b.id === p.id) : -1;
      const record: Batch = {
        id: existingIdx >= 0 ? String(p.id) : genId('BCH'),
        batchName,
        courseId,
        department: p.department === 'Education' ? 'Education' : 'Music',
        days: Array.isArray(p.days) ? p.days.map(String) : [],
        startTime: String(p.startTime || '16:00'),
        endTime: String(p.endTime || '17:00'),
        maxStudents: Number(p.maxStudents || 12),
        status: (p.status as Batch['status']) || 'Active',
        instructor: String(p.instructor || 'Academy Faculty'),
        createdAt: existingIdx >= 0 ? sandboxData.batches[existingIdx].createdAt : now,
      };
      if (existingIdx >= 0) {
        sandboxData.batches[existingIdx] = record;
        logSandboxActivity(actor, 'UPDATE_BATCH', 'Batches', record.id, `Updated batch ${record.batchName}`);
      } else {
        sandboxData.batches.unshift(record);
        logSandboxActivity(actor, 'ADD_BATCH', 'Batches', record.id, `Created batch ${record.batchName}`);
      }
      return { ok: true, batch: record };
    }

    case 'save_fee': {
      const studentId = String(p.studentId || '');
      const courseId = String(p.courseId || '');
      if (!studentId || !courseId) throw new Error('Student and course are required.');
      const baseAmount = Number(p.baseAmount || 0);
      const admissionFee = Number(p.admissionFee || 0);
      const discount = Number(p.discount || 0);
      const totalFee = Math.max(0, baseAmount + admissionFee - discount);
      const existingIdx = p.id ? sandboxData.fees.findIndex((f) => f.id === p.id) : -1;
      const paidAmount = existingIdx >= 0 ? sandboxData.fees[existingIdx].paidAmount : Number(p.paidAmount || 0);
      const pendingAmount = Math.max(0, totalFee - paidAmount);
      const dueDate = String(p.dueDate || now.slice(0, 10));

      const record: FeeRecord = {
        id: existingIdx >= 0 ? String(p.id) : genId('FEE'),
        studentId,
        courseId,
        billingCycle: (p.billingCycle as FeeRecord['billingCycle']) || 'Monthly',
        periodLabel: String(p.periodLabel || ''),
        baseAmount,
        admissionFee,
        discount,
        totalFee,
        paidAmount,
        pendingAmount,
        dueDate,
        status: computeFeeStatus(totalFee, paidAmount, dueDate),
        notes: String(p.notes || ''),
        createdAt: existingIdx >= 0 ? sandboxData.fees[existingIdx].createdAt : now,
        updatedAt: now,
      };
      if (existingIdx >= 0) {
        sandboxData.fees[existingIdx] = record;
      } else {
        sandboxData.fees.unshift(record);
      }
      logSandboxActivity(actor, 'SAVE_FEE', 'Fees', record.id, `Fee ₹${record.totalFee} due ${record.dueDate}`);
      return { ok: true, fee: record };
    }

    case 'record_payment': {
      const amount = Number(p.amountReceived || 0);
      const feeId = String(p.feeId || '');
      const fee = sandboxData.fees.find((f) => f.id === feeId);
      if (!fee) throw new Error('Fee record not found.');
      if (amount <= 0) throw new Error('Payment amount must be greater than zero.');
      if (amount > fee.pendingAmount) {
        throw new Error(`Payment amount exceeds pending balance (₹${fee.pendingAmount}).`);
      }
      fee.paidAmount += amount;
      fee.pendingAmount = Math.max(0, fee.totalFee - fee.paidAmount);
      fee.status = computeFeeStatus(fee.totalFee, fee.paidAmount, fee.dueDate);
      fee.updatedAt = now;

      const paymentDate = String(p.paymentDate || now.slice(0, 10));
      const ym = paymentDate.slice(0, 7).replace('-', '');
      const receiptNumber = `OT-RCT-${ym}-${String(sandboxData.payments.length + 1).padStart(4, '0')}`;

      const payment: PaymentTransaction = {
        id: genId('PAY'),
        receiptNumber,
        feeId: fee.id,
        studentId: fee.studentId,
        courseId: fee.courseId,
        amountReceived: amount,
        remainingBalance: fee.pendingAmount,
        paymentDate,
        paymentMethod: (p.paymentMethod as PaymentTransaction['paymentMethod']) || 'UPI',
        transactionRef: String(p.transactionRef || ''),
        notes: String(p.notes || ''),
        recordedBy: actor,
        createdAt: now,
      };
      sandboxData.payments.unshift(payment);
      logSandboxActivity(actor, 'RECORD_PAYMENT', 'Payments', payment.id, `Receipt ${receiptNumber} · ₹${amount}`);
      return { ok: true, payment };
    }

    case 'mark_attendance': {
      const entries = Array.isArray(p.entries) ? p.entries : [];
      if (entries.length === 0) throw new Error('No attendance entries provided.');
      let count = 0;
      for (const raw of entries) {
        const entry = raw as {
          studentId: string;
          batchId: string;
          date: string;
          status: AttendanceRecord['status'];
          remarks?: string;
        };
        const existing = sandboxData.attendance.find(
          (a) => a.studentId === entry.studentId && a.batchId === entry.batchId && a.date === entry.date
        );
        if (existing) {
          existing.status = entry.status;
          existing.remarks = String(entry.remarks || '');
          existing.markedBy = actor;
        } else {
          sandboxData.attendance.unshift({
            id: genId('ATT'),
            date: entry.date,
            batchId: entry.batchId,
            studentId: entry.studentId,
            status: entry.status,
            remarks: String(entry.remarks || ''),
            markedBy: actor,
            createdAt: now,
          });
        }
        count++;
      }
      logSandboxActivity(actor, 'MARK_ATTENDANCE', 'Attendance', `${count}`, `Saved ${count} attendance records`);
      return { ok: true, count };
    }

    case 'save_timetable_slot': {
      const existingIdx = p.id ? sandboxData.timetable.findIndex((t) => t.id === p.id) : -1;
      const slot: TimetableSlot = {
        id: existingIdx >= 0 ? String(p.id) : genId('TTB'),
        dayOfWeek: String(p.dayOfWeek || 'Monday'),
        batchId: String(p.batchId || ''),
        courseId: String(p.courseId || ''),
        title: String(p.title || ''),
        department: p.department === 'Education' ? 'Education' : 'Music',
        startTime: String(p.startTime || '16:00'),
        endTime: String(p.endTime || '17:00'),
        room: String(p.room || 'Studio A'),
        status: (p.status as TimetableSlot['status']) || 'Scheduled',
        rescheduledDate: String(p.rescheduledDate || ''),
        notes: String(p.notes || ''),
      };
      if (existingIdx >= 0) {
        sandboxData.timetable[existingIdx] = slot;
      } else {
        sandboxData.timetable.push(slot);
      }
      logSandboxActivity(actor, 'SAVE_TIMETABLE', 'Timetable', slot.id, `${slot.dayOfWeek} · ${slot.title} (${slot.status})`);
      return { ok: true, slot };
    }

    case 'log_reminder': {
      const reminder: ReminderLog = {
        id: genId('REM'),
        feeId: String(p.feeId || ''),
        studentId: String(p.studentId || ''),
        channel: p.channel === 'SMS' ? 'SMS' : 'WhatsApp',
        triggerType: (p.triggerType as ReminderLog['triggerType']) || 'Manual',
        scheduledFor: String(p.scheduledFor || now.slice(0, 10)),
        sentAt: now,
        status: 'Sent',
        messageBody: String(p.messageBody || ''),
        createdAt: now,
      };
      sandboxData.reminders.unshift(reminder);
      logSandboxActivity(actor, 'LOG_REMINDER', 'Reminders', reminder.id, `WhatsApp reminder sent to ${reminder.studentId}`);
      return { ok: true, reminder };
    }

    case 'process_scheduled_reminders': {
      const todayStr = now.slice(0, 10);
      const todayMs = new Date(`${todayStr}T00:00:00Z`).getTime();
      let queuedCount = 0;

      for (const fee of sandboxData.fees) {
        if (fee.pendingAmount <= 0 || !fee.dueDate) continue;
        const dueMs = new Date(`${fee.dueDate}T00:00:00Z`).getTime();
        const diffDays = Math.round((dueMs - todayMs) / 86400000);
        let triggerType: ReminderLog['triggerType'] | null = null;
        if (diffDays === 3) triggerType = '3_DAYS_BEFORE';
        else if (diffDays === 0) triggerType = 'ON_DUE_DATE';
        else if (diffDays === -3) triggerType = '3_DAYS_OVERDUE';
        else if (diffDays === -7) triggerType = '7_DAYS_OVERDUE';
        if (!triggerType) continue;

        const exists = sandboxData.reminders.some(
          (r) => r.feeId === fee.id && r.triggerType === triggerType && r.scheduledFor === todayStr
        );
        if (exists) continue;

        const st = sandboxData.students.find((s) => s.id === fee.studentId);
        const crs = sandboxData.courses.find((c) => c.id === fee.courseId);
        const msg = `Dear Parent,\n\nThis is a friendly reminder from Olivet Tutors.\n\nYour child's monthly tuition fee is due.\n\nStudent: ${st?.fullName || 'Student'}\nCourse: ${crs?.name || 'Tuition'}\nPending Amount: ₹${fee.pendingAmount}\nDue Date: ${fee.dueDate}\n\nKindly complete the payment.\n\nThank you,\nOlivet Tutors.`;

        sandboxData.reminders.unshift({
          id: genId('REM'),
          feeId: fee.id,
          studentId: fee.studentId,
          channel: 'WhatsApp',
          triggerType,
          scheduledFor: todayStr,
          sentAt: '',
          status: 'Queued',
          messageBody: msg,
          createdAt: now,
        });
        queuedCount++;
      }
      logSandboxActivity(actor, 'PROCESS_REMINDERS', 'Reminders', todayStr, `Processed schedule: ${queuedCount} reminders queued`);
      return { ok: true, queuedCount };
    }

    case 'save_expense': {
      const title = String(p.title || '').trim();
      const amount = Number(p.amount || 0);
      if (!title || amount <= 0) throw new Error('Expense title and positive amount are required.');
      const exp: ExpenseRecord = {
        id: p.id ? String(p.id) : genId('EXP'),
        title,
        category: String(p.category || 'Operations'),
        amount,
        expenseDate: String(p.expenseDate || now.slice(0, 10)),
        paymentMethod: (p.paymentMethod as ExpenseRecord['paymentMethod']) || 'UPI',
        notes: String(p.notes || ''),
        createdAt: now,
      };
      sandboxData.expenses.unshift(exp);
      logSandboxActivity(actor, 'SAVE_EXPENSE', 'Expenses', exp.id, `${exp.title} · ₹${exp.amount}`);
      return { ok: true, expense: exp };
    }

    case 'save_settings': {
      sandboxData.settings = {
        ...sandboxData.settings,
        ...(p as Partial<AcademyDataset['settings']>),
      };
      logSandboxActivity(actor, 'UPDATE_SETTINGS', 'Settings', 'ACADEMY', 'Updated academy settings');
      return { ok: true, settings: sandboxData.settings };
    }

    default:
      throw new Error(`Unknown action: ${action}`);
  }
}
