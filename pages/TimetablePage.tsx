import React, { useMemo, useState } from 'react';
import { Plus, Clock, MapPin, Edit3 } from 'lucide-react';
import type { AcademyDataset, Department, TimetableSlot, TimetableStatus } from '../shared/types';
import { executeAcademyAction } from '../lib/api';
import { Modal } from '../components/Modal';

interface TimetablePageProps {
  data: AcademyDataset;
  onRefresh: () => Promise<void>;
  onNotify: (type: 'success' | 'error' | 'info', msg: string) => void;
}

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

export const TimetablePage: React.FC<TimetablePageProps> = ({ data, onRefresh, onNotify }) => {
  const todayDay = DAYS[(new Date().getDay() + 6) % 7];
  const [selectedDay, setSelectedDay] = useState<string>(todayDay);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<TimetableSlot | null>(null);
  const [saving, setSaving] = useState(false);

  const [dayOfWeek, setDayOfWeek] = useState(todayDay);
  const [batchId, setBatchId] = useState(data.batches[0]?.id || '');
  const [title, setTitle] = useState('');
  const [department, setDepartment] = useState<Department>('Music');
  const [startTime, setStartTime] = useState('17:00');
  const [endTime, setEndTime] = useState('18:00');
  const [room, setRoom] = useState('Music Studio A');
  const [status, setStatus] = useState<TimetableStatus>('Scheduled');
  const [notes, setNotes] = useState('');

  const openAdd = () => {
    setEditing(null);
    const b = data.batches[0];
    setDayOfWeek(selectedDay);
    setBatchId(b?.id || '');
    setTitle(b?.batchName || '');
    setDepartment(b?.department || 'Music');
    setStartTime(b?.startTime || '17:00');
    setEndTime(b?.endTime || '18:00');
    setRoom('Music Studio A');
    setStatus('Scheduled');
    setNotes('');
    setFormOpen(true);
  };

  const openEdit = (slot: TimetableSlot) => {
    setEditing(slot);
    setDayOfWeek(slot.dayOfWeek);
    setBatchId(slot.batchId);
    setTitle(slot.title);
    setDepartment(slot.department);
    setStartTime(slot.startTime);
    setEndTime(slot.endTime);
    setRoom(slot.room);
    setStatus(slot.status);
    setNotes(slot.notes || '');
    setFormOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const b = data.batches.find((item) => item.id === batchId);
    setSaving(true);
    try {
      await executeAcademyAction('save_timetable_slot', {
        id: editing?.id,
        dayOfWeek,
        batchId,
        courseId: b?.courseId || '',
        title: title.trim() || b?.batchName || 'Class Session',
        department,
        startTime,
        endTime,
        room: room.trim(),
        status,
        notes: notes.trim(),
      });
      await onRefresh();
      setFormOpen(false);
      onNotify('success', 'Timetable slot saved.');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to save slot.');
    } finally {
      setSaving(false);
    }
  };

  const daySlots = useMemo(() => {
    return data.timetable
      .filter((t) => t.dayOfWeek === selectedDay)
      .sort((a, b) => a.startTime.localeCompare(b.startTime));
  }, [data.timetable, selectedDay]);

  const statusTone = (s: TimetableStatus) => {
    if (s === 'Cancelled') return 'text-red-600';
    if (s === 'Rescheduled') return 'text-amber-700';
    if (s === 'Completed') return 'text-emerald-700';
    return 'text-[#0B192C]';
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#0B192C]">Weekly Timetable</h1>
          <p className="text-xs sm:text-sm text-slate-500">
            Daily schedules, room allocations, rescheduled and cancelled classes
          </p>
        </div>
        <button
          type="button"
          onClick={openAdd}
          className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-lg bg-[#0B192C] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#132945]"
        >
          <Plus className="w-4 h-4 text-[#C89B3C]" />
          Add Class Slot
        </button>
      </div>

      {/* Mobile & Desktop Day Scroller */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {DAYS.map((day) => {
          const count = data.timetable.filter((t) => t.dayOfWeek === day).length;
          const active = selectedDay === day;
          return (
            <button
              key={day}
              type="button"
              onClick={() => setSelectedDay(day)}
              className={`min-h-[44px] px-4 py-2 rounded-xl border text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                active
                  ? 'bg-[#0B192C] text-white border-[#0B192C]'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              {day.slice(0, 3)} ({count})
            </button>
          );
        })}
      </div>

      {/* Selected Day Schedule */}
      <div className="bg-white rounded-xl border border-slate-200 divide-y divide-slate-100">
        {daySlots.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            No classes scheduled on {selectedDay}.
          </div>
        ) : (
          daySlots.map((slot) => (
            <div key={slot.id} className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-xs">
                  <span className="font-semibold text-[#9A7422]">{slot.department}</span>
                  <span>·</span>
                  <span className={`font-semibold ${statusTone(slot.status)}`}>{slot.status}</span>
                </div>
                <h3 className="text-base font-bold text-[#0B192C]">{slot.title}</h3>
                <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600">
                  <span className="inline-flex items-center gap-1 font-mono-num">
                    <Clock className="w-3.5 h-3.5 text-slate-400" />
                    {slot.startTime} – {slot.endTime}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-slate-400" />
                    {slot.room}
                  </span>
                </div>
                {slot.notes && <p className="text-xs text-slate-500">{slot.notes}</p>}
              </div>

              <button
                type="button"
                onClick={() => openEdit(slot)}
                className="min-h-[44px] px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-[#0B192C] hover:bg-slate-50 inline-flex items-center justify-center gap-1.5 shrink-0"
              >
                <Edit3 className="w-3.5 h-3.5" />
                Edit / Status
              </button>
            </div>
          ))
        )}
      </div>

      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? 'Edit Class Slot' : 'Add Weekly Class Slot'}
        maxWidth="max-w-lg"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Day of Week</label>
              <select
                value={dayOfWeek}
                onChange={(e) => setDayOfWeek(e.target.value)}
                className="w-full min-h-[44px] rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                {DAYS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Batch</label>
              <select
                value={batchId}
                onChange={(e) => {
                  const id = e.target.value;
                  setBatchId(id);
                  const b = data.batches.find((item) => item.id === id);
                  if (b) {
                    setTitle(b.batchName);
                    setDepartment(b.department);
                    setStartTime(b.startTime);
                    setEndTime(b.endTime);
                  }
                }}
                className="w-full min-h-[44px] rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                {data.batches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.batchName}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Class Title *</label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full min-h-[44px] rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Start</label>
              <input
                type="time"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="w-full min-h-[44px] rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">End</label>
              <input
                type="time"
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                className="w-full min-h-[44px] rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="col-span-2 sm:col-span-1">
              <label className="block text-sm font-medium text-slate-700 mb-1">Status</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as TimetableStatus)}
                className="w-full min-h-[44px] rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                <option value="Scheduled">Scheduled</option>
                <option value="Completed">Completed</option>
                <option value="Rescheduled">Rescheduled</option>
                <option value="Cancelled">Cancelled</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Studio / Hall</label>
            <input
              type="text"
              value={room}
              onChange={(e) => setRoom(e.target.value)}
              className="w-full min-h-[44px] rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Notes</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full min-h-[44px] rounded-lg border border-slate-300 px-3 py-2 text-sm"
              placeholder="Reschedule reason or topic"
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
              {saving ? 'Saving...' : 'Save Slot'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
