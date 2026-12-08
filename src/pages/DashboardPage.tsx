import React, { useMemo } from 'react';
import {
  Users,
  UserCheck,
  Music,
  GraduationCap,
  IndianRupee,
  Clock,
  AlertTriangle,
  CalendarClock,
  UserPlus,
  CreditCard,
  ClipboardCheck,
  BookOpen,
  Receipt,
  ChevronRight,
} from 'lucide-react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import type { AcademyDataset, PaymentTransaction } from '../shared/types';
import { formatDisplayDate, formatINR } from '../lib/api';

interface DashboardPageProps {
  data: AcademyDataset;
  onNavigate: (tab: string) => void;
  onQuickAddStudent: () => void;
  onQuickRecordPayment: () => void;
  onQuickAddCourse: () => void;
  onOpenReceipt: (payment: PaymentTransaction) => void;
}

const FEE_COLORS: Record<string, string> = {
  Paid: '#16A34A',
  'Partially Paid': '#D97706',
  Pending: '#0B192C',
  Overdue: '#DC2626',
};

export const DashboardPage: React.FC<DashboardPageProps> = ({
  data,
  onNavigate,
  onQuickAddStudent,
  onQuickRecordPayment,
  onQuickAddCourse,
  onOpenReceipt,
}) => {
  const todayStr = new Date().toISOString().slice(0, 10);
  const currentMonth = todayStr.slice(0, 7);
  const weekdays = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const todayDayName = weekdays[new Date().getDay()];
  const formattedToday = new Date().toLocaleDateString('en-IN', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  const stats = useMemo(() => {
    const nonArchived = data.students.filter((s) => s.status !== 'Archived');
    const active = nonArchived.filter((s) => s.status === 'Active');
    const music = nonArchived.filter((s) => s.department === 'Music');
    const academic = nonArchived.filter((s) => s.department === 'Education');

    const collectedThisMonth = data.payments
      .filter((p) => p.paymentDate.startsWith(currentMonth))
      .reduce((sum, p) => sum + Number(p.amountReceived || 0), 0);

    const pendingFees = data.fees
      .filter((f) => f.status === 'Pending' || f.status === 'Partially Paid')
      .reduce((sum, f) => sum + Number(f.pendingAmount || 0), 0);

    const overdueFees = data.fees
      .filter((f) => f.status === 'Overdue')
      .reduce((sum, f) => sum + Number(f.pendingAmount || 0), 0);

    const todaysClasses = data.timetable.filter(
      (t) => t.dayOfWeek === todayDayName && t.status !== 'Cancelled'
    );

    return {
      totalStudents: nonArchived.length,
      activeStudents: active.length,
      musicStudents: music.length,
      academicStudents: academic.length,
      collectedThisMonth,
      pendingFees,
      overdueFees,
      todaysClassesCount: todaysClasses.length,
      todaysClasses,
    };
  }, [data, currentMonth, todayDayName]);

  // A. 6-month Monthly Revenue trend computed strictly from payment records
  const monthlyRevenueData = useMemo(() => {
    const months: { key: string; label: string; collected: number }[] = [];
    const now = new Date();
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const label = d.toLocaleDateString('en-IN', { month: 'short' });
      const collected = data.payments
        .filter((p) => p.paymentDate.startsWith(key))
        .reduce((s, p) => s + Number(p.amountReceived || 0), 0);
      months.push({ key, label, collected });
    }
    return months;
  }, [data.payments]);

  // B. Student Distribution (Department + Course-wise)
  const courseDistData = useMemo(() => {
    return data.courses
      .filter((c) => c.status === 'Active')
      .map((c) => ({
        name: c.name.length > 18 ? `${c.name.slice(0, 16)}…` : c.name,
        fullName: c.name,
        department: c.department,
        count: data.students.filter((s) => s.status !== 'Archived' && s.courses.includes(c.id)).length,
      }))
      .filter((d) => d.count > 0);
  }, [data.courses, data.students]);

  // C. Fee Status Breakdown
  const feeStatusData = useMemo(() => {
    const statuses = ['Paid', 'Partially Paid', 'Pending', 'Overdue'] as const;
    return statuses
      .map((status) => ({
        name: status,
        value: data.fees.filter((f) => f.status === status).length,
        amount: data.fees
          .filter((f) => f.status === status)
          .reduce((s, f) => s + (status === 'Paid' ? f.totalFee : f.pendingAmount), 0),
      }))
      .filter((item) => item.value > 0);
  }, [data.fees]);

  const upcomingFees = useMemo(() => {
    return data.fees
      .filter((f) => f.pendingAmount > 0)
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
      .slice(0, 5);
  }, [data.fees]);

  const recentStudents = useMemo(() => {
    return [...data.students]
      .filter((s) => s.status !== 'Archived')
      .sort((a, b) => b.admissionDate.localeCompare(a.admissionDate))
      .slice(0, 5);
  }, [data.students]);

  const recentPayments = useMemo(() => {
    return [...data.payments]
      .sort((a, b) => b.paymentDate.localeCompare(a.paymentDate))
      .slice(0, 5);
  }, [data.payments]);

  const attendanceSummary = useMemo(() => {
    const total = data.attendance.length;
    const present = data.attendance.filter((a) => a.status === 'Present').length;
    const absent = data.attendance.filter((a) => a.status === 'Absent').length;
    const leave = data.attendance.filter((a) => a.status === 'Leave').length;
    const rate = total > 0 ? Math.round((present / total) * 100) : 0;
    return { total, present, absent, leave, rate };
  }, [data.attendance]);

  const kpiCards = [
    {
      label: 'Total Students',
      value: String(stats.totalStudents),
      desc: 'Enrolled across departments',
      icon: Users,
      tone: 'text-[#0B192C]',
      onClick: () => onNavigate('students'),
    },
    {
      label: 'Active Students',
      value: String(stats.activeStudents),
      desc: 'Currently attending batches',
      icon: UserCheck,
      tone: 'text-emerald-700',
      onClick: () => onNavigate('students'),
    },
    {
      label: 'Music Students',
      value: String(stats.musicStudents),
      desc: 'Guitar, Keyboard & Ukulele',
      icon: Music,
      tone: 'text-[#9A7422]',
      onClick: () => onNavigate('students'),
    },
    {
      label: 'Academic Students',
      value: String(stats.academicStudents),
      desc: '8th–12th & Graduation',
      icon: GraduationCap,
      tone: 'text-[#0B192C]',
      onClick: () => onNavigate('students'),
    },
    {
      label: 'Fees Collected (Month)',
      value: formatINR(stats.collectedThisMonth),
      desc: 'Recorded receipts this month',
      icon: IndianRupee,
      tone: 'text-emerald-700',
      onClick: () => onNavigate('payments'),
    },
    {
      label: 'Pending Fees',
      value: formatINR(stats.pendingFees),
      desc: 'Upcoming & partial balances',
      icon: Clock,
      tone: 'text-amber-700',
      onClick: () => onNavigate('fees'),
    },
    {
      label: 'Overdue Fees',
      value: formatINR(stats.overdueFees),
      desc: 'Past due date balances',
      icon: AlertTriangle,
      tone: 'text-red-700',
      onClick: () => onNavigate('reminders'),
    },
    {
      label: "Today's Classes",
      value: String(stats.todaysClassesCount),
      desc: `${todayDayName} schedule`,
      icon: CalendarClock,
      tone: 'text-[#0B192C]',
      onClick: () => onNavigate('timetable'),
    },
  ];

  return (
    <div className="space-y-6">
      {/* Greeting & Date Banner */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#9A7422] tabular-nums">{formattedToday}</p>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#0B192C] tracking-tight mt-1">
            Good Morning, Admin
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Welcome to Olivet Tutors Management Dashboard.
          </p>
        </div>

        {/* Quick Actions */}
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={onQuickAddStudent}
            className="min-h-[44px] inline-flex items-center gap-2 rounded-lg bg-[#0B192C] px-4 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-[#132945] transition-colors whitespace-nowrap"
          >
            <UserPlus className="w-4 h-4 text-[#C89B3C]" />
            Add Student
          </button>
          <button
            type="button"
            onClick={onQuickRecordPayment}
            className="min-h-[44px] inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs sm:text-sm font-semibold text-[#0B192C] hover:bg-slate-50 transition-colors whitespace-nowrap"
          >
            <CreditCard className="w-4 h-4" />
            Record Payment
          </button>
          <button
            type="button"
            onClick={() => onNavigate('attendance')}
            className="min-h-[44px] inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs sm:text-sm font-semibold text-[#0B192C] hover:bg-slate-50 transition-colors whitespace-nowrap"
          >
            <ClipboardCheck className="w-4 h-4" />
            Mark Attendance
          </button>
          <button
            type="button"
            onClick={onQuickAddCourse}
            className="min-h-[44px] inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs sm:text-sm font-semibold text-[#0B192C] hover:bg-slate-50 transition-colors whitespace-nowrap"
          >
            <BookOpen className="w-4 h-4" />
            Add Course
          </button>
          <button
            type="button"
            onClick={() => {
              if (recentPayments[0]) onOpenReceipt(recentPayments[0]);
              else onNavigate('payments');
            }}
            className="min-h-[44px] inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs sm:text-sm font-semibold text-[#0B192C] hover:bg-slate-50 transition-colors whitespace-nowrap"
          >
            <Receipt className="w-4 h-4" />
            Generate Receipt
          </button>
        </div>
      </div>

      {/* 8 Statistics Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3.5 sm:gap-4">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          return (
            <button
              key={card.label}
              type="button"
              onClick={card.onClick}
              className="text-left bg-white rounded-xl border border-slate-200 p-4 sm:p-5 hover:border-slate-300 transition-colors group"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-500 truncate">{card.label}</span>
                <Icon className={`w-4 h-4 shrink-0 ${card.tone}`} />
              </div>
              <p className={`text-xl sm:text-2xl font-bold mt-2 font-mono-num ${card.tone}`}>
                {card.value}
              </p>
              <p className="text-[11px] sm:text-xs text-slate-500 mt-1 truncate">{card.desc}</p>
            </button>
          );
        })}
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* A. Monthly Revenue Chart */}
        <div className="lg:col-span-5 bg-white rounded-xl border border-slate-200 p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-bold text-[#0B192C]">Monthly Revenue</h2>
              <p className="text-xs text-slate-500">Six-month fee collection trend</p>
            </div>
            <span className="text-xs font-mono-num font-semibold text-[#0B192C]">INR (₹)</span>
          </div>
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthlyRevenueData} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <Tooltip
                  formatter={(value: unknown) => [formatINR(Number(value)), 'Collected']}
                  contentStyle={{ borderRadius: 8, border: '1px solid #E2E8F0', fontSize: 12 }}
                />
                <Bar dataKey="collected" fill="#0B192C" radius={[6, 6, 0, 0]} maxBarSize={36} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* B. Student Distribution */}
        <div className="lg:col-span-4 bg-white rounded-xl border border-slate-200 p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-bold text-[#0B192C]">Student Distribution</h2>
              <p className="text-xs text-slate-500">
                Music ({stats.musicStudents}) · Academic ({stats.academicStudents})
              </p>
            </div>
          </div>
          {courseDistData.length === 0 ? (
            <div className="h-60 flex items-center justify-center text-xs text-slate-500">
              Add students and courses to view distribution.
            </div>
          ) : (
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={courseDistData} layout="vertical" margin={{ top: 4, right: 16, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
                  <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                  <YAxis type="category" dataKey="name" width={112} tick={{ fontSize: 11, fill: '#334155' }} axisLine={false} tickLine={false} />
                  <Tooltip
                    formatter={(value: unknown) => [`${value} students`, 'Enrolled']}
                    contentStyle={{ borderRadius: 8, border: '1px solid #E2E8F0', fontSize: 12 }}
                  />
                  <Bar dataKey="count" fill="#C89B3C" radius={[0, 6, 6, 0]} barSize={18} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* C. Fee Status */}
        <div className="lg:col-span-3 bg-white rounded-xl border border-slate-200 p-5 flex flex-col">
          <div className="mb-2">
            <h2 className="text-base font-bold text-[#0B192C]">Fee Status</h2>
            <p className="text-xs text-slate-500">{data.fees.length} total fee records</p>
          </div>
          {feeStatusData.length === 0 ? (
            <div className="flex-1 flex items-center justify-center text-xs text-slate-500">
              No fee records yet.
            </div>
          ) : (
            <>
              <div className="h-44 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={feeStatusData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={42}
                      outerRadius={66}
                      paddingAngle={2}
                    >
                      {feeStatusData.map((entry) => (
                        <Cell key={entry.name} fill={FEE_COLORS[entry.name] || '#64748B'} />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(value: unknown, name: unknown) => [`${value} invoices`, String(name)]}
                      contentStyle={{ borderRadius: 8, border: '1px solid #E2E8F0', fontSize: 12 }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="space-y-1.5 mt-auto pt-2 border-t border-slate-100 text-xs">
                {feeStatusData.map((item) => (
                  <div key={item.name} className="flex items-center justify-between">
                    <span className="flex items-center gap-2 text-slate-700">
                      <span
                        className="w-2.5 h-2.5 rounded-xs shrink-0"
                        style={{ backgroundColor: FEE_COLORS[item.name] || '#64748B' }}
                      />
                      {item.name}
                    </span>
                    <span className="font-mono-num font-semibold text-[#0B192C]">
                      {item.value} · {formatINR(item.amount)}
                    </span>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Operational Lists Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Today's Classes */}
        <div className="bg-white rounded-xl border border-slate-200 p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-bold text-[#0B192C]">Today&apos;s Classes</h2>
              <p className="text-xs text-slate-500">{todayDayName} timetable</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('timetable')}
              className="text-xs font-semibold text-[#0B192C] hover:underline inline-flex items-center gap-1"
            >
              Timetable <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
          {stats.todaysClasses.length === 0 ? (
            <p className="text-sm text-slate-500 py-6 text-center">No classes scheduled for {todayDayName}.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {stats.todaysClasses.map((slot) => (
                <div key={slot.id} className="py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#0B192C] truncate">{slot.title}</p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {slot.department} · {slot.room} · {slot.status}
                    </p>
                  </div>
                  <span className="text-xs font-mono-num font-semibold text-[#0B192C] shrink-0">
                    {slot.startTime} – {slot.endTime}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Upcoming & Overdue Fee Payments */}
        <div className="bg-white rounded-xl border border-slate-200 p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-bold text-[#0B192C]">Upcoming Fee Payments</h2>
              <p className="text-xs text-slate-500">Outstanding balances by due date</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('fees')}
              className="text-xs font-semibold text-[#0B192C] hover:underline inline-flex items-center gap-1"
            >
              All Fees <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
          {upcomingFees.length === 0 ? (
            <p className="text-sm text-slate-500 py-6 text-center">All student fees are cleared.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {upcomingFees.map((fee) => {
                const st = data.students.find((s) => s.id === fee.studentId);
                const crs = data.courses.find((c) => c.id === fee.courseId);
                return (
                  <div key={fee.id} className="py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#0B192C] truncate">
                        {st?.fullName || fee.studentId}
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5 truncate">
                        {crs?.name || fee.courseId} · Due {formatDisplayDate(fee.dueDate)}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-sm font-bold font-mono-num text-[#0B192C]">
                        {formatINR(fee.pendingAmount)}
                      </p>
                      <p
                        className={`text-[11px] font-semibold ${
                          fee.status === 'Overdue' ? 'text-red-600' : 'text-amber-700'
                        }`}
                      >
                        {fee.status}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Recently Registered Students */}
        <div className="bg-white rounded-xl border border-slate-200 p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-bold text-[#0B192C]">Recently Registered Students</h2>
              <p className="text-xs text-slate-500">Latest admissions</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('students')}
              className="text-xs font-semibold text-[#0B192C] hover:underline inline-flex items-center gap-1"
            >
              Directory <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
          {recentStudents.length === 0 ? (
            <p className="text-sm text-slate-500 py-6 text-center">No students registered yet.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {recentStudents.map((st) => (
                <div key={st.id} className="py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#0B192C] truncate">{st.fullName}</p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {st.studentCode} · {st.department} · {st.standard || 'Music'}
                    </p>
                  </div>
                  <span className="text-xs text-slate-500 font-mono-num shrink-0">
                    {formatDisplayDate(st.admissionDate)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Recent Payments & Attendance Summary */}
        <div className="space-y-4">
          <div className="bg-white rounded-xl border border-slate-200 p-5">
            <div className="flex items-center justify-between mb-3">
              <div>
                <h2 className="text-base font-bold text-[#0B192C]">Recent Payment Transactions</h2>
                <p className="text-xs text-slate-500">Tap any transaction to print receipt</p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('payments')}
                className="text-xs font-semibold text-[#0B192C] hover:underline inline-flex items-center gap-1"
              >
                Ledger <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
            {recentPayments.length === 0 ? (
              <p className="text-sm text-slate-500 py-4 text-center">No payment transactions recorded.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {recentPayments.map((pay) => {
                  const st = data.students.find((s) => s.id === pay.studentId);
                  return (
                    <button
                      key={pay.id}
                      type="button"
                      onClick={() => onOpenReceipt(pay)}
                      className="w-full text-left py-2.5 flex items-center justify-between gap-3 hover:bg-slate-50 rounded-lg px-2 -mx-2 transition-colors"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#0B192C] truncate">
                          {st?.fullName || pay.studentId}
                        </p>
                        <p className="text-xs text-slate-500 font-mono-num">
                          {pay.receiptNumber} · {pay.paymentMethod}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="text-sm font-bold font-mono-num text-emerald-700">
                          {formatINR(pay.amountReceived)}
                        </p>
                        <p className="text-[11px] text-slate-500 tabular-nums">
                          {formatDisplayDate(pay.paymentDate)}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-5 flex items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-bold text-[#0B192C]">Attendance Summary</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {attendanceSummary.present} Present · {attendanceSummary.absent} Absent · {attendanceSummary.leave} Leave
              </p>
            </div>
            <div className="text-right">
              <p className="text-2xl font-bold font-mono-num text-[#0B192C]">{attendanceSummary.rate}%</p>
              <button
                type="button"
                onClick={() => onNavigate('attendance')}
                className="text-xs font-semibold text-[#9A7422] hover:underline"
              >
                Mark Today
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
