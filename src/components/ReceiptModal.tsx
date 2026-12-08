import React from 'react';
import { Printer, Download, X } from 'lucide-react';
import type { AcademySettings, Course, PaymentTransaction, Student } from '../shared/types';
import { formatDisplayDate, formatINR } from '../lib/api';

interface ReceiptModalProps {
  open: boolean;
  onClose: () => void;
  payment: PaymentTransaction | null;
  student?: Student;
  course?: Course;
  settings: AcademySettings;
}

export const ReceiptModal: React.FC<ReceiptModalProps> = ({
  open,
  onClose,
  payment,
  student,
  course,
  settings,
}) => {
  if (!open || !payment) return null;

  const handlePrint = () => {
    window.print();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0B192C]/55 backdrop-blur-xs p-0 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-lg bg-white rounded-t-2xl sm:rounded-xl border border-slate-200 shadow-2xl max-h-[92dvh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 no-print">
          <span className="text-sm font-semibold text-[#0B192C]">Official Fee Receipt</span>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
            aria-label="Close receipt"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="overflow-y-auto p-5 sm:p-7 print-area">
          <div className="border border-slate-200 rounded-xl p-6 bg-white">
            {/* Academy Header */}
            <div className="flex items-start justify-between gap-4 pb-5 border-b border-slate-200">
              <div>
                <h2 className="text-xl font-extrabold tracking-tight text-[#0B192C]">
                  {settings.academyName || 'OLIVET TUTORS'}
                </h2>
                <p className="text-xs text-slate-600 mt-1">
                  {settings.location || 'Salisbury Park, Pune, Maharashtra, India'}
                </p>
                <p className="text-xs text-slate-600 mt-0.5 font-mono-num">
                  Contact: {settings.contactPhone || '9822062881'}
                </p>
              </div>
              <div className="text-right">
                <p className="text-[11px] font-semibold text-[#9A7422] tracking-wider uppercase">
                  Payment Receipt
                </p>
                <p className="text-sm font-bold text-[#0B192C] font-mono-num mt-1">
                  {payment.receiptNumber}
                </p>
                <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                  {formatDisplayDate(payment.paymentDate)}
                </p>
              </div>
            </div>

            {/* Student & Course Info */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 py-5 border-b border-slate-100 text-sm">
              <div>
                <p className="text-xs text-slate-500">Received From</p>
                <p className="font-semibold text-[#0B192C] mt-0.5">
                  {student?.fullName || payment.studentId}
                </p>
                <p className="text-xs text-slate-500 font-mono-num mt-0.5">
                  ID: {student?.studentCode || payment.studentId} · {student?.mobile || ''}
                </p>
              </div>
              <div className="sm:text-right">
                <p className="text-xs text-slate-500">Course / Program</p>
                <p className="font-semibold text-[#0B192C] mt-0.5">
                  {course?.name || payment.courseId}
                </p>
                <p className="text-xs text-slate-500 mt-0.5">
                  Method: {payment.paymentMethod}
                  {payment.transactionRef ? ` · Ref: ${payment.transactionRef}` : ''}
                </p>
              </div>
            </div>

            {/* Amount Breakdown */}
            <div className="py-5 space-y-2.5 text-sm">
              <div className="flex items-center justify-between">
                <span className="text-slate-600">Amount Received</span>
                <span className="text-lg font-bold text-[#0B192C] font-mono-num">
                  {formatINR(payment.amountReceived)}
                </span>
              </div>
              <div className="flex items-center justify-between pt-2 border-t border-dashed border-slate-200">
                <span className="text-slate-600">Remaining Balance</span>
                <span
                  className={`font-semibold font-mono-num ${
                    payment.remainingBalance > 0 ? 'text-amber-700' : 'text-emerald-700'
                  }`}
                >
                  {formatINR(payment.remainingBalance)}
                </span>
              </div>
              {payment.notes && (
                <div className="pt-2 text-xs text-slate-500">
                  Note: {payment.notes}
                </div>
              )}
            </div>

            {/* Signature Footer */}
            <div className="pt-5 border-t border-slate-200 flex items-center justify-between text-xs text-slate-500">
              <span>Recorded by {payment.recordedBy || 'Admin'}</span>
              <span className="font-medium text-[#0B192C]">Authorized Signatory · Olivet Tutors</span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3 px-5 py-4 border-t border-slate-200 bg-slate-50 no-print">
          <button
            type="button"
            onClick={handlePrint}
            className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 rounded-lg bg-[#0B192C] text-white text-sm font-semibold hover:bg-[#132945] transition-colors"
          >
            <Printer className="w-4 h-4" />
            Print Receipt
          </button>
          <button
            type="button"
            onClick={handlePrint}
            className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white text-[#0B192C] text-sm font-semibold hover:bg-slate-100 transition-colors"
          >
            <Download className="w-4 h-4" />
            Save as PDF
          </button>
        </div>
      </div>
    </div>
  );
};
