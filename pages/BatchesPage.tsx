import React, { useState } from 'react';
import { Plus, Edit3, Clock, Users } from 'lucide-react';
import type { AcademyDataset, Batch, Department } from '../shared/types';
import { executeAcademyAction } from '../lib/api';
import { Modal } from '../components/Modal';

interface BatchesPageProps {
  data: AcademyDataset;
  onRefresh: () => Promise<void>;
  onNotify: (type: 'success' | 'error' | 'info', msg: string) => void;
}

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export const BatchesPage: React.FC<BatchesPageProps> = ({ data, onRefresh, onNotify }) => {
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Batch | null>(null);
  const [saving, setSaving] = useState(false);

  const [batchName, setBatchName] = useState('');
  const [courseId, setCourseId] = useState(data.courses[0]?.id || '');
  const [department, setDepartment] = useState<Department>('Music');
  const [days, setDays] = useState<string[]>(['Mon', 'Wed', 'Fri']);
  const [startTime, setStartTime] = useState('17:00');
  const [endTime, setEndTime] = useState('18:00');
  const [maxStudents, setMaxStudents] = useState(12);
  const [instructor, setInstructor] = useState('Academy Faculty');
  const [status, setStatus] = useState<Batch['status']>('Active');

  const openAdd = () => {
    setEditing(null);
    setBatchName('');
    const firstCourse = data.courses[0];
    setCourseId(firstCourse?.id || '');
    setDepartment(firstCourse?.department || 'Music');
    setDays(['Mon', 'Wed', 'Fri']);
    setStartTime('17:00');
    setEndTime('18:00');
    setMaxStudents(12);
    setInstructor('Academy Faculty');
    setStatus('Active');
    setFormOpen(true);
  };

  const openEdit = (b: Batch) => {
    setEditing(b);
    setBatchName(b.batchName);
    setCourseId(b.courseId);
    setDepartment(b.department);
    setDays(b.days);
    setStartTime(b.startTime);
    setEndTime(b.endTime);
    setMaxStudents(b.maxStudents);
    setInstructor(b.instructor);
    setStatus(b.status);
    setFormOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!batchName.trim() || !courseId) {
      onNotify('error', 'Batch name and course are required.');
      return;
    }
    setSaving(true);
    try {
      await executeAcademyAction('save_batch', {
        id: editing?.id,
        batchName: batchName.trim(),
        courseId,
        department,
        days,
        startTime,
        endTime,
        maxStudents: Number(maxStudents),
        instructor: instructor.trim(),
        status,
      });
      await onRefresh();
      setFormOpen(false);
      onNotify('success', editing ? 'Batch updated.' : 'Batch created.');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to save batch.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#0B192C]">Batches &amp; Capacity</h1>
          <p className="text-xs sm:text-sm text-slate-500">
            Manage batch timings, weekly days, capacity, and student assignments
          </p>
        </div>
        <button
          type="button"
          onClick={openAdd}
          className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-lg bg-[#0B192C] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#132945]"
        >
          <Plus className="w-4 h-4 text-[#C89B3C]" />
          Create Batch
        </button>
      </div>

      {data.batches.length === 0 ? (
        <div className="bg-white rounded-xl border border-slate-200 p-10 text-center text-sm text-slate-500">
          No batches created yet.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {data.batches.map((b) => {
            const crs = data.courses.find((c) => c.id === b.courseId);
            const enrolledCount = data.students.filter(
              (s) => s.status !== 'Archived' && s.batchIds.includes(b.id)
            ).length;
            const fillPct = b.maxStudents > 0 ? Math.min(100, Math.round((enrolledCount / b.maxStudents) * 100)) : 0;

            return (
              <div key={b.id} className="bg-white rounded-xl border border-slate-200 p-5 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-mono-num text-slate-500">{b.id}</span>
                    <span
                      className={`font-semibold ${
                        b.status === 'Active' ? 'text-emerald-700' : 'text-amber-700'
                      }`}
                    >
                      {b.status}
                    </span>
                  </div>
                  <h3 className="text-base font-bold text-[#0B192C] mt-1">{b.batchName}</h3>
                  <p className="text-xs text-[#9A7422] font-medium mt-0.5">
                    {crs?.name || b.courseId} · {b.department}
                  </p>

                  <div className="mt-4 space-y-2 text-xs text-slate-600">
                    <div className="flex items-center gap-2">
                      <Clock className="w-3.5 h-3.5 text-slate-400" />
                      <span className="font-mono-num font-medium text-[#0B192C]">
                        {b.startTime} – {b.endTime}
                      </span>
                      <span>· {b.days.join(', ')}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Users className="w-3.5 h-3.5 text-slate-400" />
                      <span>
                        <strong className="font-mono-num text-[#0B192C]">{enrolledCount}</strong> /{' '}
                        <span className="font-mono-num">{b.maxStudents}</span> students · {b.instructor}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="mt-4 pt-3 border-t border-slate-100 space-y-3">
                  <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#0B192C] rounded-full"
                      style={{ width: `${fillPct}%` }}
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => openEdit(b)}
                    className="w-full min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-[#0B192C] hover:bg-slate-50"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    Edit Schedule
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? `Edit Batch · ${editing.id}` : 'Create New Batch'}
        maxWidth="max-w-lg"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Batch Name *</label>
            <input
              type="text"
              required
              value={batchName}
              onChange={(e) => setBatchName(e.target.value)}
              className="w-full min-h-[44px] rounded-lg border border-slate-300 px-3 py-2 text-sm"
              placeholder="e.g. Guitar Evening Alpha"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Course *</label>
              <select
                value={courseId}
                onChange={(e) => {
                  const id = e.target.value;
                  setCourseId(id);
                  const found = data.courses.find((c) => c.id === id);
                  if (found) setDepartment(found.department);
                }}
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
              <label className="block text-sm font-medium text-slate-700 mb-1">Instructor</label>
              <input
                type="text"
                value={instructor}
                onChange={(e) => setInstructor(e.target.value)}
                className="w-full min-h-[44px] rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">Batch Days</label>
            <div className="flex flex-wrap gap-1.5">
              {WEEKDAYS.map((day) => {
                const active = days.includes(day);
                return (
                  <button
                    key={day}
                    type="button"
                    onClick={() =>
                      setDays((prev) =>
                        prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day]
                      )
                    }
                    className={`min-h-[40px] px-3 py-1.5 rounded-lg border text-xs font-semibold ${
                      active
                        ? 'bg-[#0B192C] text-white border-[#0B192C]'
                        : 'bg-white text-slate-700 border-slate-300'
                    }`}
                  >
                    {day}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Start Time</label>
              <input
                type="time"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="w-full min-h-[44px] rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">End Time</label>
              <input
                type="time"
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                className="w-full min-h-[44px] rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="col-span-2 sm:col-span-1">
              <label className="block text-sm font-medium text-slate-700 mb-1">Max Students</label>
              <input
                type="number"
                min={1}
                value={maxStudents}
                onChange={(e) => setMaxStudents(Number(e.target.value))}
                className="w-full min-h-[44px] rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono-num"
              />
            </div>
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
              {saving ? 'Saving...' : 'Save Batch'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
