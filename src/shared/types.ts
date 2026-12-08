export type Department = 'Music' | 'Education';

export type StudentStatus = 'Active' | 'Paused' | 'Completed' | 'Archived';
export type FeeStatus = 'Paid' | 'Partially Paid' | 'Pending' | 'Overdue';
export type BillingCycle = 'Monthly' | 'Quarterly' | 'Half-Yearly' | 'Annual' | 'Custom';
export type PaymentMethod = 'Cash' | 'UPI' | 'Bank Transfer' | 'Other';
export type AttendanceStatus = 'Present' | 'Absent' | 'Leave';
export type TimetableStatus = 'Scheduled' | 'Completed' | 'Cancelled' | 'Rescheduled';

export interface Student {
  id: string;
  studentCode: string;
  fullName: string;
  photoUrl?: string;
  mobile: string;
  parentName: string;
  parentMobile: string;
  email: string;
  address: string;
  dob: string;
  admissionDate: string;
  department: Department;
  courses: string[]; // Course IDs
  subjects: string[]; // Subject names
  standard: string; // e.g. "10th Standard", or "-" for Music
  batchIds: string[]; // Batch IDs
  monthlyFees: number;
  feeDueDay: number;
  status: StudentStatus;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface Course {
  id: string;
  name: string;
  department: Department;
  category: string;
  monthlyFee: number;
  durationMonths: number;
  description: string;
  status: 'Active' | 'Archived';
  createdAt: string;
}

export interface Enrollment {
  id: string;
  studentId: string;
  courseId: string;
  batchId: string;
  monthlyFee: number;
  startDate: string;
  status: 'Active' | 'Completed' | 'Dropped';
}

export interface Batch {
  id: string;
  batchName: string;
  courseId: string;
  department: Department;
  days: string[]; // e.g. ['Mon', 'Wed', 'Fri']
  startTime: string; // '16:00'
  endTime: string; // '17:00'
  maxStudents: number;
  status: 'Active' | 'Full' | 'Archived';
  instructor: string;
  createdAt: string;
}

export interface FeeRecord {
  id: string;
  studentId: string;
  courseId: string;
  billingCycle: BillingCycle;
  periodLabel: string;
  baseAmount: number;
  admissionFee: number;
  discount: number;
  totalFee: number;
  paidAmount: number;
  pendingAmount: number;
  dueDate: string;
  status: FeeStatus;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface PaymentTransaction {
  id: string;
  receiptNumber: string;
  feeId: string;
  studentId: string;
  courseId: string;
  amountReceived: number;
  remainingBalance: number;
  paymentDate: string;
  paymentMethod: PaymentMethod;
  transactionRef: string;
  notes: string;
  recordedBy: string;
  createdAt: string;
}

export interface AttendanceRecord {
  id: string;
  date: string; // YYYY-MM-DD
  batchId: string;
  studentId: string;
  status: AttendanceStatus;
  remarks: string;
  markedBy: string;
  createdAt: string;
}

export interface TimetableSlot {
  id: string;
  dayOfWeek: string; // 'Monday' ... 'Sunday'
  batchId: string;
  courseId: string;
  title: string;
  department: Department;
  startTime: string;
  endTime: string;
  room: string;
  status: TimetableStatus;
  rescheduledDate?: string;
  notes?: string;
}

export interface ReminderLog {
  id: string;
  feeId: string;
  studentId: string;
  channel: 'WhatsApp' | 'SMS';
  triggerType: 'Manual' | '3_DAYS_BEFORE' | 'ON_DUE_DATE' | '3_DAYS_OVERDUE' | '7_DAYS_OVERDUE';
  scheduledFor: string;
  sentAt: string;
  status: 'Sent' | 'Queued' | 'Failed';
  messageBody: string;
  createdAt: string;
}

export interface ExpenseRecord {
  id: string;
  title: string;
  category: string;
  amount: number;
  expenseDate: string;
  paymentMethod: PaymentMethod;
  notes: string;
  createdAt: string;
}

export interface AcademySettings {
  academyName: string;
  location: string;
  contactPhone: string;
  currencySymbol: string;
  defaultFeeDueDay: string;
  reminderOffsets: string;
  whatsappBusinessEnabled?: string;
}

export interface ActivityLog {
  id: string;
  timestamp: string;
  actor: string;
  action: string;
  entityType: string;
  entityId: string;
  summary: string;
}

export interface AcademyDataset {
  students: Student[];
  courses: Course[];
  enrollments: Enrollment[];
  batches: Batch[];
  fees: FeeRecord[];
  payments: PaymentTransaction[];
  attendance: AttendanceRecord[];
  timetable: TimetableSlot[];
  reminders: ReminderLog[];
  expenses: ExpenseRecord[];
  settings: AcademySettings;
  activityLogs: ActivityLog[];
}

export interface AdminUserSummary {
  id: string;
  username: string;
  displayName: string;
  role: string;
}

export type BackendMode = 'gas' | 'sandbox';

export interface BackendConnectionStatus {
  mode: BackendMode;
  gasConfigured: boolean;
  gasUrlMasked: string | null;
  spreadsheetName?: string;
  hasAdmin: boolean;
  envPasscodeActive: boolean;
}
