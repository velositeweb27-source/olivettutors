import React, { useMemo, useState } from 'react';
import { Plus, Search, CreditCard } from 'lucide-react';
import type { AcademyDataset, BillingCycle, FeeRecord } from '../shared/types';
import { executeAcademyAction, formatDisplayDate, formatINR } from '../lib/api';
import { Modal } from '../components/Modal';

interface FeesPageProps {
  data: AcademyDataset;
  onRefresh: () => Promise<void>;
  onNotify: (type: 'success' | 'error' | 'info', msg: string) => void;
  onCollectPayment: (fee: FeeRecord) => void;
}

const CYCLES: BillingCycle[] = ['Monthly', 'Quarterly', 'Half-Yearly', 'Annual', 'Custom'];

export const FeesPage: React.FC<FeesPageProps> = ({
  data,
  onRefresh,
  onNotify,
  onCollectPayment,
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('All');
  const [formOpen, setFormOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  // Fee Form state
  const [studentId, setStudentId] = useState(data.students[0]?.id || '');
  const [courseId, setCourseId] = useState(data.courses[0]?.id || '');
  const [billingCycle, setBillingCycle] = useState<BillingCycle>('Monthly');
  const [periodLabel, setPeriodLabel] = useState(
    new Date().toLocaleString('en-IN', { month: 'long', year: 'numeric' })
  );
  const [baseAmount, setBaseAmount] = useState(2000);
  const [admissionFee, setAdmissionFee] = useState(0);
  const [discount, setDiscount] = useState(0);
  const [dueDate, setDueDate] = useState(new Date().toISOString().slice(0, 10));
  const [notes, setNotes] = useState('');

  const openNewFee = () => {
    const firstSt = data.students.find((s) => s.status !== 'Archived');
    const stId = firstSt?.id || '';
    const cId = firstSt?.courses[0] || data.courses[0]?.id || '';
    const crs = data.courses.find((c) => c.id === cId);
    setStudentId(stId);
    setCourseId(cId);
    setBillingCycle('Monthly');
    setBaseAmount(firstSt?.monthlyFees || crs?.monthlyFee || 2000);
    setAdmissionFee(0);
    setDiscount(0);
    setDueDate(new Date().toISOString().slice(0, 10));
    setNotes('');
    setFormOpen(true);
  };

  const handleCycleChange = (cycle: BillingCycle, currentCourseId: string) => {
    setBillingCycle(cycle);
    const crs = data.courses.find((c) => c.id === currentCourseId);
    const st = data.students.find((s) => s.id === studentId);
    const monthly = st?.monthlyFees || crs?.monthlyFee || 2000;
    if (cycle === 'Monthly') setBaseAmount(monthly);
    else if (cycle === 'Quarterly') setBaseAmount(monthly * 3);
    else if (cycle === 'Half-Yearly') setBaseAmount(monthly * 6);
    else if (cycle === 'Annual') setBaseAmount(monthly * 12);
  };

  const computedTotal = Math.max(0, Number(baseAmount || 0) + Number(admissionFee || 0) - Number(discount || 0));

  const handleSaveFee = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!studentId || !courseId) {
      onNotify('error', 'Select a student and course.');
      return;
    }
    setSaving(true);
    try {
      await executeAcademyAction('save_fee', {
        studentId,
        courseId,
        billingCycle,
        periodLabel: periodLabel.trim(),
        baseAmount: Number(baseAmount),
        admissionFee: Number(admissionFee),
        discount: Number(discount),
        dueDate,
        notes: notes.trim(),
      });
      await onRefresh();
      setFormOpen(false);
      onNotify('success', 'Fee invoice generated.');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to create fee record.');
    } finally {
      setSaving(false);
    }
  };

  const totals = useMemo(() => {
    const billed = data.fees.reduce((s, f) => s + Number(f.totalFee || 0), 0);
    const collected = data.fees.reduce((s, f) => s + Number(f.paidAmount || 0), 0);
    const pending = data.fees.reduce((s, f) => s + Number(f.pendingAmount || 0), 0);
    const overdue = data.fees
      .filter((f) => f.status === 'Overdue')
      .reduce((s, f) => s + Number(f.pendingAmount || 0), 0);
    return { billed, collected, pending, overdue };
  }, [data.fees]);

  const filteredFees = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.fees.filter((f) => {
      if (statusFilter !== 'All' && f.status !== statusFilter) return false;
      if (q) {
        const st = data.students.find((s) => s.id === f.studentId);
        const crs = data.courses.find((c) => c.id === f.courseId);
        const hay = `${st?.fullName || ''} ${st?.studentCode || ''} ${crs?.name || ''} ${f.periodLabel}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [data.fees, data.students, data.courses, search, statusFilter]);

  const statusColor = (status: FeeRecord['status']) => {
    if (status === 'Paid') return 'text-emerald-700';
    if (status === 'Overdue') return 'text-red-600';
    return 'text-amber-700';
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#0B192C]">Fees Management</h1>
          <p className="text-xs sm:text-sm text-slate-500">
            Track monthly, quarterly, annual, admission &amp; custom fee balances
          </p>
        </div>
        <button
          type="button"
          onClick={openNewFee}
          className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-lg bg-[#0B192C] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#132945]"
        >
          <Plus className="w-4 h-4 text-[#C89B3C]" />
          Create Fee Invoice
        </button>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <p className="text-xs text-slate-500">Total Billed</p>
          <p className="text-lg font-bold font-mono-num text-[#0B192C] mt-1">{formatINR(totals.billed)}</p>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <p className="text-xs text-slate-500">Paid Amount</p>
          <p className="text-lg font-bold font-mono-num text-emerald-700 mt-1">{formatINR(totals.collected)}</p>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <p className="text-xs text-slate-500">Pending Balance</p>
          <p className="text-lg font-bold font-mono-num text-amber-700 mt-1">{formatINR(totals.pending)}</p>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <p className="text-xs text-slate-500">Overdue Balance</p>
          <p className="text-lg font-bold font-mono-num text-red-600 mt-1">{formatINR(totals.overdue)}</p>
        </div>
      </div>

      {/* Filter & Search */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search student, course, or period..."
            className="w-full min-h-[44px] rounded-lg border border-slate-300 pl-10 pr-3.5 py-2 text-sm"
          />
        </div>
        <div className="flex items-center gap-1 overflow-x-auto p-1 bg-slate-100 rounded-lg">
          {['All', 'Pending', 'Partially Paid', 'Overdue', 'Paid'].map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`min-h-[36px] px-3 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap transition-colors ${
                statusFilter === st ? 'bg-white text-[#0B192C] shadow-xs' : 'text-slate-600 hover:text-[#0B192C]'
              }`}
            >
              {st}
            </button>
          ))}
        </div>
      </div>

      {/* Desktop Table */}
      <div className="hidden lg:block bg-white rounded-xl border border-slate-200 overflow-hidden">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-[#0B192C] text-white text-xs font-semibold">
              <th className="py-3 px-4">Student</th>
              <th className="py-3 px-4">Course &amp; Period</th>
              <th className="py-3 px-4 text-right">Total Fees</th>
              <th className="py-3 px-4 text-right">Paid</th>
              <th className="py-3 px-4 text-right">Pending</th>
              <th className="py-3 px-4">Due Date</th>
              <th className="py-3 px-4">Status</th>
              <th className="py-3 px-4 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-sm">
            {filteredFees.map((f) => {
              const st = data.students.find((s) => s.id === f.studentId);
              const crs = data.courses.find((c) => c.id === f.courseId);
              return (
                <tr key={f.id} className="hover:bg-slate-50">
                  <td className="py-3 px-4">
                    <p className="font-semibold text-[#0B192C]">{st?.fullName || f.studentId}</p>
                    <p className="text-xs text-slate-500 font-mono-num">{st?.studentCode}</p>
                  </td>
                  <td className="py-3 px-4">
                    <p className="text-[#0B192C] font-medium">{crs?.name || f.courseId}</p>
                    <p className="text-xs text-slate-500">
                      {f.billingCycle} · {f.periodLabel}
                      {f.discount > 0 ? ` · Disc ${formatINR(f.discount)}` : ''}
                    </p>
                  </td>
                  <td className="py-3 px-4 text-right font-mono-num font-medium">{formatINR(f.totalFee)}</td>
                  <td className="py-3 px-4 text-right font-mono-num text-emerald-700">{formatINR(f.paidAmount)}</td>
                  <td className="py-3 px-4 text-right font-mono-num font-bold text-[#0B192C]">
                    {formatINR(f.pendingAmount)}
                  </td>
                  <td className="py-3 px-4 text-xs font-mono-num text-slate-600">
                    {formatDisplayDate(f.dueDate)}
                  </td>
                  <td className={`py-3 px-4 text-xs font-semibold ${statusColor(f.status)}`}>{f.status}</td>
                  <td className="py-3 px-4 text-right">
                    {f.pendingAmount > 0 ? (
                      <button
                        type="button"
                        onClick={() => onCollectPayment(f)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B192C] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#132945]"
                      >
                        <CreditCard className="w-3.5 h-3.5 text-[#C89B3C]" />
                        Collect
                      </button>
                    ) : (
                      <span className="text-xs text-slate-400">Cleared</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Mobile Cards */}
      <div className="lg:hidden space-y-3">
        {filteredFees.map((f) => {
          const st = data.students.find((s) => s.id === f.studentId);
          const crs = data.courses.find((c) => c.id === f.courseId);
          return (
            <div key={f.id} className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-base font-bold text-[#0B192C] truncate">{st?.fullName || f.studentId}</p>
                  <p className="text-xs text-slate-500 truncate">
                    {crs?.name || f.courseId} · {f.periodLabel}
                  </p>
                </div>
                <span className={`text-xs font-semibold shrink-0 ${statusColor(f.status)}`}>{f.status}</span>
              </div>
              <div className="grid grid-cols-3 gap-2 text-xs pt-2 border-t border-slate-100">
                <div>
                  <p className="text-slate-500">Total</p>
                  <p className="font-mono-num font-semibold text-[#0B192C]">{formatINR(f.totalFee)}</p>
                </div>
                <div>
                  <p className="text-slate-500">Paid</p>
                  <p className="font-mono-num font-semibold text-emerald-700">{formatINR(f.paidAmount)}</p>
                </div>
                <div>
                  <p className="text-slate-500">Pending</p>
                  <p className="font-mono-num font-bold text-red-600">{formatINR(f.pendingAmount)}</p>
                </div>
              </div>
              <div className="flex items-center justify-between gap-2 pt-1">
                <span className="text-xs text-slate-500 tabular-nums">
                  Due: {formatDisplayDate(f.dueDate)}
                </span>
                {f.pendingAmount > 0 && (
                  <button
                    type="button"
                    onClick={() => onCollectPayment(f)}
                    className="min-h-[44px] px-4 py-2 rounded-lg bg-[#0B192C] text-white text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <CreditCard className="w-3.5 h-3.5 text-[#C89B3C]" />
                    Record Payment
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Create Fee Invoice Modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title="Create Fee Invoice"
        subtitle="Generate student fee obligation (marks Paid only after recording a payment)"
        maxWidth="max-w-lg"
      >
        <form onSubmit={handleSaveFee} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Student *</label>
            <select
              value={studentId}
              onChange={(e) => {
                const sid = e.target.value;
                setStudentId(sid);
                const st = data.students.find((s) => s.id === sid);
                if (st) {
                  if (st.courses[0]) setCourseId(st.courses[0]);
                  setBaseAmount(st.monthlyFees || 2000);
                }
              }}
              className="w-full min-h-[44px] rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
            >
              {data.students
                .filter((s) => s.status !== 'Archived')
                .map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.fullName} ({s.studentCode})
                  </option>
                ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Course *</label>
              <select
                value={courseId}
                onChange={(e) => setCourseId(e.target.value)}
                className="w-full min-h-[44px] rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                {data.courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Billing Cycle</label>
              <select
                value={billingCycle}
                onChange={(e) => handleCycleChange(e.target.value as BillingCycle, courseId)}
                className="w-full min-h-[44px] rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                {CYCLES.map((cy) => (
                  <option key={cy} value={cy}>
                    {cy}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Period Label</label>
              <input
                type="text"
                value={periodLabel}
                onChange={(e) => setPeriodLabel(e.target.value)}
                className="w-full min-h-[44px] rounded-lg border border-slate-300 px-3 py-2 text-sm"
                placeholder="e.g. December 2026"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Due Date *</label>
              <input
                type="date"
                required
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full min-h-[44px] rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Tuition Fee (₹)</label>
              <input
                type="number"
                min={0}
                value={baseAmount}
                onChange={(e) => setBaseAmount(Number(e.target.value))}
                className="w-full min-h-[44px] rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono-num"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Admission (₹)</label>
              <input
                type="number"
                min={0}
                value={admissionFee}
                onChange={(e) => setAdmissionFee(Number(e.target.value))}
                className="w-full min-h-[44px] rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono-num"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Discount (₹)</label>
              <input
                type="number"
                min={0}
                value={discount}
                onChange={(e) => setDiscount(Number(e.target.value))}
                className="w-full min-h-[44px] rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono-num"
              />
            </div>
          </div>

          <div className="rounded-lg bg-slate-50 border border-slate-200 px-4 py-3 flex items-center justify-between text-sm">
            <span className="font-medium text-slate-600">Net Payable Total</span>
            <span className="text-lg font-bold font-mono-num text-[#0B192C]">{formatINR(computedTotal)}</span>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Notes</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full min-h-[44px] rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="min-h-[44px] px-4 py-2 rounded-lg border border-slate-300 text-sm font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="min-h-[44px] px-5 py-2 rounded-lg bg-[#0B192C] text-white text-sm font-semibold"
            >
              {saving ? 'Saving...' : 'Generate Fee Invoice'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
