import React, { useMemo, useState } from 'react';
import {
  Plus,
  Search,
  Edit3,
  Archive,
  Eye,
  Phone,
  BookOpen,
  CreditCard,
  ClipboardCheck,
  FileText,
  User,
} from 'lucide-react';
import type { AcademyDataset, Department, PaymentTransaction, Student, StudentStatus } from '../shared/types';
import { executeAcademyAction, formatDisplayDate, formatINR } from '../lib/api';
import { Modal } from '../components/Modal';

interface StudentsPageProps {
  data: AcademyDataset;
  onRefresh: () => Promise<void>;
  onNotify: (type: 'success' | 'error' | 'info', msg: string) => void;
  onOpenReceipt: (payment: PaymentTransaction) => void;
  openAddTrigger?: number;
}

const STANDARDS = [
  '8th Standard',
  '9th Standard',
  '10th Standard',
  '11th Standard',
  '12th Standard',
  'Graduation',
  'Other / Music Only',
];

const SUBJECT_OPTIONS = ['Mathematics', 'English', 'Physics', 'Other Subjects'];

export const StudentsPage: React.FC<StudentsPageProps> = ({
  data,
  onRefresh,
  onNotify,
  onOpenReceipt,
  openAddTrigger,
}) => {
  const [search, setSearch] = useState('');
  const [deptFilter, setDeptFilter] = useState<string>('All');
  const [courseFilter, setCourseFilter] = useState<string>('All');
  const [standardFilter, setStandardFilter] = useState<string>('All');
  const [batchFilter, setBatchFilter] = useState<string>('All');
  const [showArchived, setShowArchived] = useState(false);

  const [formOpen, setFormOpen] = useState(false);
  const [editingStudent, setEditingStudent] = useState<Student | null>(null);
  const [profileStudent, setProfileStudent] = useState<Student | null>(null);
  const [profileTab, setProfileTab] = useState<'overview' | 'courses' | 'payments' | 'attendance' | 'notes'>('overview');
  const [saving, setSaving] = useState(false);

  // Form State
  const [fullName, setFullName] = useState('');
  const [photoUrl, setPhotoUrl] = useState('');
  const [mobile, setMobile] = useState('');
  const [parentName, setParentName] = useState('');
  const [parentMobile, setParentMobile] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');
  const [dob, setDob] = useState('');
  const [admissionDate, setAdmissionDate] = useState(new Date().toISOString().slice(0, 10));
  const [department, setDepartment] = useState<Department>('Music');
  const [selectedCourses, setSelectedCourses] = useState<string[]>([]);
  const [selectedSubjects, setSelectedSubjects] = useState<string[]>([]);
  const [standard, setStandard] = useState('Other / Music Only');
  const [selectedBatches, setSelectedBatches] = useState<string[]>([]);
  const [monthlyFees, setMonthlyFees] = useState<number>(0);
  const [feeDueDay, setFeeDueDay] = useState<number>(5);
  const [status, setStatus] = useState<StudentStatus>('Active');
  const [notes, setNotes] = useState('');

  const openCreateModal = () => {
    setEditingStudent(null);
    setFullName('');
    setPhotoUrl('');
    setMobile('');
    setParentName('');
    setParentMobile('');
    setEmail('');
    setAddress('');
    setDob('');
    setAdmissionDate(new Date().toISOString().slice(0, 10));
    setDepartment('Music');
    setSelectedCourses([]);
    setSelectedSubjects([]);
    setStandard('Other / Music Only');
    setSelectedBatches([]);
    setMonthlyFees(0);
    setFeeDueDay(5);
    setStatus('Active');
    setNotes('');
    setFormOpen(true);
  };

  React.useEffect(() => {
    if (openAddTrigger && openAddTrigger > 0) {
      openCreateModal();
    }
  }, [openAddTrigger]);

  const openEditModal = (st: Student) => {
    setEditingStudent(st);
    setFullName(st.fullName);
    setPhotoUrl(st.photoUrl || '');
    setMobile(st.mobile);
    setParentName(st.parentName);
    setParentMobile(st.parentMobile);
    setEmail(st.email);
    setAddress(st.address);
    setDob(st.dob);
    setAdmissionDate(st.admissionDate || new Date().toISOString().slice(0, 10));
    setDepartment(st.department);
    setSelectedCourses(st.courses);
    setSelectedSubjects(st.subjects);
    setStandard(st.standard || 'Other / Music Only');
    setSelectedBatches(st.batchIds);
    setMonthlyFees(st.monthlyFees);
    setFeeDueDay(st.feeDueDay || 5);
    setStatus(st.status);
    setNotes(st.notes);
    setFormOpen(true);
  };

  const toggleCourse = (courseId: string) => {
    setSelectedCourses((prev) => {
      const next = prev.includes(courseId) ? prev.filter((id) => id !== courseId) : [...prev, courseId];
      const suggestedSum = data.courses
        .filter((c) => next.includes(c.id))
        .reduce((sum, c) => sum + Number(c.monthlyFee || 0), 0);
      setMonthlyFees(suggestedSum);
      return next;
    });
  };

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 400 * 1024) {
      onNotify('error', 'Please pick a photo smaller than 400 KB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setPhotoUrl(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handleSaveStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim() || !mobile.trim()) {
      onNotify('error', 'Student full name and mobile number are required.');
      return;
    }
    setSaving(true);
    try {
      await executeAcademyAction('save_student', {
        id: editingStudent?.id,
        studentCode: editingStudent?.studentCode,
        fullName: fullName.trim(),
        photoUrl,
        mobile: mobile.trim(),
        parentName: parentName.trim(),
        parentMobile: parentMobile.trim(),
        email: email.trim(),
        address: address.trim(),
        dob,
        admissionDate,
        department,
        courses: selectedCourses,
        subjects: selectedSubjects,
        standard,
        batchIds: selectedBatches,
        monthlyFees: Number(monthlyFees || 0),
        feeDueDay: Number(feeDueDay || 5),
        status,
        notes: notes.trim(),
      });
      await onRefresh();
      setFormOpen(false);
      onNotify('success', editingStudent ? 'Student record updated.' : 'New student registered.');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to save student.');
    } finally {
      setSaving(false);
    }
  };

  const handleArchive = async (st: Student) => {
    try {
      await executeAcademyAction('archive_student', { id: st.id });
      await onRefresh();
      onNotify('info', `${st.fullName} moved to archive.`);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Archive failed.');
    }
  };

  const getStudentBalance = (studentId: string) =>
    data.fees
      .filter((f) => f.studentId === studentId && f.pendingAmount > 0)
      .reduce((sum, f) => sum + Number(f.pendingAmount || 0), 0);

  const filteredStudents = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.students.filter((st) => {
      if (!showArchived && st.status === 'Archived') return false;
      if (deptFilter !== 'All' && st.department !== deptFilter) return false;
      if (courseFilter !== 'All' && !st.courses.includes(courseFilter)) return false;
      if (standardFilter !== 'All' && st.standard !== standardFilter) return false;
      if (batchFilter !== 'All' && !st.batchIds.includes(batchFilter)) return false;
      if (q) {
        const hay = `${st.fullName} ${st.studentCode} ${st.mobile} ${st.parentName} ${st.parentMobile}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [data.students, search, deptFilter, courseFilter, standardFilter, batchFilter, showArchived]);

  const activeProfileData = useMemo(() => {
    if (!profileStudent) return null;
    const latest = data.students.find((s) => s.id === profileStudent.id) || profileStudent;
    const fees = data.fees.filter((f) => f.studentId === latest.id);
    const payments = data.payments.filter((p) => p.studentId === latest.id);
    const attendance = data.attendance.filter((a) => a.studentId === latest.id);
    const presentCount = attendance.filter((a) => a.status === 'Present').length;
    const attendancePct = attendance.length > 0 ? Math.round((presentCount / attendance.length) * 100) : 0;
    const outstanding = fees.reduce((s, f) => s + Number(f.pendingAmount || 0), 0);
    return { student: latest, fees, payments, attendance, attendancePct, outstanding };
  }, [profileStudent, data]);

  return (
    <div className="space-y-5">
      {/* Header & Action */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#0B192C]">Students Directory</h1>
          <p className="text-xs sm:text-sm text-slate-500">
            {filteredStudents.length} students shown · Multi-course &amp; parent tracking
          </p>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-lg bg-[#0B192C] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#132945] transition-colors whitespace-nowrap"
        >
          <Plus className="w-4 h-4 text-[#C89B3C]" />
          Register Student
        </button>
      </div>

      {/* Filters Bar */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="relative lg:col-span-2">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, ID, mobile or parent..."
              className="w-full min-h-[44px] rounded-lg border border-slate-300 pl-10 pr-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#0B192C]"
            />
          </div>
          <select
            value={deptFilter}
            onChange={(e) => setDeptFilter(e.target.value)}
            className="min-h-[44px] rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#0B192C]"
          >
            <option value="All">All Departments</option>
            <option value="Music">Music Department</option>
            <option value="Education">Education Department</option>
          </select>
          <select
            value={courseFilter}
            onChange={(e) => setCourseFilter(e.target.value)}
            className="min-h-[44px] rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#0B192C]"
          >
            <option value="All">All Courses</option>
            {data.courses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <select
            value={batchFilter}
            onChange={(e) => setBatchFilter(e.target.value)}
            className="min-h-[44px] rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#0B192C]"
          >
            <option value="All">All Batches</option>
            {data.batches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.batchName}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex items-center gap-2">
            <select
              value={standardFilter}
              onChange={(e) => setStandardFilter(e.target.value)}
              className="min-h-[38px] rounded-lg border border-slate-200 px-3 py-1.5 text-xs bg-slate-50"
            >
              <option value="All">All Standards</option>
              {STANDARDS.map((std) => (
                <option key={std} value={std}>
                  {std}
                </option>
              ))}
            </select>
          </div>
          <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer min-h-[36px]">
            <input
              type="checkbox"
              checked={showArchived}
              onChange={(e) => setShowArchived(e.target.checked)}
              className="rounded border-slate-300"
            />
            Show archived students
          </label>
        </div>
      </div>

      {/* Empty State */}
      {filteredStudents.length === 0 ? (
        <div className="bg-white rounded-xl border border-slate-200 p-10 text-center">
          <p className="text-base font-semibold text-[#0B192C]">No matching students found</p>
          <p className="text-sm text-slate-500 mt-1">
            Adjust your filters or register a new student in Olivet Tutors.
          </p>
          <button
            type="button"
            onClick={openCreateModal}
            className="mt-4 min-h-[44px] inline-flex items-center gap-2 rounded-lg bg-[#0B192C] px-4 py-2 text-sm font-semibold text-white"
          >
            <Plus className="w-4 h-4" />
            Register Student
          </button>
        </div>
      ) : (
        <>
          {/* Desktop Table */}
          <div className="hidden lg:block bg-white rounded-xl border border-slate-200 overflow-hidden">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#0B192C] text-white text-xs font-semibold">
                  <th className="py-3 px-4">Student</th>
                  <th className="py-3 px-4">Department &amp; Courses</th>
                  <th className="py-3 px-4">Contact</th>
                  <th className="py-3 px-4 text-right">Monthly Fee</th>
                  <th className="py-3 px-4 text-right">Outstanding</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredStudents.map((st) => {
                  const balance = getStudentBalance(st.id);
                  const courseNames = data.courses
                    .filter((c) => st.courses.includes(c.id))
                    .map((c) => c.name)
                    .join(', ');
                  return (
                    <tr key={st.id} className="hover:bg-slate-50 transition-colors">
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3">
                          {st.photoUrl ? (
                            <img
                              src={st.photoUrl}
                              alt={st.fullName}
                              className="w-9 h-9 rounded-full object-cover border border-slate-200 shrink-0"
                            />
                          ) : (
                            <div className="w-9 h-9 rounded-full bg-slate-100 flex items-center justify-center text-xs font-bold text-[#0B192C] shrink-0">
                              {st.fullName.slice(0, 2).toUpperCase()}
                            </div>
                          )}
                          <div>
                            <button
                              type="button"
                              onClick={() => {
                                setProfileStudent(st);
                                setProfileTab('overview');
                              }}
                              className="font-semibold text-[#0B192C] hover:underline text-left"
                            >
                              {st.fullName}
                            </button>
                            <p className="text-xs text-slate-500 font-mono-num">
                              {st.studentCode} · {st.standard || st.department}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <p className="font-medium text-[#0B192C]">{st.department}</p>
                        <p className="text-xs text-slate-500 max-w-xs truncate">
                          {courseNames || 'No course assigned'}
                        </p>
                      </td>
                      <td className="py-3 px-4">
                        <p className="font-mono-num text-slate-700">{st.mobile}</p>
                        <p className="text-xs text-slate-500 truncate">
                          Parent: {st.parentName || '—'}
                        </p>
                      </td>
                      <td className="py-3 px-4 text-right font-mono-num font-medium text-[#0B192C]">
                        {formatINR(st.monthlyFees)}
                      </td>
                      <td
                        className={`py-3 px-4 text-right font-mono-num font-semibold ${
                          balance > 0 ? 'text-red-600' : 'text-emerald-700'
                        }`}
                      >
                        {formatINR(balance)}
                      </td>
                      <td className="py-3 px-4 text-xs font-semibold">
                        <span
                          className={
                            st.status === 'Active'
                              ? 'text-emerald-700'
                              : st.status === 'Archived'
                              ? 'text-slate-400'
                              : 'text-amber-700'
                          }
                        >
                          {st.status}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setProfileStudent(st);
                              setProfileTab('overview');
                            }}
                            className="p-2 rounded-lg text-slate-600 hover:bg-slate-100 hover:text-[#0B192C]"
                            title="View profile"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditModal(st)}
                            className="p-2 rounded-lg text-slate-600 hover:bg-slate-100 hover:text-[#0B192C]"
                            title="Edit student"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          {st.status !== 'Archived' && (
                            <button
                              type="button"
                              onClick={() => handleArchive(st)}
                              className="p-2 rounded-lg text-slate-500 hover:bg-red-50 hover:text-red-700"
                              title="Archive student"
                            >
                              <Archive className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile Cards */}
          <div className="lg:hidden space-y-3">
            {filteredStudents.map((st) => {
              const balance = getStudentBalance(st.id);
              const courseNames = data.courses
                .filter((c) => st.courses.includes(c.id))
                .map((c) => c.name)
                .join(', ');
              return (
                <div
                  key={st.id}
                  className="bg-white rounded-xl border border-slate-200 p-4 space-y-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-base font-bold text-[#0B192C] truncate">{st.fullName}</p>
                      <p className="text-xs text-slate-500 font-mono-num mt-0.5">
                        {st.studentCode} · {st.department} · {st.status}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-xs text-slate-500">Outstanding</p>
                      <p
                        className={`text-sm font-bold font-mono-num ${
                          balance > 0 ? 'text-red-600' : 'text-emerald-700'
                        }`}
                      >
                        {formatINR(balance)}
                      </p>
                    </div>
                  </div>
                  <p className="text-xs text-slate-600 truncate">
                    {courseNames || 'No course assigned'} · Fee {formatINR(st.monthlyFees)}/mo
                  </p>
                  <div className="flex items-center gap-2 pt-2 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => {
                        setProfileStudent(st);
                        setProfileTab('overview');
                      }}
                      className="flex-1 min-h-[44px] rounded-lg bg-slate-100 text-[#0B192C] text-xs font-semibold hover:bg-slate-200"
                    >
                      View Profile
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditModal(st)}
                      className="flex-1 min-h-[44px] rounded-lg border border-slate-300 text-[#0B192C] text-xs font-semibold hover:bg-slate-50"
                    >
                      Edit
                    </button>
                    <a
                      href={`tel:${st.parentMobile || st.mobile}`}
                      className="min-w-[44px] min-h-[44px] rounded-lg border border-slate-300 flex items-center justify-center text-[#0B192C]"
                      aria-label={`Call ${st.fullName}`}
                    >
                      <Phone className="w-4 h-4" />
                    </a>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      {/* Add / Edit Student Modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editingStudent ? `Edit Student · ${editingStudent.studentCode}` : 'Register New Student'}
        subtitle="Olivet Tutors Student Admission Form"
        maxWidth="max-w-3xl"
      >
        <form onSubmit={handleSaveStudent} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Full Name *</label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full min-h-[44px] rounded-lg border border-slate-300 px-3 py-2 text-sm"
                placeholder="e.g. Aarav Deshmukh"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Mobile Number *</label>
              <input
                type="tel"
                required
                value={mobile}
                onChange={(e) => setMobile(e.target.value)}
                className="w-full min-h-[44px] rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono-num"
                placeholder="9822062881"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Parent / Guardian Name</label>
              <input
                type="text"
                value={parentName}
                onChange={(e) => setParentName(e.target.value)}
                className="w-full min-h-[44px] rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Parent Contact Number</label>
              <input
                type="tel"
                value={parentMobile}
                onChange={(e) => setParentMobile(e.target.value)}
                className="w-full min-h-[44px] rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono-num"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Email</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full min-h-[44px] rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Profile Photo (Optional)</label>
              <input
                type="file"
                accept="image/*"
                onChange={handlePhotoUpload}
                className="w-full text-xs text-slate-600 file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:bg-slate-100 file:text-xs file:font-semibold file:text-[#0B192C]"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Date of Birth</label>
              <input
                type="date"
                value={dob}
                onChange={(e) => setDob(e.target.value)}
                className="w-full min-h-[44px] rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Admission Date</label>
              <input
                type="date"
                value={admissionDate}
                onChange={(e) => setAdmissionDate(e.target.value)}
                className="w-full min-h-[44px] rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Residential Address</label>
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="w-full min-h-[44px] rounded-lg border border-slate-300 px-3 py-2 text-sm"
              placeholder="Salisbury Park, Pune"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t border-slate-100">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Primary Department</label>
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
              <label className="block text-sm font-medium text-slate-700 mb-1">Standard / Class</label>
              <select
                value={standard}
                onChange={(e) => setStandard(e.target.value)}
                className="w-full min-h-[44px] rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                {STANDARDS.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Student Status</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as StudentStatus)}
                className="w-full min-h-[44px] rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                <option value="Active">Active</option>
                <option value="Paused">Paused</option>
                <option value="Completed">Completed</option>
                <option value="Archived">Archived</option>
              </select>
            </div>
          </div>

          {/* Multi-Course Selection */}
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-2">
              Enrolled Courses (Select one or multiple)
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {data.courses
                .filter((c) => c.status === 'Active')
                .map((c) => {
                  const checked = selectedCourses.includes(c.id);
                  return (
                    <label
                      key={c.id}
                      className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2.5 text-sm cursor-pointer min-h-[44px] ${
                        checked ? 'border-[#0B192C] bg-slate-50 font-semibold' : 'border-slate-200'
                      }`}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleCourse(c.id)}
                          className="rounded border-slate-300"
                        />
                        <span className="truncate">{c.name}</span>
                      </span>
                      <span className="text-xs font-mono-num text-slate-500 shrink-0">
                        {formatINR(c.monthlyFee)}
                      </span>
                    </label>
                  );
                })}
            </div>
          </div>

          {/* Academic Subjects */}
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-2">
              Subjects (For Education Students)
            </label>
            <div className="flex flex-wrap gap-2">
              {SUBJECT_OPTIONS.map((subj) => {
                const active = selectedSubjects.includes(subj);
                return (
                  <button
                    key={subj}
                    type="button"
                    onClick={() =>
                      setSelectedSubjects((prev) =>
                        prev.includes(subj) ? prev.filter((s) => s !== subj) : [...prev, subj]
                      )
                    }
                    className={`min-h-[40px] px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors ${
                      active
                        ? 'bg-[#0B192C] text-white border-[#0B192C]'
                        : 'bg-white text-slate-700 border-slate-300'
                    }`}
                  >
                    {subj}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Batches */}
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-2">Assign Batches</label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {data.batches.map((b) => {
                const checked = selectedBatches.includes(b.id);
                return (
                  <label
                    key={b.id}
                    className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-xs cursor-pointer min-h-[42px] ${
                      checked ? 'border-[#0B192C] bg-slate-50 font-semibold' : 'border-slate-200'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setSelectedBatches((prev) =>
                          prev.includes(b.id) ? prev.filter((id) => id !== b.id) : [...prev, b.id]
                        )
                      }
                    />
                    <span className="truncate">
                      {b.batchName} ({b.startTime}–{b.endTime})
                    </span>
                  </label>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Monthly Fees (₹)</label>
              <input
                type="number"
                min={0}
                value={monthlyFees}
                onChange={(e) => setMonthlyFees(Number(e.target.value))}
                className="w-full min-h-[44px] rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono-num"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Monthly Fee Due Day (1–28)</label>
              <input
                type="number"
                min={1}
                max={28}
                value={feeDueDay}
                onChange={(e) => setFeeDueDay(Number(e.target.value))}
                className="w-full min-h-[44px] rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono-num"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Additional Notes</label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              placeholder="Exam goals, instrument level, parent preferences..."
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="min-h-[44px] px-4 py-2 rounded-lg border border-slate-300 text-sm font-semibold text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="min-h-[44px] px-5 py-2 rounded-lg bg-[#0B192C] text-white text-sm font-semibold hover:bg-[#132945] disabled:opacity-60"
            >
              {saving ? 'Saving...' : editingStudent ? 'Update Student' : 'Save Student'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Student Profile Modal with 5 Required Tabs */}
      <Modal
        open={Boolean(activeProfileData)}
        onClose={() => setProfileStudent(null)}
        title={activeProfileData?.student.fullName || 'Student Profile'}
        subtitle={
          activeProfileData
            ? `${activeProfileData.student.studentCode} · ${activeProfileData.student.department} · ${activeProfileData.student.status}`
            : ''
        }
        maxWidth="max-w-3xl"
      >
        {activeProfileData && (
          <div className="space-y-5">
            {/* Profile Tabs */}
            <div className="flex items-center gap-1 overflow-x-auto p-1 bg-slate-100 rounded-lg">
              {(
                [
                  { id: 'overview', label: 'Overview', icon: User },
                  { id: 'courses', label: 'Courses', icon: BookOpen },
                  { id: 'payments', label: 'Payments', icon: CreditCard },
                  { id: 'attendance', label: 'Attendance', icon: ClipboardCheck },
                  { id: 'notes', label: 'Notes', icon: FileText },
                ] as const
              ).map((tab) => {
                const Icon = tab.icon;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setProfileTab(tab.id)}
                    className={`min-h-[40px] flex-1 px-3 py-1.5 rounded-md text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors ${
                      profileTab === tab.id
                        ? 'bg-white text-[#0B192C] shadow-xs'
                        : 'text-slate-600 hover:text-[#0B192C]'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {profileTab === 'overview' && (
              <div className="space-y-4 text-sm">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="rounded-lg border border-slate-200 p-3.5">
                    <p className="text-xs text-slate-500">Monthly Fee</p>
                    <p className="text-lg font-bold font-mono-num text-[#0B192C] mt-1">
                      {formatINR(activeProfileData.student.monthlyFees)}
                    </p>
                  </div>
                  <div className="rounded-lg border border-slate-200 p-3.5">
                    <p className="text-xs text-slate-500">Outstanding Balance</p>
                    <p
                      className={`text-lg font-bold font-mono-num mt-1 ${
                        activeProfileData.outstanding > 0 ? 'text-red-600' : 'text-emerald-700'
                      }`}
                    >
                      {formatINR(activeProfileData.outstanding)}
                    </p>
                  </div>
                  <div className="rounded-lg border border-slate-200 p-3.5">
                    <p className="text-xs text-slate-500">Attendance Rate</p>
                    <p className="text-lg font-bold font-mono-num text-[#0B192C] mt-1">
                      {activeProfileData.attendancePct}%
                    </p>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                  <div>
                    <p className="text-xs text-slate-500">Student Mobile</p>
                    <p className="font-mono-num font-medium mt-0.5">{activeProfileData.student.mobile}</p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Parent / Guardian</p>
                    <p className="font-medium mt-0.5">
                      {activeProfileData.student.parentName || '—'} ·{' '}
                      <span className="font-mono-num">{activeProfileData.student.parentMobile || '—'}</span>
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Email</p>
                    <p className="mt-0.5">{activeProfileData.student.email || '—'}</p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Admission Date &amp; DOB</p>
                    <p className="mt-0.5 tabular-nums">
                      Admitted {formatDisplayDate(activeProfileData.student.admissionDate)} · DOB{' '}
                      {formatDisplayDate(activeProfileData.student.dob)}
                    </p>
                  </div>
                  <div className="sm:col-span-2">
                    <p className="text-xs text-slate-500">Address</p>
                    <p className="mt-0.5">{activeProfileData.student.address || '—'}</p>
                  </div>
                </div>
              </div>
            )}

            {profileTab === 'courses' && (
              <div className="space-y-3">
                <h4 className="text-sm font-bold text-[#0B192C]">Enrolled Courses</h4>
                {activeProfileData.student.courses.length === 0 ? (
                  <p className="text-sm text-slate-500">No courses assigned.</p>
                ) : (
                  <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                    {activeProfileData.student.courses.map((cid) => {
                      const c = data.courses.find((item) => item.id === cid);
                      return (
                        <div key={cid} className="p-3.5 flex items-center justify-between text-sm">
                          <div>
                            <p className="font-semibold text-[#0B192C]">{c?.name || cid}</p>
                            <p className="text-xs text-slate-500">{c?.department} · {c?.durationMonths || 6} months</p>
                          </div>
                          <span className="font-mono-num font-semibold text-[#0B192C]">
                            {formatINR(c?.monthlyFee || 0)}/mo
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}

                <h4 className="text-sm font-bold text-[#0B192C] pt-2">Assigned Batches</h4>
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                  {activeProfileData.student.batchIds.length === 0 ? (
                    <p className="p-3.5 text-sm text-slate-500">No batch assigned yet.</p>
                  ) : (
                    activeProfileData.student.batchIds.map((bid) => {
                      const b = data.batches.find((item) => item.id === bid);
                      return (
                        <div key={bid} className="p-3.5 flex items-center justify-between text-sm">
                          <div>
                            <p className="font-semibold text-[#0B192C]">{b?.batchName || bid}</p>
                            <p className="text-xs text-slate-500">{b?.days.join(', ')}</p>
                          </div>
                          <span className="font-mono-num text-xs text-slate-600">
                            {b?.startTime} – {b?.endTime}
                          </span>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            )}

            {profileTab === 'payments' && (
              <div className="space-y-4">
                <h4 className="text-sm font-bold text-[#0B192C]">Fee Ledger</h4>
                {activeProfileData.fees.length === 0 ? (
                  <p className="text-sm text-slate-500">No fee invoices generated.</p>
                ) : (
                  <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                    {activeProfileData.fees.map((f) => (
                      <div key={f.id} className="p-3.5 flex items-center justify-between text-sm">
                        <div>
                          <p className="font-semibold text-[#0B192C]">
                            {f.periodLabel || f.billingCycle} · {f.status}
                          </p>
                          <p className="text-xs text-slate-500">Due {formatDisplayDate(f.dueDate)}</p>
                        </div>
                        <div className="text-right font-mono-num">
                          <p className="font-semibold text-[#0B192C]">
                            Paid {formatINR(f.paidAmount)} / {formatINR(f.totalFee)}
                          </p>
                          <p className="text-xs text-red-600">Pending {formatINR(f.pendingAmount)}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <h4 className="text-sm font-bold text-[#0B192C]">Payment Receipts</h4>
                {activeProfileData.payments.length === 0 ? (
                  <p className="text-sm text-slate-500">No payment transactions recorded yet.</p>
                ) : (
                  <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                    {activeProfileData.payments.map((p) => (
                      <div key={p.id} className="p-3.5 flex items-center justify-between text-sm">
                        <div>
                          <p className="font-mono-num font-semibold text-[#0B192C]">{p.receiptNumber}</p>
                          <p className="text-xs text-slate-500">
                            {formatDisplayDate(p.paymentDate)} · {p.paymentMethod}
                          </p>
                        </div>
                        <div className="flex items-center gap-3">
                          <span className="font-mono-num font-bold text-emerald-700">
                            {formatINR(p.amountReceived)}
                          </span>
                          <button
                            type="button"
                            onClick={() => onOpenReceipt(p)}
                            className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-[#0B192C]"
                          >
                            Receipt
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {profileTab === 'attendance' && (
              <div className="space-y-3">
                <p className="text-sm text-slate-600">
                  Total classes tracked: <strong className="font-mono-num">{activeProfileData.attendance.length}</strong> · Attendance rate:{' '}
                  <strong className="font-mono-num">{activeProfileData.attendancePct}%</strong>
                </p>
                {activeProfileData.attendance.length === 0 ? (
                  <p className="text-sm text-slate-500">No attendance marked yet.</p>
                ) : (
                  <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                    {activeProfileData.attendance.map((att) => {
                      const batch = data.batches.find((b) => b.id === att.batchId);
                      return (
                        <div key={att.id} className="p-3 flex items-center justify-between text-sm">
                          <div>
                            <p className="font-medium text-[#0B192C]">{batch?.batchName || att.batchId}</p>
                            <p className="text-xs text-slate-500 tabular-nums">{formatDisplayDate(att.date)}</p>
                          </div>
                          <span
                            className={`text-xs font-semibold ${
                              att.status === 'Present'
                                ? 'text-emerald-700'
                                : att.status === 'Absent'
                                ? 'text-red-600'
                                : 'text-amber-700'
                            }`}
                          >
                            {att.status}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {profileTab === 'notes' && (
              <div className="space-y-3">
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm text-slate-700 min-h-24">
                  {activeProfileData.student.notes || 'No administrative notes recorded for this student.'}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const st = activeProfileData.student;
                    setProfileStudent(null);
                    openEditModal(st);
                  }}
                  className="min-h-[44px] px-4 py-2 rounded-lg bg-[#0B192C] text-white text-sm font-semibold"
                >
                  Edit Student &amp; Notes
                </button>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
};
