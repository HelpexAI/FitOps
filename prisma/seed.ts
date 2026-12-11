import "dotenv/config";
import { randomBytes, scryptSync } from "node:crypto";
import { PrismaPg } from "@prisma/adapter-pg";
import {
  AnnouncementAudience,
  AttendanceSource,
  AttendanceStatus,
  EmployeeType,
  ExpenseCategory,
  Gender,
  MemberStatus,
  PaidFromAccount,
  PaymentMethod,
  PrismaClient,
  SubscriptionStatus,
  TransactionType,
  UserRole,
} from "../src/app/generated/prisma/client";

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error("DATABASE_URL is not configured.");
}

const adapter = new PrismaPg({ connectionString });
const prisma = new PrismaClient({ adapter });

function hashPassword(plain: string): string {
  const salt = randomBytes(16).toString("hex");
  const derived = scryptSync(plain, salt, 64).toString("hex");
  return `scrypt:${salt}:${derived}`;
}

function daysFromNow(days: number, hour = 17, minute = 0): Date {
  const d = new Date();
  d.setDate(d.getDate() + days);
  d.setHours(hour, minute, 0, 0);
  return d;
}

function daysAgo(days: number, hour = 17, minute = 0): Date {
  return daysFromNow(-days, hour, minute);
}

async function main() {
  const tenantSlug = "iron-pulse-fitness";

  // Clean up existing seed tenant so the seed script is safely repeatable
  const existingTenant = await prisma.tenant.findUnique({
    where: { slug: tenantSlug },
    select: { id: true },
  });

  if (existingTenant) {
    await prisma.transaction.deleteMany({ where: { tenantId: existingTenant.id } });
    await prisma.expense.deleteMany({ where: { tenantId: existingTenant.id } });
    await prisma.attendance.deleteMany({ where: { tenantId: existingTenant.id } });
    await prisma.walkInEntry.deleteMany({ where: { tenantId: existingTenant.id } });
    await prisma.subscription.deleteMany({ where: { tenantId: existingTenant.id } });
    await prisma.announcement.deleteMany({ where: { tenantId: existingTenant.id } });
    await prisma.tenantMembership.deleteMany({ where: { tenantId: existingTenant.id } });
    await prisma.employee.deleteMany({ where: { tenantId: existingTenant.id } });
    await prisma.member.deleteMany({ where: { tenantId: existingTenant.id } });
    await prisma.branch.deleteMany({ where: { tenantId: existingTenant.id } });
    await prisma.tenant.delete({ where: { id: existingTenant.id } });
  }

  // 1. Tenant
  const tenant = await prisma.tenant.create({
    data: {
      name: "Iron Pulse Fitness",
      slug: tenantSlug,
      ownerName: "Muhammad Arslan",
      email: "arslan@ironpulse.pk",
      phone: "0300-1234567",
      planTier: "FREE",
      onboardingCompleted: true,
      isActive: true,
    },
  });

  // 2. Branch in Islamabad
  const branch = await prisma.branch.create({
    data: {
      tenantId: tenant.id,
      name: "Main Branch - Islamabad",
      code: "ISB-01",
      city: "Islamabad",
      address: "Plot 14, F-10 Markaz, Islamabad",
      phone: "051-2291408",
      whatsappNumber: "0300-1234567",
      defaultRegFee: 2000,
      enforceGenderShifts: true,
      weeklyTimings: {
        timezone: "Asia/Karachi",
        enforceGenderShifts: true,
        mondayToSaturday: {
          morning: {
            label: "Morning Slot",
            start: "10:00",
            end: "16:00",
            policy: "LADIES_ONLY",
          },
          evening: {
            label: "Evening Slot",
            start: "16:00",
            end: "23:00",
            policy: "GENTS_ONLY",
          },
        },
        sunday: {
          status: "CLOSED",
          note: "Weekly maintenance and deep cleaning",
        },
      },
      isActive: true,
    },
  });

  const defaultPassHash = hashPassword("FitOps@2026");

  // 3. Staff Users & Employees across 4 roles (OWNER, MANAGER, RECEPTIONIST, TRAINER)
  const owner = await prisma.user.upsert({
    where: { email: "arslan@ironpulse.pk" },
    update: { name: "Muhammad Arslan", phone: "0300-1234567" },
    create: {
      name: "Muhammad Arslan",
      email: "arslan@ironpulse.pk",
      phone: "0300-1234567",
      passwordHash: defaultPassHash,
      mustChangePassword: false,
    },
  });
  await prisma.tenantMembership.create({
    data: {
      userId: owner.id,
      tenantId: tenant.id,
      branchId: branch.id,
      role: UserRole.OWNER,
      shiftAccess: "All Branches",
      permissions: {
        registerMembers: true,
        markAttendance: true,
        collectFees: true,
        editPayments: true,
        logExpenses: true,
        viewReports: true,
        postAnnouncements: true,
        manageSettings: true,
        manageStaff: true,
      },
    },
  });

  const manager = await prisma.user.upsert({
    where: { email: "zainab.manager@ironpulse.pk" },
    update: { name: "Zainab Tariq", phone: "0321-5510293" },
    create: {
      name: "Zainab Tariq",
      email: "zainab.manager@ironpulse.pk",
      phone: "0321-5510293",
      passwordHash: defaultPassHash,
      mustChangePassword: false,
    },
  });
  const managerEmp = await prisma.employee.create({
    data: {
      tenantId: tenant.id,
      branchId: branch.id,
      name: "Zainab Tariq",
      email: "zainab.manager@ironpulse.pk",
      phone: "0321-5510293",
      employeeType: EmployeeType.MANAGER,
      shiftAccess: "All Shifts",
    },
  });
  await prisma.tenantMembership.create({
    data: {
      userId: manager.id,
      tenantId: tenant.id,
      branchId: branch.id,
      role: UserRole.MANAGER,
      shiftAccess: "All Shifts",
      employeeId: managerEmp.id,
      permissions: {
        registerMembers: true,
        markAttendance: true,
        collectFees: true,
        editPayments: false,
        logExpenses: true,
        viewReports: true,
        postAnnouncements: true,
        manageSettings: true,
        manageStaff: false,
      },
    },
  });

  const receptionistGents = await prisma.user.upsert({
    where: { email: "ali.reception@ironpulse.pk" },
    update: { name: "Ali Raza", phone: "0333-8829104" },
    create: {
      name: "Ali Raza",
      email: "ali.reception@ironpulse.pk",
      phone: "0333-8829104",
      passwordHash: defaultPassHash,
      mustChangePassword: false,
    },
  });
  const recGentsEmp = await prisma.employee.create({
    data: {
      tenantId: tenant.id,
      branchId: branch.id,
      name: "Ali Raza",
      email: "ali.reception@ironpulse.pk",
      phone: "0333-8829104",
      employeeType: EmployeeType.RECEPTIONIST,
      shiftAccess: "Evening Gents",
    },
  });
  await prisma.tenantMembership.create({
    data: {
      userId: receptionistGents.id,
      tenantId: tenant.id,
      branchId: branch.id,
      role: UserRole.RECEPTIONIST,
      shiftAccess: "Evening Gents",
      employeeId: recGentsEmp.id,
      permissions: {
        registerMembers: true,
        markAttendance: true,
        collectFees: true,
        editPayments: false,
        logExpenses: true,
        viewReports: false,
        postAnnouncements: true,
        manageSettings: false,
        manageStaff: false,
      },
    },
  });

  const receptionistLadies = await prisma.user.upsert({
    where: { email: "sara.ladies@ironpulse.pk" },
    update: { name: "Sara Khan", phone: "0345-7740192" },
    create: {
      name: "Sara Khan",
      email: "sara.ladies@ironpulse.pk",
      phone: "0345-7740192",
      passwordHash: defaultPassHash,
      mustChangePassword: false,
    },
  });
  const recLadiesEmp = await prisma.employee.create({
    data: {
      tenantId: tenant.id,
      branchId: branch.id,
      name: "Sara Khan",
      email: "sara.ladies@ironpulse.pk",
      phone: "0345-7740192",
      employeeType: EmployeeType.RECEPTIONIST,
      shiftAccess: "Morning Ladies",
    },
  });
  await prisma.tenantMembership.create({
    data: {
      userId: receptionistLadies.id,
      tenantId: tenant.id,
      branchId: branch.id,
      role: UserRole.RECEPTIONIST,
      shiftAccess: "Morning Ladies",
      employeeId: recLadiesEmp.id,
      permissions: {
        registerMembers: true,
        markAttendance: true,
        collectFees: true,
        editPayments: false,
        logExpenses: true,
        viewReports: false,
        postAnnouncements: true,
        manageSettings: false,
        manageStaff: false,
      },
    },
  });

  const trainer = await prisma.user.upsert({
    where: { email: "kamran.pt@ironpulse.pk" },
    update: { name: "Coach Kamran", phone: "0312-4098123" },
    create: {
      name: "Coach Kamran",
      email: "kamran.pt@ironpulse.pk",
      phone: "0312-4098123",
      passwordHash: defaultPassHash,
      mustChangePassword: false,
    },
  });
  const trainerEmp = await prisma.employee.create({
    data: {
      tenantId: tenant.id,
      branchId: branch.id,
      name: "Coach Kamran",
      email: "kamran.pt@ironpulse.pk",
      phone: "0312-4098123",
      employeeType: EmployeeType.TRAINER,
      shiftAccess: "Attendance Only",
    },
  });
  await prisma.tenantMembership.create({
    data: {
      userId: trainer.id,
      tenantId: tenant.id,
      branchId: branch.id,
      role: UserRole.TRAINER,
      shiftAccess: "Attendance Only",
      employeeId: trainerEmp.id,
      permissions: {
        registerMembers: false,
        markAttendance: true,
        collectFees: false,
        editPayments: false,
        logExpenses: false,
        viewReports: false,
        postAnnouncements: false,
        manageSettings: false,
        manageStaff: false,
      },
    },
  });

  // 4. 25 Members with mixed paid, partial dues, expiring soon, and expired plans
  type MemberSeed = {
    code: string;
    name: string;
    phone: string;
    email?: string;
    gender: Gender;
    joinedDaysAgo: number;
    trainer: string | null;
    regFeePaid: boolean;
    pkg: string;
    startDaysAgo: number;
    durationDays: number;
    totalFee: number;
    discount: number;
    paidAmount: number;
    promisedDaysFromNow?: number;
    method: PaymentMethod;
    createPortalUser?: boolean;
    mustChangePassword?: boolean;
  };

  const membersData: MemberSeed[] = [
    {
      code: "IR-001",
      name: "Usman Tariq",
      phone: "0321-5559812",
      email: "usman.tariq@gmail.com",
      gender: Gender.MALE,
      joinedDaysAgo: 120,
      trainer: "Coach Kamran",
      regFeePaid: true,
      pkg: "Quarterly Pro",
      startDaysAgo: 71,
      durationDays: 90,
      totalFee: 12000,
      discount: 0,
      paidAmount: 12000,
      method: PaymentMethod.RAAST,
      createPortalUser: true,
    },
    {
      code: "IR-002",
      name: "Bilal Ahmed",
      phone: "0300-1234567",
      email: "bilal.ahmed@gmail.com",
      gender: Gender.MALE,
      joinedDaysAgo: 1,
      trainer: null,
      regFeePaid: true,
      pkg: "Monthly Strength + Cardio",
      startDaysAgo: 1,
      durationDays: 30,
      totalFee: 4500,
      discount: 0,
      paidAmount: 2000,
      promisedDaysFromNow: 6,
      method: PaymentMethod.CASH,
      createPortalUser: true,
      mustChangePassword: true,
    },
    {
      code: "IR-003",
      name: "Zainab Nawaz",
      phone: "0333-9012445",
      email: "zainab.nawaz@gmail.com",
      gender: Gender.FEMALE,
      joinedDaysAgo: 95,
      trainer: "Coach Sara",
      regFeePaid: true,
      pkg: "Ladies Cardio + Gym",
      startDaysAgo: 12,
      durationDays: 30,
      totalFee: 4500,
      discount: 0,
      paidAmount: 4500,
      method: PaymentMethod.EASYPAISA,
      createPortalUser: true,
    },
    {
      code: "IR-004",
      name: "Faisal Mehmood",
      phone: "0300-5192044",
      email: "faisal.m@hotmail.com",
      gender: Gender.MALE,
      joinedDaysAgo: 62,
      trainer: null,
      regFeePaid: true,
      pkg: "Monthly Strength + Cardio",
      startDaysAgo: 10,
      durationDays: 30,
      totalFee: 4500,
      discount: 0,
      paidAmount: 3000,
      promisedDaysFromNow: 3,
      method: PaymentMethod.CASH,
    },
    {
      code: "IR-005",
      name: "Ayesha Raza",
      phone: "0321-8841039",
      email: "ayesha.raza@gmail.com",
      gender: Gender.FEMALE,
      joinedDaysAgo: 58,
      trainer: "Coach Sara",
      regFeePaid: true,
      pkg: "Ladies Cardio + Gym",
      startDaysAgo: 28,
      durationDays: 30,
      totalFee: 4500,
      discount: 0,
      paidAmount: 4500,
      method: PaymentMethod.BANK_TRANSFER,
    },
    {
      code: "IR-006",
      name: "Tariq Javed",
      phone: "0333-4109821",
      gender: Gender.MALE,
      joinedDaysAgo: 45,
      trainer: "Coach Kamran",
      regFeePaid: true,
      pkg: "Personal Training + Gym",
      startDaysAgo: 15,
      durationDays: 30,
      totalFee: 15000,
      discount: 1000,
      paidAmount: 11000,
      promisedDaysFromNow: 4,
      method: PaymentMethod.CASH,
    },
    {
      code: "IR-007",
      name: "Hamza Qureshi",
      phone: "0345-6120934",
      email: "hamza.qureshi@gmail.com",
      gender: Gender.MALE,
      joinedDaysAgo: 80,
      trainer: null,
      regFeePaid: true,
      pkg: "Monthly Strength + Cardio",
      startDaysAgo: 8,
      durationDays: 30,
      totalFee: 4500,
      discount: 0,
      paidAmount: 4500,
      method: PaymentMethod.CASH,
    },
    {
      code: "IR-008",
      name: "Daniyal Siddiqui",
      phone: "0313-7721890",
      gender: Gender.MALE,
      joinedDaysAgo: 34,
      trainer: null,
      regFeePaid: true,
      pkg: "Monthly Gym Only",
      startDaysAgo: 4,
      durationDays: 30,
      totalFee: 3500,
      discount: 0,
      paidAmount: 3500,
      method: PaymentMethod.JAZZCASH,
    },
    {
      code: "IR-009",
      name: "Saadullah Khan",
      phone: "0345-9021174",
      gender: Gender.MALE,
      joinedDaysAgo: 90,
      trainer: null,
      regFeePaid: true,
      pkg: "Monthly Gym Only",
      startDaysAgo: 29,
      durationDays: 30,
      totalFee: 3500,
      discount: 0,
      paidAmount: 3500,
      method: PaymentMethod.CASH,
    },
    {
      code: "IR-010",
      name: "Hira Farooq",
      phone: "0301-4458901",
      email: "hira.farooq@gmail.com",
      gender: Gender.FEMALE,
      joinedDaysAgo: 20,
      trainer: "Coach Sara",
      regFeePaid: true,
      pkg: "Ladies Cardio + Gym",
      startDaysAgo: 20,
      durationDays: 30,
      totalFee: 4500,
      discount: 500,
      paidAmount: 2500,
      promisedDaysFromNow: 5,
      method: PaymentMethod.EASYPAISA,
      createPortalUser: true,
    },
    {
      code: "IR-011",
      name: "Salman Haider",
      phone: "0302-9910234",
      gender: Gender.MALE,
      joinedDaysAgo: 70,
      trainer: "Coach Kamran",
      regFeePaid: true,
      pkg: "Monthly Strength + Cardio",
      startDaysAgo: 35,
      durationDays: 30,
      totalFee: 4500,
      discount: 0,
      paidAmount: 4500,
      method: PaymentMethod.CASH,
    },
    {
      code: "IR-012",
      name: "Mariam Asif",
      phone: "0322-6740112",
      email: "mariam.asif@gmail.com",
      gender: Gender.FEMALE,
      joinedDaysAgo: 15,
      trainer: null,
      regFeePaid: true,
      pkg: "Quarterly Pro",
      startDaysAgo: 15,
      durationDays: 90,
      totalFee: 12000,
      discount: 0,
      paidAmount: 12000,
      method: PaymentMethod.RAAST,
    },
    {
      code: "IR-013",
      name: "Awais Malik",
      phone: "0331-5092341",
      gender: Gender.MALE,
      joinedDaysAgo: 11,
      trainer: null,
      regFeePaid: true,
      pkg: "Monthly Strength + Cardio",
      startDaysAgo: 11,
      durationDays: 30,
      totalFee: 4500,
      discount: 0,
      paidAmount: 2500,
      promisedDaysFromNow: 2,
      method: PaymentMethod.CASH,
    },
    {
      code: "IR-014",
      name: "Fatima Junaid",
      phone: "0306-8123905",
      gender: Gender.FEMALE,
      joinedDaysAgo: 40,
      trainer: "Coach Sara",
      regFeePaid: true,
      pkg: "Ladies Cardio + Gym",
      startDaysAgo: 10,
      durationDays: 30,
      totalFee: 4500,
      discount: 0,
      paidAmount: 4500,
      method: PaymentMethod.CASH,
    },
    {
      code: "IR-015",
      name: "Omer Butt",
      phone: "0315-2204981",
      gender: Gender.MALE,
      joinedDaysAgo: 100,
      trainer: "Coach Kamran",
      regFeePaid: true,
      pkg: "Personal Training + Gym",
      startDaysAgo: 7,
      durationDays: 30,
      totalFee: 15000,
      discount: 0,
      paidAmount: 10000,
      promisedDaysFromNow: 7,
      method: PaymentMethod.BANK_TRANSFER,
    },
    {
      code: "IR-016",
      name: "Sanaullah Afridi",
      phone: "0304-7781230",
      gender: Gender.MALE,
      joinedDaysAgo: 50,
      trainer: null,
      regFeePaid: true,
      pkg: "Monthly Gym Only",
      startDaysAgo: 19,
      durationDays: 30,
      totalFee: 3500,
      discount: 0,
      paidAmount: 3500,
      method: PaymentMethod.CASH,
    },
    {
      code: "IR-017",
      name: "Nadia Waqar",
      phone: "0334-6612098",
      gender: Gender.FEMALE,
      joinedDaysAgo: 65,
      trainer: null,
      regFeePaid: true,
      pkg: "Ladies Cardio + Gym",
      startDaysAgo: 34,
      durationDays: 30,
      totalFee: 4500,
      discount: 0,
      paidAmount: 4500,
      method: PaymentMethod.EASYPAISA,
    },
    {
      code: "IR-018",
      name: "Hamza Malik",
      phone: "0320-1189402",
      gender: Gender.MALE,
      joinedDaysAgo: 25,
      trainer: null,
      regFeePaid: true,
      pkg: "Monthly Strength + Cardio",
      startDaysAgo: 25,
      durationDays: 30,
      totalFee: 4500,
      discount: 0,
      paidAmount: 4500,
      method: PaymentMethod.CASH,
    },
    {
      code: "IR-019",
      name: "Khadija Sohail",
      phone: "0341-9034122",
      gender: Gender.FEMALE,
      joinedDaysAgo: 9,
      trainer: "Coach Sara",
      regFeePaid: true,
      pkg: "Ladies Cardio + Gym",
      startDaysAgo: 9,
      durationDays: 30,
      totalFee: 4500,
      discount: 0,
      paidAmount: 3000,
      promisedDaysFromNow: 5,
      method: PaymentMethod.JAZZCASH,
    },
    {
      code: "IR-020",
      name: "Hassan Cheema",
      phone: "0300-7745120",
      gender: Gender.MALE,
      joinedDaysAgo: 88,
      trainer: null,
      regFeePaid: true,
      pkg: "Quarterly Pro",
      startDaysAgo: 40,
      durationDays: 90,
      totalFee: 12000,
      discount: 500,
      paidAmount: 11500,
      method: PaymentMethod.RAAST,
    },
    {
      code: "IR-021",
      name: "Taimoor Bajwa",
      phone: "0332-5590118",
      gender: Gender.MALE,
      joinedDaysAgo: 38,
      trainer: null,
      regFeePaid: true,
      pkg: "Monthly Gym Only",
      startDaysAgo: 28,
      durationDays: 30,
      totalFee: 3500,
      discount: 0,
      paidAmount: 2000,
      promisedDaysFromNow: 1,
      method: PaymentMethod.CASH,
    },
    {
      code: "IR-022",
      name: "Mahnoor Zahid",
      phone: "0323-4198023",
      gender: Gender.FEMALE,
      joinedDaysAgo: 14,
      trainer: null,
      regFeePaid: true,
      pkg: "Ladies Cardio + Gym",
      startDaysAgo: 14,
      durationDays: 30,
      totalFee: 4500,
      discount: 0,
      paidAmount: 4500,
      method: PaymentMethod.BANK_TRANSFER,
    },
    {
      code: "IR-023",
      name: "Farhan Abbasi",
      phone: "0311-8890214",
      gender: Gender.MALE,
      joinedDaysAgo: 74,
      trainer: "Coach Kamran",
      regFeePaid: true,
      pkg: "Monthly Strength + Cardio",
      startDaysAgo: 38,
      durationDays: 30,
      totalFee: 4500,
      discount: 0,
      paidAmount: 4500,
      method: PaymentMethod.CASH,
    },
    {
      code: "IR-024",
      name: "Zoya Pervez",
      phone: "0346-2290184",
      gender: Gender.FEMALE,
      joinedDaysAgo: 6,
      trainer: "Coach Sara",
      regFeePaid: true,
      pkg: "Personal Training + Gym",
      startDaysAgo: 6,
      durationDays: 30,
      totalFee: 15000,
      discount: 1000,
      paidAmount: 9000,
      promisedDaysFromNow: 8,
      method: PaymentMethod.RAAST,
    },
    {
      code: "IR-025",
      name: "Rizwan Gondal",
      phone: "0308-6612390",
      gender: Gender.MALE,
      joinedDaysAgo: 18,
      trainer: null,
      regFeePaid: true,
      pkg: "Monthly Gym Only",
      startDaysAgo: 18,
      durationDays: 30,
      totalFee: 3500,
      discount: 0,
      paidAmount: 3500,
      method: PaymentMethod.CASH,
    },
  ];

  let txnSeq = 9001;
  const nextTxnCode = () => `TXN-${txnSeq++}`;

  const createdMembers: Array<{ id: string; code: string; name: string; gender: Gender; status: MemberStatus; balanceDue: number }> = [];

  for (const m of membersData) {
    const startDate = daysAgo(m.startDaysAgo, 11, 0);
    const endDate = daysFromNow(m.durationDays - m.startDaysAgo, 23, 59);
    const netTotal = Math.max(0, m.totalFee - m.discount);
    const balanceDue = Math.max(0, netTotal - m.paidAmount);
    const daysLeft = m.durationDays - m.startDaysAgo;

    let memberStatus: MemberStatus = MemberStatus.ACTIVE;
    if (daysLeft < 0) {
      memberStatus = MemberStatus.EXPIRED;
    } else if (daysLeft <= 3) {
      memberStatus = MemberStatus.EXPIRING_SOON;
    }

    let subStatus: SubscriptionStatus = SubscriptionStatus.ACTIVE;
    if (daysLeft < 0) {
      subStatus = SubscriptionStatus.EXPIRED;
    } else if (balanceDue > 0) {
      subStatus = SubscriptionStatus.PARTIAL_DUES;
    }

    const member = await prisma.member.create({
      data: {
        tenantId: tenant.id,
        branchId: branch.id,
        memberCode: m.code,
        name: m.name,
        phone: m.phone,
        email: m.email ?? null,
        gender: m.gender,
        joiningDate: daysAgo(m.joinedDaysAgo, 12, 0),
        assignedTrainer: m.trainer,
        regFeePaid: m.regFeePaid,
        regFeeAmount: m.regFeePaid ? 2000 : 0,
        status: memberStatus,
      },
    });

    const subscription = await prisma.subscription.create({
      data: {
        tenantId: tenant.id,
        branchId: branch.id,
        memberId: member.id,
        packageName: m.pkg,
        startDate,
        endDate,
        totalFee: m.totalFee,
        discount: m.discount,
        paidAmount: m.paidAmount,
        balanceDue,
        promisedDueDate:
          balanceDue > 0 && m.promisedDaysFromNow !== undefined
            ? daysFromNow(m.promisedDaysFromNow, 18, 0)
            : null,
        status: subStatus,
      },
    });

    const collectorId =
      m.gender === Gender.FEMALE ? receptionistLadies.id : receptionistGents.id;

    if (m.paidAmount > 0) {
      await prisma.transaction.create({
        data: {
          tenantId: tenant.id,
          branchId: branch.id,
          txnCode: nextTxnCode(),
          type: TransactionType.SUBSCRIPTION,
          amount: m.paidAmount,
          paymentMethod: m.method,
          referenceId: subscription.id,
          description: `${m.name} (${m.code}) — ${m.pkg}`,
          createdById: collectorId,
          createdAt: startDate,
        },
      });
    }

    if (m.regFeePaid && m.joinedDaysAgo <= 30) {
      await prisma.transaction.create({
        data: {
          tenantId: tenant.id,
          branchId: branch.id,
          txnCode: nextTxnCode(),
          type: TransactionType.REGISTRATION,
          amount: 2000,
          paymentMethod: m.method,
          referenceId: member.id,
          description: `${m.name} (${m.code}) — One-Time Admission Fee`,
          createdById: collectorId,
          createdAt: daysAgo(m.joinedDaysAgo, 12, 5),
        },
      });
    }

    if (m.createPortalUser && m.email) {
      const portalUser = await prisma.user.upsert({
        where: { email: m.email },
        update: { name: m.name, phone: m.phone },
        create: {
          name: m.name,
          email: m.email,
          phone: m.phone,
          passwordHash: defaultPassHash,
          mustChangePassword: Boolean(m.mustChangePassword),
        },
      });
      await prisma.tenantMembership.create({
        data: {
          userId: portalUser.id,
          tenantId: tenant.id,
          branchId: branch.id,
          role: UserRole.MEMBER,
          shiftAccess: m.gender === Gender.FEMALE ? "Morning Ladies" : "Evening Gents",
          memberId: member.id,
          permissions: {
            selfCheckIn: true,
            viewReceipts: true,
            viewAnnouncements: true,
          },
        },
      });
    }

    createdMembers.push({
      id: member.id,
      code: m.code,
      name: m.name,
      gender: m.gender,
      status: memberStatus,
      balanceDue,
    });
  }

  // 5. Daily Walk-In Entries
  const walkIns = [
    {
      passCode: "WLK-001",
      visitorName: "Kamran Butt",
      phone: "0300-9876543",
      gender: Gender.MALE,
      passType: "Standard",
      feeAmount: 500,
      paymentMethod: PaymentMethod.CASH,
      visitedAt: daysAgo(0, 17, 15),
      loggedById: receptionistGents.id,
    },
    {
      passCode: "WLK-002",
      visitorName: "Zainab Bibi",
      phone: "0321-4451092",
      gender: Gender.FEMALE,
      passType: "Standard",
      feeAmount: 500,
      paymentMethod: PaymentMethod.CASH,
      visitedAt: daysAgo(0, 14, 15),
      loggedById: receptionistLadies.id,
    },
    {
      passCode: "WLK-003",
      visitorName: "Bilal Qureshi",
      phone: "0333-5519820",
      gender: Gender.MALE,
      passType: "Cardio + Gym",
      feeAmount: 700,
      paymentMethod: PaymentMethod.RAAST,
      visitedAt: daysAgo(1, 19, 40),
      loggedById: receptionistGents.id,
    },
    {
      passCode: "WLK-004",
      visitorName: "Hina Javed",
      phone: "0345-8820134",
      gender: Gender.FEMALE,
      passType: "Standard",
      feeAmount: 500,
      paymentMethod: PaymentMethod.CASH,
      visitedAt: daysAgo(1, 13, 55),
      loggedById: receptionistLadies.id,
    },
    {
      passCode: "WLK-005",
      visitorName: "Saadullah Afridi",
      phone: "0312-9901425",
      gender: Gender.MALE,
      passType: "Standard",
      feeAmount: 500,
      paymentMethod: PaymentMethod.EASYPAISA,
      visitedAt: daysAgo(2, 18, 20),
      loggedById: receptionistGents.id,
    },
    {
      passCode: "WLK-006",
      visitorName: "Asadullah Shah",
      phone: "0301-7745012",
      gender: Gender.MALE,
      passType: "Cardio + Gym",
      feeAmount: 700,
      paymentMethod: PaymentMethod.CASH,
      visitedAt: daysAgo(3, 20, 10),
      loggedById: receptionistGents.id,
    },
  ];

  for (const w of walkIns) {
    const entry = await prisma.walkInEntry.create({
      data: {
        tenantId: tenant.id,
        branchId: branch.id,
        passCode: w.passCode,
        visitorName: w.visitorName,
        phone: w.phone,
        gender: w.gender,
        passType: w.passType,
        feeAmount: w.feeAmount,
        paymentMethod: w.paymentMethod,
        visitedAt: w.visitedAt,
        loggedById: w.loggedById,
      },
    });

    await prisma.transaction.create({
      data: {
        tenantId: tenant.id,
        branchId: branch.id,
        txnCode: nextTxnCode(),
        type: TransactionType.WALKIN,
        amount: w.feeAmount,
        paymentMethod: w.paymentMethod,
        referenceId: entry.id,
        description: `${w.visitorName} (${w.passCode}) — ${w.passType} Walk-In`,
        createdById: w.loggedById,
        createdAt: w.visitedAt,
      },
    });
  }

  // 6. Expenses + Ledger Entries
  const expensesData = [
    {
      category: ExpenseCategory.FUEL_GENERATOR,
      description: "Diesel for backup generator (20 Liters)",
      vendorName: "PSO Fuel Station F-10",
      amount: 5600,
      paidFrom: PaidFromAccount.CASH_DRAWER,
      paymentMethod: PaymentMethod.CASH,
      loggedById: receptionistGents.id,
      expenseDate: daysAgo(0, 16, 30),
    },
    {
      category: ExpenseCategory.EQUIPMENT,
      description: "Cable crossover pulley wire replacement",
      vendorName: "Lahore Fitness Spares",
      amount: 4500,
      paidFrom: PaidFromAccount.BANK_RAAST,
      paymentMethod: PaymentMethod.BANK_TRANSFER,
      loggedById: owner.id,
      expenseDate: daysAgo(1, 13, 15),
    },
    {
      category: ExpenseCategory.FOOD_REFRESHMENTS,
      description: "Mineral water cans (20L) and staff tea",
      vendorName: "Markaz Karyana Store",
      amount: 950,
      paidFrom: PaidFromAccount.CASH_DRAWER,
      paymentMethod: PaymentMethod.CASH,
      loggedById: receptionistGents.id,
      expenseDate: daysAgo(2, 19, 0),
    },
    {
      category: ExpenseCategory.UTILITY_BILLS,
      description: "IESCO Commercial Electricity Bill",
      vendorName: "IESCO Islamabad",
      amount: 38400,
      paidFrom: PaidFromAccount.BANK_RAAST,
      paymentMethod: PaymentMethod.BANK_TRANSFER,
      loggedById: owner.id,
      expenseDate: daysAgo(4, 11, 0),
    },
    {
      category: ExpenseCategory.MAINTENANCE,
      description: "Locker room plumbing and sanitizer refill",
      vendorName: "Capital Maintenance Services",
      amount: 2800,
      paidFrom: PaidFromAccount.CASH_DRAWER,
      paymentMethod: PaymentMethod.CASH,
      loggedById: receptionistLadies.id,
      expenseDate: daysAgo(6, 17, 20),
    },
    {
      category: ExpenseCategory.SALARIES,
      description: "Monthly floor trainer & housekeeping advance",
      vendorName: "Branch Staff Payroll",
      amount: 45000,
      paidFrom: PaidFromAccount.BANK_RAAST,
      paymentMethod: PaymentMethod.RAAST,
      loggedById: manager.id,
      expenseDate: daysAgo(8, 15, 0),
    },
  ];

  for (const exp of expensesData) {
    const expense = await prisma.expense.create({
      data: {
        tenantId: tenant.id,
        branchId: branch.id,
        category: exp.category,
        description: exp.description,
        vendorName: exp.vendorName,
        amount: exp.amount,
        paidFrom: exp.paidFrom,
        loggedById: exp.loggedById,
        expenseDate: exp.expenseDate,
      },
    });

    await prisma.transaction.create({
      data: {
        tenantId: tenant.id,
        branchId: branch.id,
        txnCode: nextTxnCode(),
        type: TransactionType.EXPENSE,
        amount: exp.amount,
        paymentMethod: exp.paymentMethod,
        referenceId: expense.id,
        description: `${exp.vendorName} — ${exp.description}`,
        createdById: exp.loggedById,
        createdAt: exp.expenseDate,
      },
    });
  }

  // 7. Attendance Check-In Logs (covering ALLOWED, DUES_WARNING, BLOCKED_SHIFT, BLOCKED_EXPIRED)
  const byCode = new Map(createdMembers.map((m) => [m.code, m]));

  const attendanceSeeds: Array<{
    code: string;
    source: AttendanceSource;
    status: AttendanceStatus;
    hoursAgo: number;
    note?: string;
  }> = [
    { code: "IR-001", source: AttendanceSource.KIOSK, status: AttendanceStatus.ALLOWED, hoursAgo: 1 },
    {
      code: "IR-002",
      source: AttendanceSource.KIOSK,
      status: AttendanceStatus.DUES_WARNING,
      hoursAgo: 2,
      note: "Partial balance due: Rs. 2,500",
    },
    { code: "IR-007", source: AttendanceSource.KIOSK, status: AttendanceStatus.ALLOWED, hoursAgo: 3 },
    {
      code: "IR-004",
      source: AttendanceSource.MEMBER_PORTAL,
      status: AttendanceStatus.DUES_WARNING,
      hoursAgo: 4,
      note: "Partial balance due: Rs. 1,500",
    },
    {
      code: "IR-003",
      source: AttendanceSource.MEMBER_PORTAL,
      status: AttendanceStatus.ALLOWED,
      hoursAgo: 5,
    },
    {
      code: "IR-010",
      source: AttendanceSource.KIOSK,
      status: AttendanceStatus.BLOCKED_SHIFT,
      hoursAgo: 1,
      note: "Attempted check-in during Gents Evening shift",
    },
    {
      code: "IR-011",
      source: AttendanceSource.KIOSK,
      status: AttendanceStatus.BLOCKED_EXPIRED,
      hoursAgo: 6,
      note: "Subscription expired 5 days ago",
    },
    { code: "IR-008", source: AttendanceSource.MANUAL, status: AttendanceStatus.ALLOWED, hoursAgo: 7 },
    { code: "IR-018", source: AttendanceSource.KIOSK, status: AttendanceStatus.ALLOWED, hoursAgo: 8 },
    {
      code: "IR-006",
      source: AttendanceSource.KIOSK,
      status: AttendanceStatus.DUES_WARNING,
      hoursAgo: 9,
      note: "Partial balance due: Rs. 3,000",
    },
  ];

  for (const a of attendanceSeeds) {
    const member = byCode.get(a.code);
    if (!member) continue;
    await prisma.attendance.create({
      data: {
        tenantId: tenant.id,
        branchId: branch.id,
        memberId: member.id,
        source: a.source,
        status: a.status,
        note: a.note ?? null,
        checkedInAt: new Date(Date.now() - a.hoursAgo * 60 * 60 * 1000),
      },
    });
  }

  // 8. Announcements
  await prisma.announcement.createMany({
    data: [
      {
        tenantId: tenant.id,
        branchId: branch.id,
        title: "Gym Closed on Friday for Generator & AC Servicing",
        body: "Both morning and evening shifts will resume as normal on Saturday at 10:00 AM.",
        targetAudience: AnnouncementAudience.ALL,
        isPinned: true,
        expiresAt: daysFromNow(14, 23, 59),
        createdById: owner.id,
      },
      {
        tenantId: tenant.id,
        branchId: branch.id,
        title: "New Ladies Mobility & Core Batch at 11:30 AM",
        body: "Coach Sara will lead an included 40-minute core and posture session every Tuesday and Thursday.",
        targetAudience: AnnouncementAudience.LADIES_SHIFT,
        isPinned: false,
        expiresAt: daysFromNow(21, 23, 59),
        createdById: manager.id,
      },
      {
        tenantId: tenant.id,
        branchId: branch.id,
        title: "Evening Peak Hour Lifting Protocol",
        body: "Please re-rack dumbbells and Olympic plates after each set between 6:00 PM and 9:30 PM.",
        targetAudience: AnnouncementAudience.GENTS_SHIFT,
        isPinned: false,
        expiresAt: daysFromNow(30, 23, 59),
        createdById: trainer.id,
      },
      {
        tenantId: tenant.id,
        branchId: branch.id,
        title: "Month-End Cash Drawer Reconciliation Reminder",
        body: "All receptionists must attach fuel/water bills before closing shift cash totals.",
        targetAudience: AnnouncementAudience.STAFF_ONLY,
        isPinned: false,
        expiresAt: daysFromNow(10, 23, 59),
        createdById: owner.id,
      },
    ],
  });

  await prisma.superAdmin.upsert({
    where: { username: "admin" },
    update: {
      passwordHash: hashPassword("Tiwana2509"),
      isActive: true,
    },
    create: {
      username: "admin",
      name: "Super Admin",
      passwordHash: hashPassword("Tiwana2509"),
      isActive: true,
    },
  });

  await prisma.platformSetting.upsert({
    where: { id: "default" },
    update: {},
    create: {
      id: "default",
      platformName: "FitOps",
      allowNewRegistrations: true,
      defaultRegFee: 2000,
    },
  });

  console.log("Seeded FitOps Pakistan database:", {
    superAdmin: "admin",
    tenant: tenant.name,
    branch: branch.name,
    staffUsers: 5,
    members: createdMembers.length,
    walkIns: walkIns.length,
    expenses: expensesData.length,
    attendances: attendanceSeeds.length,
    announcements: 4,
  });
}

main()
  .catch((err) => {
    console.error("Failed to seed database:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
