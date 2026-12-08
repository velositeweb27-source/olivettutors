import React, { useEffect, useMemo, useState } from 'react';
import { Plus, Search, Receipt, CheckCircle2 } from 'lucide-react';
import type { AcademyDataset, FeeRecord, PaymentMethod, PaymentTransaction } from '../shared/types';
import { executeAcademyAction, formatDisplayDate, formatINR } from '../lib/api';
import { Modal } from '../components/Modal';

interface PaymentsPageProps {
  data: AcademyDataset;
  onRefresh: () => Promise<void>;
  onNotify: (type: 'success' | 'error' | 'info', msg: string) => void;
  onOpenReceipt: (payment: PaymentTransaction) => void;
  preselectedFee?: FeeRecord | null;
  openModalSignal?: number;
  onClearPreselectedFee?: () => void;
}

const METHODS: PaymentMethod[] = ['UPI', 'Cash', 'Bank Transfer', 'Other'];

export const PaymentsPage: React.FC<PaymentsPageProps> = ({
  data,
  onRefresh,
  onNotify,
  onOpenReceipt,
  preselectedFee,
  openModalSignal,
  onClearPreselectedFee,
}) => {
  const [search, setSearch] = useState('');
  const [methodFilter, setMethodFilter] = useState('All');
  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const unpaidFees = useMemo(
    () => data.fees.filter((f) => f.pendingAmount > 0),
    [data.fees]
  );

  const [selectedFeeId, setSelectedFeeId] = useState('');
  const [amountReceived, setAmountReceived] = useState<number>(0);
  const [paymentDate, setPaymentDate] = useState(new Date().toISOString().slice(0, 10));
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('UPI');
  const [transactionRef, setTransactionRef] = useState('');
  const [notes, setNotes] = useState('');

  useEffect(() => {
    if (preselectedFee) {
      setSelectedFeeId(preselectedFee.id);
      setAmountReceived(preselectedFee.pendingAmount);
      setPaymentDate(new Date().toISOString().slice(0, 10));
      setPaymentMethod('UPI');
      setTransactionRef('');
      setNotes('');
      setModalOpen(true);
    }
  }, [preselectedFee]);

  useEffect(() => {
    if (openModalSignal && openModalSignal > 0) {
      openRecordModal();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openModalSignal]);

  const openRecordModal = () => {
    const first = unpaidFees[0];
    setSelectedFeeId(first?.id || '');
    setAmountReceived(first?.pendingAmount || 0);
    setPaymentDate(new Date().toISOString().slice(0, 10));
    setPaymentMethod('UPI');
    setTransactionRef('');
    setNotes('');
    setModalOpen(true);
  };

  const selectedFee = useMemo(
    () => data.fees.find((f) => f.id === selectedFeeId),
    [data.fees, selectedFeeId]
  );
  const selectedStudent = useMemo(
    () => data.students.find((s) => s.id === selectedFee?.studentId),
    [data.students, selectedFee]
  );
  const selectedCourse = useMemo(
    () => data.courses.find((c) => c.id === selectedFee?.courseId),
    [data.courses, selectedFee]
  );

  const remainingAfter = selectedFee
    ? Math.max(0, selectedFee.pendingAmount - Number(amountReceived || 0))
    : 0;

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFee) {
      onNotify('error', 'Select a pending fee invoice to record payment.');
      return;
    }
    if (amountReceived <= 0 || amountReceived > selectedFee.pendingAmount) {
      onNotify('error', `Amount must be between ₹1 and ₹${selectedFee.pendingAmount}.`);
      return;
    }

    setSaving(true);
    try {
      const res = await executeAcademyAction<{ ok: boolean; payment: PaymentTransaction }>(
        'record_payment',
        {
          feeId: selectedFee.id,
          studentId: selectedFee.studentId,
          courseId: selectedFee.courseId,
          amountReceived: Number(amountReceived),
          paymentDate,
          paymentMethod,
          transactionRef: transactionRef.trim(),
          notes: notes.trim(),
        }
      );
      await onRefresh();
      setModalOpen(false);
      onClearPreselectedFee?.();
      onNotify('success', `Payment recorded · Receipt ${res.payment.receiptNumber}`);
      onOpenReceipt(res.payment);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to record payment.');
    } finally {
      setSaving(false);
    }
  };

  const filteredPayments = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.payments.filter((p) => {
      if (methodFilter !== 'All' && p.paymentMethod !== methodFilter) return false;
      if (q) {
        const st = data.students.find((s) => s.id === p.studentId);
        const crs = data.courses.find((c) => c.id === p.courseId);
        const hay = `${p.receiptNumber} ${st?.fullName || ''} ${crs?.name || ''} ${p.transactionRef}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [data.payments, data.students, data.courses, search, methodFilter]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#0B192C]">Payments &amp; Receipts</h1>
          <p className="text-xs sm:text-sm text-slate-500">
            Record fee payments, generate numbered receipts, and download PDF copies
          </p>
        </div>
        <button
          type="button"
          onClick={openRecordModal}
          className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-lg bg-[#0B192C] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#132945]"
        >
          <Plus className="w-4 h-4 text-[#C89B3C]" />
          Record Payment
        </button>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search receipt #, student, or reference..."
            className="w-full min-h-[44px] rounded-lg border border-slate-300 pl-10 pr-3.5 py-2 text-sm"
          />
        </div>
        <div className="flex items-center gap-1 overflow-x-auto p-1 bg-slate-100 rounded-lg">
          {['All', ...METHODS].map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMethodFilter(m)}
              className={`min-h-[36px] px-3 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap ${
                methodFilter === m ? 'bg-white text-[#0B192C] shadow-xs' : 'text-slate-600'
              }`}
            >
              {m}
            </button>
          ))}
        </div>
      </div>

      {/* Desktop Ledger Table */}
      <div className="hidden lg:block bg-white rounded-xl border border-slate-200 overflow-hidden">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-[#0B192C] text-white text-xs font-semibold">
              <th className="py-3 px-4">Receipt #</th>
              <th className="py-3 px-4">Student</th>
              <th className="py-3 px-4">Course</th>
              <th className="py-3 px-4">Date &amp; Method</th>
              <th className="py-3 px-4 text-right">Amount Received</th>
              <th className="py-3 px-4 text-right">Balance After</th>
              <th className="py-3 px-4 text-right">Receipt</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-sm">
            {filteredPayments.map((pay) => {
              const st = data.students.find((s) => s.id === pay.studentId);
              const crs = data.courses.find((c) => c.id === pay.courseId);
              return (
                <tr key={pay.id} className="hover:bg-slate-50">
                  <td className="py-3 px-4 font-mono-num font-semibold text-[#0B192C]">
                    {pay.receiptNumber}
                  </td>
                  <td className="py-3 px-4">
                    <p className="font-semibold text-[#0B192C]">{st?.fullName || pay.studentId}</p>
                    <p className="text-xs text-slate-500 font-mono-num">{st?.studentCode}</p>
                  </td>
                  <td className="py-3 px-4 text-slate-700">{crs?.name || pay.courseId}</td>
                  <td className="py-3 px-4 text-xs text-slate-600">
                    <span className="tabular-nums font-medium text-[#0B192C]">
                      {formatDisplayDate(pay.paymentDate)}
                    </span>{' '}
                    · {pay.paymentMethod}
                    {pay.transactionRef ? ` · ${pay.transactionRef}` : ''}
                  </td>
                  <td className="py-3 px-4 text-right font-mono-num font-bold text-emerald-700">
                    {formatINR(pay.amountReceived)}
                  </td>
                  <td className="py-3 px-4 text-right font-mono-num text-slate-600">
                    {formatINR(pay.remainingBalance)}
                  </td>
                  <td className="py-3 px-4 text-right">
                    <button
                      type="button"
                      onClick={() => onOpenReceipt(pay)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-[#0B192C] hover:bg-slate-100"
                    >
                      <Receipt className="w-3.5 h-3.5" />
                      Receipt
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Mobile Payment Cards */}
      <div className="lg:hidden space-y-3">
        {filteredPayments.map((pay) => {
          const st = data.students.find((s) => s.id === pay.studentId);
          const crs = data.courses.find((c) => c.id === pay.courseId);
          return (
            <div key={pay.id} className="bg-white rounded-xl border border-slate-200 p-4 space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs font-mono-num font-semibold text-[#9A7422]">{pay.receiptNumber}</p>
                  <p className="text-base font-bold text-[#0B192C] truncate">{st?.fullName || pay.studentId}</p>
                  <p className="text-xs text-slate-500 truncate">{crs?.name || pay.courseId}</p>
                </div>
                <p className="text-base font-bold font-mono-num text-emerald-700 shrink-0">
                  {formatINR(pay.amountReceived)}
                </p>
              </div>
              <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-xs text-slate-500">
                <span>
                  {formatDisplayDate(pay.paymentDate)} · {pay.paymentMethod}
                </span>
                <button
                  type="button"
                  onClick={() => onOpenReceipt(pay)}
                  className="min-h-[40px] px-3 py-1.5 rounded-lg bg-[#0B192C] text-white font-semibold inline-flex items-center gap-1.5"
                >
                  <Receipt className="w-3.5 h-3.5 text-[#C89B3C]" />
                  View Receipt
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Record Payment Modal */}
      <Modal
        open={modalOpen}
        onClose={() => {
          setModalOpen(false);
          onClearPreselectedFee?.();
        }}
        title="Record Fee Payment"
        subtitle="Automatically updates student balance and issues a numbered receipt"
        maxWidth="max-w-lg"
      >
        {unpaidFees.length === 0 ? (
          <div className="py-8 text-center space-y-2">
            <CheckCircle2 className="w-10 h-10 text-emerald-600 mx-auto" />
            <p className="text-base font-bold text-[#0B192C]">All fee invoices are paid</p>
            <p className="text-xs text-slate-500">Create a new fee invoice in Fees Management to collect payment.</p>
          </div>
        ) : (
          <form onSubmit={handleRecordPayment} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Select Pending Fee Invoice *</label>
              <select
                value={selectedFeeId}
                onChange={(e) => {
                  const id = e.target.value;
                  setSelectedFeeId(id);
                  const found = unpaidFees.find((f) => f.id === id);
                  if (found) setAmountReceived(found.pendingAmount);
                }}
                className="w-full min-h-[44px] rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                {unpaidFees.map((f) => {
                  const st = data.students.find((s) => s.id === f.studentId);
                  const crs = data.courses.find((c) => c.id === f.courseId);
                  return (
                    <option key={f.id} value={f.id}>
                      {st?.fullName || f.studentId} — {crs?.name || f.courseId} (Due: {formatINR(f.pendingAmount)})
                    </option>
                  );
                })}
              </select>
            </div>

            {selectedFee && (
              <div className="rounded-lg bg-slate-50 border border-slate-200 p-3.5 grid grid-cols-3 gap-2 text-xs">
                <div>
                  <p className="text-slate-500">Student</p>
                  <p className="font-semibold text-[#0B192C] truncate">{selectedStudent?.fullName}</p>
                </div>
                <div>
                  <p className="text-slate-500">Total Fee</p>
                  <p className="font-mono-num font-semibold">{formatINR(selectedFee.totalFee)}</p>
                </div>
                <div>
                  <p className="text-slate-500">Current Pending</p>
                  <p className="font-mono-num font-bold text-red-600">{formatINR(selectedFee.pendingAmount)}</p>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Amount Received (₹) *</label>
                <input
                  type="number"
                  required
                  min={1}
                  max={selectedFee?.pendingAmount || 100000}
                  value={amountReceived}
                  onChange={(e) => setAmountReceived(Number(e.target.value))}
                  className="w-full min-h-[44px] rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono-num font-bold"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Payment Date *</label>
                <input
                  type="date"
                  required
                  value={paymentDate}
                  onChange={(e) => setPaymentDate(e.target.value)}
                  className="w-full min-h-[44px] rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Payment Method *</label>
                <select
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                  className="w-full min-h-[44px] rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                >
                  {METHODS.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Transaction Reference</label>
                <input
                  type="text"
                  value={transactionRef}
                  onChange={(e) => setTransactionRef(e.target.value)}
                  placeholder="UPI / NEFT / Cash Ref"
                  className="w-full min-h-[44px] rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="rounded-lg border border-slate-200 px-4 py-2.5 flex items-center justify-between text-sm">
              <span className="text-slate-600">Remaining Balance After Payment</span>
              <span
                className={`font-mono-num font-bold ${
                  remainingAfter === 0 ? 'text-emerald-700' : 'text-amber-700'
                }`}
              >
                {formatINR(remainingAfter)}
              </span>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Notes ({selectedCourse?.name})</label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full min-h-[44px] rounded-lg border border-slate-300 px-3 py-2 text-sm"
                placeholder="Optional receipt remarks"
              />
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => {
                  setModalOpen(false);
                  onClearPreselectedFee?.();
                }}
                className="min-h-[44px] px-4 py-2 rounded-lg border border-slate-300 text-sm font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="min-h-[44px] px-5 py-2 rounded-lg bg-[#0B192C] text-white text-sm font-semibold"
              >
                {saving ? 'Recording...' : 'Confirm & Issue Receipt'}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
};
