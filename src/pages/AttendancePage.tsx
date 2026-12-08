import React, { useEffect, useMemo, useState } from 'react';
import { Check, X, Clock, Save, Users } from 'lucide-react';
import type { AcademyDataset, AttendanceStatus } from '../shared/types';
import { executeAcademyAction, formatDisplayDate } from '../lib/api';

interface AttendancePageProps {
  data: AcademyDataset;
  onRefresh: () => Promise<void>;
  onNotify: (type: 'success' | 'error' | 'info', msg: string) => void;
}

export const AttendancePage: React.FC<AttendancePageProps> = ({ data, onRefresh, onNotify }) => {
  const [tab, setTab] = useState<'mark' | 'summary'>('mark');
  const [selectedDate, setSelectedDate] = useState(new Date().toISOString().slice(0, 10));
  const [selectedBatchId, setSelectedBatchId] = useState(data.batches[0]?.id || '');
  const [selectedMonth, setSelectedMonth] = useState(new Date().toISOString().slice(0, 7));
  const [marks, setMarks] = useState<Record<string, { status: AttendanceStatus; remarks: string }>>({});
  const [saving, setSaving] = useState(false);

  const batchStudents = useMemo(() => {
    if (!selectedBatchId) return [];
    return data.students.filter(
      (s) => s.status === 'Active' && s.batchIds.includes(selectedBatchId)
    );
  }, [data.students, selectedBatchId]);

  // Preload existing attendance marks for selectedDate + selectedBatchId (prevents duplicates)
  useEffect(() => {
    const initial: Record<string, { status: AttendanceStatus; remarks: string }> = {};
    for (const st of batchStudents) {
      const existing = data.attendance.find(
        (a) => a.studentId === st.id && a.batchId === selectedBatchId && a.date === selectedDate
      );
      initial[st.id] = {
        status: existing?.status || 'Present',
        remarks: existing?.remarks || '',
      };
    }
    setMarks(initial);
  }, [batchStudents, data.attendance, selectedBatchId, selectedDate]);

  const setAllPresent = () => {
    const next: Record<string, { status: AttendanceStatus; remarks: string }> = {};
    batchStudents.forEach((st) => {
      next[st.id] = { status: 'Present', remarks: marks[st.id]?.remarks || '' };
    });
    setMarks(next);
  };

  const handleSaveAttendance = async () => {
    if (!selectedBatchId || batchStudents.length === 0) {
      onNotify('error', 'Select a batch with active students.');
      return;
    }
    setSaving(true);
    try {
      const entries = batchStudents.map((st) => ({
        studentId: st.id,
        batchId: selectedBatchId,
        date: selectedDate,
        status: marks[st.id]?.status || 'Present',
        remarks: marks[st.id]?.remarks || '',
      }));
      await executeAcademyAction('mark_attendance', { entries });
      await onRefresh();
      onNotify('success', `Saved attendance for ${entries.length} students on ${formatDisplayDate(selectedDate)}.`);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to save attendance.');
    } finally {
      setSaving(false);
    }
  };

  const studentMonthlyStats = useMemo(() => {
    return data.students
      .filter((s) => s.status !== 'Archived')
      .map((st) => {
        const records = data.attendance.filter(
          (a) => a.studentId === st.id && a.date.startsWith(selectedMonth)
        );
        const present = records.filter((r) => r.status === 'Present').length;
        const absent = records.filter((r) => r.status === 'Absent').length;
        const leave = records.filter((r) => r.status === 'Leave').length;
        const pct = records.length > 0 ? Math.round((present / records.length) * 100) : 0;
        return { student: st, total: records.length, present, absent, leave, pct };
      });
  }, [data.students, data.attendance, selectedMonth]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#0B192C]">Attendance Management</h1>
          <p className="text-xs sm:text-sm text-slate-500">
            Batch-wise mobile attendance marking with duplicate entry prevention
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg w-full sm:w-auto">
          <button
            type="button"
            onClick={() => setTab('mark')}
            className={`flex-1 sm:flex-none min-h-[38px] px-4 py-1.5 rounded-md text-xs font-semibold ${
              tab === 'mark' ? 'bg-white text-[#0B192C] shadow-xs' : 'text-slate-600'
            }`}
          >
            Mark Daily
          </button>
          <button
            type="button"
            onClick={() => setTab('summary')}
            className={`flex-1 sm:flex-none min-h-[38px] px-4 py-1.5 rounded-md text-xs font-semibold ${
              tab === 'summary' ? 'bg-white text-[#0B192C] shadow-xs' : 'text-slate-600'
            }`}
          >
            Monthly Summary
          </button>
        </div>
      </div>

      {tab === 'mark' ? (
        <>
          <div className="bg-white rounded-xl border border-slate-200 p-4 grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Attendance Date</label>
              <input
                type="date"
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                className="w-full min-h-[44px] rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Select Batch</label>
              <select
                value={selectedBatchId}
                onChange={(e) => setSelectedBatchId(e.target.value)}
                className="w-full min-h-[44px] rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                {data.batches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.batchName} ({b.startTime}–{b.endTime})
                  </option>
                ))}
              </select>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={setAllPresent}
                className="flex-1 min-h-[44px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-[#0B192C] hover:bg-slate-50"
              >
                Mark All Present
              </button>
              <button
                type="button"
                onClick={handleSaveAttendance}
                disabled={saving || batchStudents.length === 0}
                className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#0B192C] px-4 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-[#132945] disabled:opacity-60"
              >
                <Save className="w-4 h-4 text-[#C89B3C]" />
                {saving ? 'Saving...' : 'Save'}
              </button>
            </div>
          </div>

          {batchStudents.length === 0 ? (
            <div className="bg-white rounded-xl border border-slate-200 p-10 text-center space-y-2">
              <Users className="w-8 h-8 text-slate-400 mx-auto" />
              <p className="text-sm font-semibold text-[#0B192C]">No active students assigned to this batch</p>
              <p className="text-xs text-slate-500">Assign students to this batch in the Students module.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {batchStudents.map((st) => {
                const current = marks[st.id] || { status: 'Present' as AttendanceStatus, remarks: '' };
                return (
                  <div
                    key={st.id}
                    className="bg-white rounded-xl border border-slate-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div>
                      <p className="text-base font-bold text-[#0B192C]">{st.fullName}</p>
                      <p className="text-xs text-slate-500 font-mono-num">
                        {st.studentCode} · {st.mobile}
                      </p>
                    </div>

                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                      <div className="grid grid-cols-3 gap-2">
                        {(
                          [
                            { value: 'Present', icon: Check, activeCls: 'bg-emerald-700 text-white border-emerald-700' },
                            { value: 'Absent', icon: X, activeCls: 'bg-red-600 text-white border-red-600' },
                            { value: 'Leave', icon: Clock, activeCls: 'bg-amber-600 text-white border-amber-600' },
                          ] as const
                        ).map((opt) => {
                          const Icon = opt.icon;
                          const isSelected = current.status === opt.value;
                          return (
                            <button
                              key={opt.value}
                              type="button"
                              onClick={() =>
                                setMarks((prev) => ({
                                  ...prev,
                                  [st.id]: { ...current, status: opt.value },
                                }))
                              }
                              className={`min-h-[44px] px-3 py-2 rounded-lg border text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors ${
                                isSelected
                                  ? opt.activeCls
                                  : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                              }`}
                            >
                              <Icon className="w-3.5 h-3.5" />
                              {opt.value}
                            </button>
                          );
                        })}
                      </div>
                      <input
                        type="text"
                        value={current.remarks}
                        onChange={(e) =>
                          setMarks((prev) => ({
                            ...prev,
                            [st.id]: { ...current, remarks: e.target.value },
                          }))
                        }
                        placeholder="Optional note"
                        className="min-h-[44px] rounded-lg border border-slate-200 px-3 py-2 text-xs sm:w-44"
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      ) : (
        <div className="space-y-4">
          <div className="bg-white rounded-xl border border-slate-200 p-4 flex items-center justify-between gap-3">
            <span className="text-sm font-semibold text-[#0B192C]">Select Month</span>
            <input
              type="month"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="min-h-[44px] rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div className="bg-white rounded-xl border border-slate-200 divide-y divide-slate-100">
            {studentMonthlyStats.map((row) => (
              <div key={row.student.id} className="p-4 flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-bold text-[#0B192C]">{row.student.fullName}</p>
                  <p className="text-xs text-slate-500">
                    {row.present} Present · {row.absent} Absent · {row.leave} Leave ({row.total} marked)
                  </p>
                </div>
                <span className="text-base font-bold font-mono-num text-[#0B192C]">
                  {row.total > 0 ? `${row.pct}%` : '—'}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
