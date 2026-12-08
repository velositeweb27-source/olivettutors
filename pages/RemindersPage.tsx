import React, { useMemo, useState } from 'react';
import { MessageSquare, Send, RefreshCw, Clock, AlertTriangle, CheckCircle2 } from 'lucide-react';
import type { AcademyDataset, FeeRecord } from '../shared/types';
import {
  executeAcademyAction,
  formatDisplayDate,
  formatINR,
  sanitizePhoneForWhatsApp,
} from '../lib/api';
import { Modal } from '../components/Modal';

interface RemindersPageProps {
  data: AcademyDataset;
  onRefresh: () => Promise<void>;
  onNotify: (type: 'success' | 'error' | 'info', msg: string) => void;
}

export const RemindersPage: React.FC<RemindersPageProps> = ({ data, onRefresh, onNotify }) => {
  const [activeBucket, setActiveBucket] = useState<'all' | 'due_today' | 'overdue' | 'upcoming' | 'history'>('all');
  const [composeFee, setComposeFee] = useState<FeeRecord | null>(null);
  const [messageText, setMessageText] = useState('');
  const [processing, setProcessing] = useState(false);

  const todayStr = new Date().toISOString().slice(0, 10);

  const pendingFees = useMemo(
    () => data.fees.filter((f) => f.pendingAmount > 0).sort((a, b) => a.dueDate.localeCompare(b.dueDate)),
    [data.fees]
  );

  const dueToday = useMemo(
    () => pendingFees.filter((f) => f.dueDate === todayStr),
    [pendingFees, todayStr]
  );

  const overdue = useMemo(
    () => pendingFees.filter((f) => f.dueDate < todayStr),
    [pendingFees, todayStr]
  );

  const upcoming = useMemo(
    () => pendingFees.filter((f) => f.dueDate > todayStr),
    [pendingFees, todayStr]
  );

  const buildWhatsAppMessage = (fee: FeeRecord) => {
    const st = data.students.find((s) => s.id === fee.studentId);
    const crs = data.courses.find((c) => c.id === fee.courseId);
    return `Dear Parent,\n\nThis is a friendly reminder from Olivet Tutors.\n\nYour child's monthly tuition fee is due.\n\nStudent: ${
      st?.fullName || fee.studentId
    }\nCourse: ${crs?.name || fee.courseId}\nPending Amount: ₹${fee.pendingAmount}\nDue Date: ${formatDisplayDate(
      fee.dueDate
    )}\n\nKindly complete the payment.\n\nThank you,\nOlivet Tutors.`;
  };

  const openCompose = (fee: FeeRecord) => {
    setComposeFee(fee);
    setMessageText(buildWhatsAppMessage(fee));
  };

  const handleSendWhatsApp = async () => {
    if (!composeFee) return;
    const st = data.students.find((s) => s.id === composeFee.studentId);
    const phone = sanitizePhoneForWhatsApp(st?.parentMobile || st?.mobile || '');
    const waUrl = `https://wa.me/${phone}?text=${encodeURIComponent(messageText)}`;

    try {
      await executeAcademyAction('log_reminder', {
        feeId: composeFee.id,
        studentId: composeFee.studentId,
        channel: 'WhatsApp',
        triggerType: 'Manual',
        scheduledFor: todayStr,
        status: 'Sent',
        messageBody: messageText,
      });
      await onRefresh();
      // Open WhatsApp link in new tab via anchor click to avoid popup blockers
      const link = document.createElement('a');
      link.href = waUrl;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.click();
      setComposeFee(null);
      onNotify('success', 'WhatsApp reminder opened and logged.');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to log reminder.');
    }
  };

  const handleRunSchedule = async () => {
    setProcessing(true);
    try {
      const res = await executeAcademyAction<{ ok: boolean; queuedCount: number }>(
        'process_scheduled_reminders',
        {}
      );
      await onRefresh();
      onNotify(
        'success',
        `Scheduled check complete: ${res.queuedCount || 0} reminders queued for today's offsets.`
      );
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Reminder check failed.');
    } finally {
      setProcessing(false);
    }
  };

  const listToDisplay =
    activeBucket === 'due_today'
      ? dueToday
      : activeBucket === 'overdue'
      ? overdue
      : activeBucket === 'upcoming'
      ? upcoming
      : pendingFees;

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#0B192C]">Fee Reminders</h1>
          <p className="text-xs sm:text-sm text-slate-500">
            Schedule: 3 days before · On due date · 3 &amp; 7 days overdue
          </p>
        </div>
        <button
          type="button"
          onClick={handleRunSchedule}
          disabled={processing}
          className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-lg bg-[#0B192C] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#132945] disabled:opacity-60"
        >
          <RefreshCw className={`w-4 h-4 text-[#C89B3C] ${processing ? 'animate-spin' : ''}`} />
          Run Scheduled Check
        </button>
      </div>

      {/* Buckets Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs text-slate-500">Due Today</span>
            <Clock className="w-4 h-4 text-amber-600" />
          </div>
          <p className="text-xl font-bold font-mono-num text-[#0B192C] mt-1">{dueToday.length}</p>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs text-slate-500">Overdue</span>
            <AlertTriangle className="w-4 h-4 text-red-600" />
          </div>
          <p className="text-xl font-bold font-mono-num text-red-600 mt-1">{overdue.length}</p>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs text-slate-500">Upcoming</span>
            <MessageSquare className="w-4 h-4 text-[#0B192C]" />
          </div>
          <p className="text-xl font-bold font-mono-num text-[#0B192C] mt-1">{upcoming.length}</p>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs text-slate-500">Sent / Logged</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="text-xl font-bold font-mono-num text-emerald-700 mt-1">{data.reminders.length}</p>
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="flex items-center gap-1 overflow-x-auto p-1 bg-slate-200/70 rounded-lg w-full sm:w-fit">
        {(
          [
            { id: 'all', label: `All Pending (${pendingFees.length})` },
            { id: 'due_today', label: `Due Today (${dueToday.length})` },
            { id: 'overdue', label: `Overdue (${overdue.length})` },
            { id: 'upcoming', label: `Upcoming (${upcoming.length})` },
            { id: 'history', label: `History (${data.reminders.length})` },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setActiveBucket(t.id)}
            className={`min-h-[38px] px-3 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap ${
              activeBucket === t.id ? 'bg-white text-[#0B192C] shadow-xs' : 'text-slate-600'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {activeBucket === 'history' ? (
        <div className="bg-white rounded-xl border border-slate-200 divide-y divide-slate-100">
          {data.reminders.length === 0 ? (
            <p className="p-8 text-center text-sm text-slate-500">No reminders sent or queued yet.</p>
          ) : (
            data.reminders.map((rem) => {
              const st = data.students.find((s) => s.id === rem.studentId);
              return (
                <div key={rem.id} className="p-4 space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-[#0B192C]">
                      {st?.fullName || rem.studentId} · {rem.channel} ({rem.triggerType})
                    </span>
                    <span
                      className={`font-semibold ${
                        rem.status === 'Sent' ? 'text-emerald-700' : 'text-amber-700'
                      }`}
                    >
                      {rem.status} · {formatDisplayDate(rem.scheduledFor)}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 whitespace-pre-line">{rem.messageBody}</p>
                </div>
              );
            })
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {listToDisplay.length === 0 ? (
            <div className="md:col-span-2 bg-white rounded-xl border border-slate-200 p-8 text-center text-sm text-slate-500">
              No pending fees in this category.
            </div>
          ) : (
            listToDisplay.map((fee) => {
              const st = data.students.find((s) => s.id === fee.studentId);
              const crs = data.courses.find((c) => c.id === fee.courseId);
              const isOverdue = fee.dueDate < todayStr;
              return (
                <div key={fee.id} className="bg-white rounded-xl border border-slate-200 p-4 flex flex-col justify-between gap-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-base font-bold text-[#0B192C]">{st?.fullName || fee.studentId}</p>
                      <p className="text-xs text-slate-500">
                        {crs?.name || fee.courseId} · Parent: {st?.parentName || '—'} (
                        <span className="font-mono-num">{st?.parentMobile || st?.mobile}</span>)
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-base font-bold font-mono-num text-[#0B192C]">
                        {formatINR(fee.pendingAmount)}
                      </p>
                      <p className={`text-xs font-semibold ${isOverdue ? 'text-red-600' : 'text-amber-700'}`}>
                        Due {formatDisplayDate(fee.dueDate)}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => openCompose(fee)}
                    className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-700 text-white text-xs sm:text-sm font-semibold hover:bg-emerald-800 transition-colors"
                  >
                    <Send className="w-4 h-4" />
                    Send WhatsApp Reminder
                  </button>
                </div>
              );
            })
          )}
        </div>
      )}

      <Modal
        open={Boolean(composeFee)}
        onClose={() => setComposeFee(null)}
        title="WhatsApp Fee Reminder"
        subtitle="Review pre-filled message before opening WhatsApp"
        maxWidth="max-w-lg"
      >
        <div className="space-y-4">
          <textarea
            rows={10}
            value={messageText}
            onChange={(e) => setMessageText(e.target.value)}
            className="w-full rounded-lg border border-slate-300 p-3 text-sm leading-relaxed"
          />
          <p className="text-xs text-slate-500">
            Clicking below opens WhatsApp with this message pre-filled for the parent and records the reminder in Google Sheets. Automated background sending requires WhatsApp Business API credentials in Settings.
          </p>
          <div className="flex gap-3">
            <button
              type="button"
              onClick={() => setComposeFee(null)}
              className="flex-1 min-h-[44px] rounded-lg border border-slate-300 text-sm font-semibold"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSendWhatsApp}
              className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-700 text-white text-sm font-semibold hover:bg-emerald-800"
            >
              <Send className="w-4 h-4" />
              Open WhatsApp &amp; Log
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
