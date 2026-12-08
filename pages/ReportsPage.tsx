import React, { useMemo, useState } from 'react';
import { Download, Printer, Plus } from 'lucide-react';
import type { AcademyDataset, PaymentMethod } from '../shared/types';
import { executeAcademyAction, exportToCsv, formatDisplayDate, formatINR } from '../lib/api';
import { Modal } from '../components/Modal';

interface ReportsPageProps {
  data: AcademyDataset;
  onRefresh: () => Promise<void>;
  onNotify: (type: 'success' | 'error' | 'info', msg: string) => void;
}

type ReportKey =
  | 'students'
  | 'admissions'
  | 'course_students'
  | 'monthly_revenue'
  | 'annual_revenue'
  | 'pending_fees'
  | 'overdue_fees'
  | 'payments'
  | 'attendance'
  | 'expenses';

const REPORT_LIST: { id: ReportKey; label: string }[] = [
  { id: 'students', label: 'Total Students' },
  { id: 'admissions', label: 'Monthly Admissions' },
  { id: 'course_students', label: 'Course-wise Students' },
  { id: 'monthly_revenue', label: 'Monthly Revenue' },
  { id: 'annual_revenue', label: 'Annual Revenue' },
  { id: 'pending_fees', label: 'Pending Fees' },
  { id: 'overdue_fees', label: 'Overdue Fees' },
  { id: 'payments', label: 'Payment History' },
  { id: 'attendance', label: 'Attendance Report' },
  { id: 'expenses', label: 'Expense Report' },
];

