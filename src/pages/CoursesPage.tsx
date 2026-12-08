import React, { useMemo, useState } from 'react';
import { Plus, Edit3, Archive, Users, Music, GraduationCap } from 'lucide-react';
import type { AcademyDataset, Course, Department } from '../shared/types';
import { executeAcademyAction, formatINR } from '../lib/api';
import { Modal } from '../components/Modal';

interface CoursesPageProps {
  data: AcademyDataset;
  onRefresh: () => Promise<void>;
  onNotify: (type: 'success' | 'error' | 'info', msg: string) => void;
  openAddTrigger?: number;
}

export const CoursesPage: React.FC<CoursesPageProps> = ({ data, onRefresh, onNotify, openAddTrigger }) => {
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Course | null>(null);
  const [rosterCourse, setRosterCourse] = useState<Course | null>(null);
  const [saving, setSaving] = useState(false);

  const [name, setName] = useState('');
  const [department, setDepartment] = useState<Department>('Music');
  const [category, setCategory] = useState('Guitar');
  const [monthlyFee, setMonthlyFee] = useState(2000);
  const [durationMonths, setDurationMonths] = useState(12);
  const [description, setDescription] = useState('');

  const openAdd = (defaultDept: Department = 'Music') => {
    setEditing(null);
    setName('');
    setDepartment(defaultDept);
    setCategory(defaultDept === 'Music' ? 'Guitar' : '10th Standard');
    setMonthlyFee(2000);
    setDurationMonths(12);
    setDescription('');
    setFormOpen(true);
  };

  React.useEffect(() => {
    if (openAddTrigger && openAddTrigger > 0) {
      openAdd('Music');
    }
  }, [openAddTrigger]);

  const openEdit = (c: Course) => {
    setEditing(c);
    setName(c.name);
    setDepartment(c.department);
    setCategory(c.category);
    setMonthlyFee(c.monthlyFee);
    setDurationMonths(c.durationMonths);
    setDescription(c.description);
    setFormOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    try {
      await executeAcademyAction('save_course', {
        id: editing?.id,
        name: name.trim(),
        department,
        category,
        monthlyFee: Number(monthlyFee),
        durationMonths: Number(durationMonths),
        description: description.trim(),
        status: editing?.status || 'Active',
      });
      await onRefresh();
      setFormOpen(false);
      onNotify('success', editing ? 'Course updated.' : 'Course created.');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to save course.');
    } finally {
      setSaving(false);
    }
  };

  const handleArchive = async (c: Course) => {
    try {
      await executeAcademyAction('archive_course', { id: c.id });
      await onRefresh();
      onNotify('info', `${c.name} archived.`);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Archive failed.');
    }
  };

  const musicCourses = useMemo(
    () => data.courses.filter((c) => c.department === 'Music' && c.status !== 'Archived'),
    [data.courses]
  );
  const eduCourses = useMemo(
    () => data.courses.filter((c) => c.department === 'Education' && c.status !== 'Archived'),
    [data.courses]
  );

  const renderCourseGrid = (title: string, icon: React.ReactNode, courses: Course[], dept: Department) => (
    <section className="space-y-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          {icon}
          <h2 className="text-lg font-bold text-[#0B192C]">{title}</h2>
          <span className="text-xs text-slate-500 font-mono-num">({courses.length})</span>
        </div>
        <button
          type="button"
          onClick={() => openAdd(dept)}
          className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-[#0B192C] hover:bg-slate-50"
        >
          <Plus className="w-3.5 h-3.5" />
          Add {dept} Course
        </button>
      </div>

      {courses.length === 0 ? (
        <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-sm text-slate-500">
          No active {dept.toLowerCase()} courses yet.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {courses.map((c) => {
            const enrolled = data.students.filter(
              (s) => s.status !== 'Archived' && s.courses.includes(c.id)
            );
            const courseBatches = data.batches.filter((b) => b.courseId === c.id && b.status !== 'Archived');
            return (
              <div key={c.id} className="bg-white rounded-xl border border-slate-200 p-5 flex flex-col justify-between">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-xs font-medium text-[#9A7422]">{c.category || c.department}</span>
                    <span className="text-xs font-mono-num text-slate-500">{c.durationMonths} mo</span>
                  </div>
                  <h3 className="text-base font-bold text-[#0B192C] mt-1">{c.name}</h3>
                  <p className="text-xs text-slate-600 mt-1.5 line-clamp-2">
                    {c.description || 'Structured academy curriculum.'}
                  </p>
                </div>

                <div className="mt-5 pt-4 border-t border-slate-100 space-y-3">
                  <div className="flex items-center justify-between text-sm">
                    <span className="font-bold font-mono-num text-[#0B192C]">
                      {formatINR(c.monthlyFee)}/mo
                    </span>
                    <span className="text-xs text-slate-500">
                      {enrolled.length} students · {courseBatches.length} batches
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setRosterCourse(c)}
                      className="flex-1 min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-100 text-[#0B192C] text-xs font-semibold hover:bg-slate-200"
                    >
                      <Users className="w-3.5 h-3.5" />
                      Students
                    </button>
                    <button
                      type="button"
                      onClick={() => openEdit(c)}
                      className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50"
                      aria-label={`Edit ${c.name}`}
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleArchive(c)}
                      className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:text-red-700 hover:bg-red-50"
                      aria-label={`Archive ${c.name}`}
                    >
                      <Archive className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#0B192C]">Courses &amp; Curriculum</h1>
          <p className="text-xs sm:text-sm text-slate-500">
            Music instruments and Academic tuition programs managed separately
          </p>
        </div>
        <button
          type="button"
          onClick={() => openAdd('Music')}
          className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-lg bg-[#0B192C] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#132945]"
        >
          <Plus className="w-4 h-4 text-[#C89B3C]" />
          New Course
        </button>
      </div>

      {renderCourseGrid(
        'Music Department',
        <Music className="w-5 h-5 text-[#9A7422]" />,
        musicCourses,
        'Music'
      )}

      {renderCourseGrid(
        'Education Department',
        <GraduationCap className="w-5 h-5 text-[#0B192C]" />,
        eduCourses,
        'Education'
      )}

      {/* Course Form Modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? 'Edit Course' : 'Add New Course'}
        maxWidth="max-w-lg"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Course Name *</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full min-h-[44px] rounded-lg border border-slate-300 px-3 py-2 text-sm"
              placeholder="e.g. Trinity Grade Guitar"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Department</label>
              <select
                value={department}
                onChange={(e) => setDepartment(e.target.value as Department)}
                className="w-full min-h-[44px] rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                <option value="Music">Music</option>
                <option value="Education">Education</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Category / Instrument / Std</label>
              <input
                type="text"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full min-h-[44px] rounded-lg border border-slate-300 px-3 py-2 text-sm"
                placeholder="Guitar / 10th Standard"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Monthly Fee (₹)</label>
              <input
                type="number"
                min={0}
                required
                value={monthlyFee}
                onChange={(e) => setMonthlyFee(Number(e.target.value))}
                className="w-full min-h-[44px] rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono-num"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Duration (Months)</label>
              <input
                type="number"
                min={1}
                required
                value={durationMonths}
                onChange={(e) => setDurationMonths(Number(e.target.value))}
                className="w-full min-h-[44px] rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono-num"
              />
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Description</label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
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
              {saving ? 'Saving...' : 'Save Course'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Enrolled Students Modal */}
      <Modal
        open={Boolean(rosterCourse)}
        onClose={() => setRosterCourse(null)}
        title={rosterCourse?.name || 'Enrolled Students'}
        subtitle="Students enrolled in this course"
        maxWidth="max-w-lg"
      >
        {rosterCourse && (
          <div className="divide-y divide-slate-100">
            {data.students.filter((s) => s.status !== 'Archived' && s.courses.includes(rosterCourse.id)).length === 0 ? (
              <p className="text-sm text-slate-500 py-6 text-center">No students currently enrolled.</p>
            ) : (
              data.students
                .filter((s) => s.status !== 'Archived' && s.courses.includes(rosterCourse.id))
                .map((st) => (
                  <div key={st.id} className="py-3 flex items-center justify-between text-sm">
                    <div>
                      <p className="font-semibold text-[#0B192C]">{st.fullName}</p>
                      <p className="text-xs text-slate-500 font-mono-num">
                        {st.studentCode} · {st.mobile}
                      </p>
                    </div>
                    <span className="text-xs font-semibold text-emerald-700">{st.status}</span>
                  </div>
                ))
            )}
          </div>
        )}
      </Modal>
    </div>
  );
};