export const ReportsPage: React.FC<ReportsPageProps> = ({ data, onRefresh, onNotify }) => {
  const [reportType, setReportType] = useState<ReportKey>('monthly_revenue');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  // Add Expense Modal
  const [expenseModal, setExpenseModal] = useState(false);
  const [expTitle, setExpTitle] = useState('');
  const [expCat, setExpCat] = useState('Utilities');
  const [expAmount, setExpAmount] = useState(0);
  const [expDate, setExpDate] = useState(new Date().toISOString().slice(0, 10));
  const [expMethod, setExpMethod] = useState<PaymentMethod>('UPI');
  const [savingExp, setSavingExp] = useState(false);

  const inRange = (dateStr: string) => {
    if (!dateStr) return true;
    const d = dateStr.slice(0, 10);
    if (fromDate && d < fromDate) return false;
    if (toDate && d > toDate) return false;
    return true;
  };

  const reportPayload = useMemo(() => {
    switch (reportType) {
      case 'students': {
        const headers = ['Student ID', 'Name', 'Department', 'Standard', 'Mobile', 'Monthly Fee', 'Status'];
        const rows = data.students
          .filter((s) => inRange(s.admissionDate))
          .map((s) => [s.studentCode, s.fullName, s.department, s.standard, s.mobile, s.monthlyFees, s.status]);
        return { title: 'Total Student Report', headers, rows };
      }
      case 'admissions': {
        const grouped: Record<string, number> = {};
        data.students.filter((s) => inRange(s.admissionDate)).forEach((s) => {
          const m = s.admissionDate.slice(0, 7) || 'Unknown';
          grouped[m] = (grouped[m] || 0) + 1;
        });
        const headers = ['Month', 'New Admissions'];
        const rows = Object.entries(grouped).sort().map(([m, cnt]) => [m, cnt]);
        return { title: 'Monthly Admissions Report', headers, rows };
      }
      case 'course_students': {
        const headers = ['Course', 'Department', 'Monthly Fee', 'Enrolled Students'];
        const rows = data.courses.map((c) => [
          c.name,
          c.department,
          c.monthlyFee,
          data.students.filter((s) => s.status !== 'Archived' && s.courses.includes(c.id)).length,
        ]);
        return { title: 'Course-wise Student Enrollment', headers, rows };
      }
      case 'monthly_revenue': {
        const grouped: Record<string, number> = {};
        data.payments.filter((p) => inRange(p.paymentDate)).forEach((p) => {
          const m = p.paymentDate.slice(0, 7);
          grouped[m] = (grouped[m] || 0) + Number(p.amountReceived || 0);
        });
        const headers = ['Month', 'Total Revenue (INR)'];
        const rows = Object.entries(grouped).sort().map(([m, amt]) => [m, amt]);
        return { title: 'Monthly Revenue Report', headers, rows };
      }
      case 'annual_revenue': {
        const grouped: Record<string, { revenue: number; expenses: number }> = {};
        data.payments.filter((p) => inRange(p.paymentDate)).forEach((p) => {
          const y = p.paymentDate.slice(0, 4);
          if (!grouped[y]) grouped[y] = { revenue: 0, expenses: 0 };
          grouped[y].revenue += Number(p.amountReceived || 0);
        });
        data.expenses.filter((e) => inRange(e.expenseDate)).forEach((e) => {
          const y = e.expenseDate.slice(0, 4);
          if (!grouped[y]) grouped[y] = { revenue: 0, expenses: 0 };
          grouped[y].expenses += Number(e.amount || 0);
        });
        const headers = ['Year', 'Gross Revenue (INR)', 'Expenses (INR)', 'Net Surplus (INR)'];
        const rows = Object.entries(grouped).sort().map(([y, v]) => [y, v.revenue, v.expenses, v.revenue - v.expenses]);
        return { title: 'Annual Revenue & Net Surplus Report', headers, rows };
      }
      case 'pending_fees': {
        const headers = ['Student', 'Course', 'Due Date', 'Total Fee', 'Paid', 'Pending', 'Status'];
        const rows = data.fees
          .filter((f) => f.pendingAmount > 0 && inRange(f.dueDate))
          .map((f) => {
            const st = data.students.find((s) => s.id === f.studentId);
            const crs = data.courses.find((c) => c.id === f.courseId);
            return [st?.fullName || f.studentId, crs?.name || f.courseId, f.dueDate, f.totalFee, f.paidAmount, f.pendingAmount, f.status];
          });
        return { title: 'Pending Fee Report', headers, rows };
      }
      case 'overdue_fees': {
        const headers = ['Student', 'Parent Mobile', 'Course', 'Due Date', 'Overdue Amount'];
        const rows = data.fees
          .filter((f) => f.status === 'Overdue' && inRange(f.dueDate))
          .map((f) => {
            const st = data.students.find((s) => s.id === f.studentId);
            const crs = data.courses.find((c) => c.id === f.courseId);
            return [st?.fullName || f.studentId, st?.parentMobile || st?.mobile || '', crs?.name || f.courseId, f.dueDate, f.pendingAmount];
          });
        return { title: 'Overdue Fee Report', headers, rows };
      }
      case 'payments': {
        const headers = ['Receipt #', 'Date', 'Student', 'Method', 'Amount (INR)', 'Ref'];
        const rows = data.payments
          .filter((p) => inRange(p.paymentDate))
          .map((p) => {
            const st = data.students.find((s) => s.id === p.studentId);
            return [p.receiptNumber, p.paymentDate, st?.fullName || p.studentId, p.paymentMethod, p.amountReceived, p.transactionRef];
          });
        return { title: 'Payment Transaction History', headers, rows };
      }
      case 'attendance': {
        const headers = ['Date', 'Batch', 'Student', 'Status', 'Remarks'];
        const rows = data.attendance
          .filter((a) => inRange(a.date))
          .map((a) => {
            const st = data.students.find((s) => s.id === a.studentId);
            const b = data.batches.find((item) => item.id === a.batchId);
            return [a.date, b?.batchName || a.batchId, st?.fullName || a.studentId, a.status, a.remarks];
          });
        return { title: 'Attendance Report', headers, rows };
      }
      case 'expenses': {
        const headers = ['Date', 'Title', 'Category', 'Method', 'Amount (INR)'];
        const rows = data.expenses
          .filter((ex) => inRange(ex.expenseDate))
          .map((ex) => [ex.expenseDate, ex.title, ex.category, ex.paymentMethod, ex.amount]);
        return { title: 'Academy Expense Report', headers, rows };
      }
    }
  }, [reportType, data, fromDate, toDate]);

  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!expTitle.trim() || expAmount <= 0) return;
    setSavingExp(true);
    try {
      await executeAcademyAction('save_expense', {
        title: expTitle.trim(),
        category: expCat,
        amount: Number(expAmount),
        expenseDate: expDate,
        paymentMethod: expMethod,
      });
      await onRefresh();
      setExpenseModal(false);
      setExpTitle('');
      setExpAmount(0);
      onNotify('success', 'Expense recorded.');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to save expense.');
    } finally {
      setSavingExp(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 no-print">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#0B192C]">Reports &amp; Exports</h1>
          <p className="text-xs sm:text-sm text-slate-500">
            Generate filtered CSV and printable PDF reports across all academy modules
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setExpenseModal(true)}
            className="min-h-[44px] inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs sm:text-sm font-semibold text-[#0B192C] hover:bg-slate-50"
          >
            <Plus className="w-4 h-4" />
            Log Expense
          </button>
          <button
            type="button"
            onClick={() => exportToCsv(`olivet-${reportType}.csv`, reportPayload.headers, reportPayload.rows)}
            className="min-h-[44px] inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs sm:text-sm font-semibold text-[#0B192C] hover:bg-slate-50"
          >
            <Download className="w-4 h-4" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="min-h-[44px] inline-flex items-center gap-1.5 rounded-lg bg-[#0B192C] px-4 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-[#132945]"
          >
            <Printer className="w-4 h-4 text-[#C89B3C]" />
            Print / PDF
          </button>
        </div>
      </div>

      {/* Report Selector & Date Filters */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3 no-print">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Report Type</label>
            <select
              value={reportType}
              onChange={(e) => setReportType(e.target.value as ReportKey)}
              className="w-full min-h-[44px] rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
            >
              {REPORT_LIST.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">From Date</label>
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="w-full min-h-[44px] rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">To Date</label>
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="w-full min-h-[44px] rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
        </div>
      </div>

      {/* Printable Report Area */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 print-area">
        <div className="pb-4 mb-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[#9A7422]">
              {data.settings.academyName || 'OLIVET TUTORS'} · Salisbury Park, Pune
            </p>
            <h2 className="text-lg font-bold text-[#0B192C] mt-0.5">{reportPayload.title}</h2>
          </div>
          <span className="text-xs text-slate-500 font-mono-num">
            Generated {formatDisplayDate(new Date().toISOString().slice(0, 10))}
          </span>
        </div>

        {reportPayload.rows.length === 0 ? (
          <p className="py-10 text-center text-sm text-slate-500">No records match the selected date range.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-semibold text-slate-600">
                  {reportPayload.headers.map((h) => (
                    <th key={h} className="py-2.5 px-3">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {reportPayload.rows.map((row, idx) => (
                  <tr key={idx}>
                    {row.map((cell, cIdx) => {
                      const header = reportPayload.headers[cIdx] || '';
                      const isCurrency = header.includes('INR') || header.includes('Fee') || header.includes('Paid') || header.includes('Pending') || header.includes('Overdue');
                      return (
                        <td key={cIdx} className="py-2.5 px-3 font-mono-num text-xs sm:text-sm text-[#0B192C]">
                          {isCurrency && typeof cell === 'number' ? formatINR(cell) : String(cell)}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Log Expense Modal */}
      <Modal
        open={expenseModal}
        onClose={() => setExpenseModal(false)}
        title="Record Academy Expense"
        maxWidth="max-w-md"
      >
        <form onSubmit={handleAddExpense} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Expense Description *</label>
            <input
              type="text"
              required
              value={expTitle}
              onChange={(e) => setExpTitle(e.target.value)}
              className="w-full min-h-[44px] rounded-lg border border-slate-300 px-3 py-2 text-sm"
              placeholder="e.g. Studio Rent / Electricity"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Category</label>
              <select
                value={expCat}
                onChange={(e) => setExpCat(e.target.value)}
                className="w-full min-h-[44px] rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                <option value="Utilities">Utilities</option>
                <option value="Equipment">Equipment</option>
                <option value="Academics">Academics</option>
                <option value="Rent">Rent</option>
                <option value="Staff">Faculty / Staff</option>
                <option value="Other">Other</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Amount (₹) *</label>
              <input
                type="number"
                required
                min={1}
                value={expAmount}
                onChange={(e) => setExpAmount(Number(e.target.value))}
                className="w-full min-h-[44px] rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono-num"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Date</label>
              <input
                type="date"
                value={expDate}
                onChange={(e) => setExpDate(e.target.value)}
                className="w-full min-h-[44px] rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Method</label>
              <select
                value={expMethod}
                onChange={(e) => setExpMethod(e.target.value as PaymentMethod)}
                className="w-full min-h-[44px] rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                <option value="UPI">UPI</option>
                <option value="Cash">Cash</option>
                <option value="Bank Transfer">Bank Transfer</option>
                <option value="Other">Other</option>
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setExpenseModal(false)}
              className="min-h-[44px] px-4 py-2 rounded-lg border border-slate-300 text-sm font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingExp}
              className="min-h-[44px] px-5 py-2 rounded-lg bg-[#0B192C] text-white text-sm font-semibold"
            >
              {savingExp ? 'Saving...' : 'Save Expense'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
