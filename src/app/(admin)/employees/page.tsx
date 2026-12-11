"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { PaySalaryModal, type PayrollRowOption } from "@/components/PaySalaryModal";
import { Button } from "@/components/ui/Button";
import { KpiCard } from "@/components/ui/Card";
import { DataTable, type DataTableColumn } from "@/components/ui/DataTable";
import { Icon } from "@/components/ui/Icon";
import { FormErrorBanner, FormField, Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { Select } from "@/components/ui/Select";
import { KpiGridSkeleton } from "@/components/ui/Skeleton";
import { StatusPill, Tag } from "@/components/ui/StatusPill";
import {
  ApiError,
  apiFetch,
  formatDateTime,
  formatPaymentMethod,
  formatPKR,
  getInitials,
} from "@/lib/client-api";
import { queryKeys, useInvalidateFitOpsCache } from "@/lib/queries";
import { useAuthSession } from "@/lib/useAuthSession";

type EmployeeType = "TRAINER" | "MANAGER" | "RECEPTIONIST" | "MAINTENANCE" | "OTHER";

interface EmployeeMembership {
  id: string;
  userId: string;
  role: string;
  shiftAccess: string | null;
  permissions: Record<string, boolean>;
  isActive: boolean;
  user: {
    id: string;
    email: string;
    mustChangePassword: boolean;
    lastLoginAt: string | null;
    isActive: boolean;
  };
}

interface EmployeeRecord {
  id: string;
  tenantId: string;
  branchId: string;
  name: string;
  phone: string | null;
  email: string | null;
  employeeType: EmployeeType;
  shiftAccess: string | null;
  salaryPkr: number;
  joiningDate: string;
  notes: string | null;
  isActive: boolean;
  membership: EmployeeMembership | null;
}

interface EmailDeliveryInfo {
  sent: boolean;
  skipped?: boolean;
  transport: string;
}

interface PayrollRow extends PayrollRowOption {
  phone: string | null;
  shiftAccess: string | null;
  isActive: boolean;
  paymentsCount: number;
  lastPaidAt: string | null;
  status: "PAID" | "PARTIAL" | "UNPAID" | "NO_BASE";
}

interface SalaryPaymentRow {
  id: string;
  salaryMonth: string;
  baseSalary: number;
  bonus: number;
  deduction: number;
  paidAmount: number;
  paymentMethod: string;
  paidFrom: "CASH_DRAWER" | "BANK_RAAST";
  note: string | null;
  txnCode: string | null;
  paidAt: string;
  employee: {
    id: string;
    name: string;
    employeeType: string;
    shiftAccess: string | null;
  };
  paidBy: {
    id: string;
    name: string;
  };
}

interface SalariesResponse {
  salaryMonth: string;
  summary: {
    totalBasePayroll: number;
    totalBonus: number;
    totalDeduction: number;
    totalNetPayable: number;
    totalPaid: number;
    totalRemaining: number;
    paidEmployeesCount: number;
    partialEmployeesCount: number;
    unpaidEmployeesCount: number;
    totalEmployees: number;
  };
  payroll: PayrollRow[];
  payments: SalaryPaymentRow[];
}

const EMPLOYEE_TYPE_OPTIONS: Array<{
  value: EmployeeType;
  label: string;
  hint: string;
}> = [
  { value: "TRAINER", label: "Trainer", hint: "Floor coach / personal trainer" },
  { value: "MANAGER", label: "Manager", hint: "Branch operations & dues" },
  { value: "RECEPTIONIST", label: "Receptionist", hint: "Front desk & check-ins" },
  { value: "MAINTENANCE", label: "Maintenance", hint: "Cleaning / equipment" },
  { value: "OTHER", label: "Other Staff", hint: "General gym employee" },
];

const ROLE_TEMPLATES: Record<EmployeeType, Record<string, boolean>> = {
  MANAGER: {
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
  RECEPTIONIST: {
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
  TRAINER: {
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
  MAINTENANCE: {
    registerMembers: false,
    markAttendance: false,
    collectFees: false,
    editPayments: false,
    logExpenses: false,
    viewReports: false,
    postAnnouncements: false,
    manageSettings: false,
    manageStaff: false,
  },
  OTHER: {
    registerMembers: false,
    markAttendance: false,
    collectFees: false,
    editPayments: false,
    logExpenses: false,
    viewReports: false,
    postAnnouncements: false,
    manageSettings: false,
    manageStaff: false,
  },
};

const PERMISSION_GROUPS = [
  {
    group: "Members & Attendance",
    items: [
      { key: "registerMembers", label: "Register new members" },
      { key: "markAttendance", label: "Mark attendance & operate check-in desk" },
      { key: "collectFees", label: "Collect monthly fees & walk-in passes" },
      { key: "editPayments", label: "Delete or edit past payment transactions" },
    ],
  },
  {
    group: "Expenses & Financial Reports",
    items: [
      { key: "logExpenses", label: "Log daily petty-cash expenses" },
      { key: "viewReports", label: "View Monthly Net Profit & Owner Reports" },
    ],
  },
  {
    group: "Gym Configuration",
    items: [
      { key: "postAnnouncements", label: "Post daily announcements" },
      { key: "manageSettings", label: "Change gym timings & branch settings" },
      { key: "manageStaff", label: "Manage employees & permissions" },
    ],
  },
] as const;

export default function EmployeesPage() {
  const { data: session } = useAuthSession({ requireStaff: true });
  const cache = useInvalidateFitOpsCache();

  const employeesQuery = useQuery<{ employees: EmployeeRecord[] }, ApiError>({
    queryKey: queryKeys.employees,
    queryFn: () => apiFetch<{ employees: EmployeeRecord[] }>("/api/employees"),
    enabled: Boolean(session),
    retry: false,
  });

  const [activeTab, setActiveTab] = useState<"employees" | "salaries">("employees");
  const [salaryMonth, setSalaryMonth] = useState("");
  const [paySalaryOpen, setPaySalaryOpen] = useState(false);
  const [payEmployeeId, setPayEmployeeId] = useState<string | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setSalaryMonth((prev) => prev || new Date().toISOString().slice(0, 7));
    }, 0);
    return () => clearTimeout(timer);
  }, []);

  const salariesQuery = useQuery<SalariesResponse, ApiError>({
    queryKey: queryKeys.salariesByMonth(salaryMonth),
    queryFn: () =>
      apiFetch<SalariesResponse>(
        `/api/employees/salaries?month=${encodeURIComponent(salaryMonth)}`
      ),
    enabled: Boolean(session) && activeTab === "salaries" && Boolean(salaryMonth),
    retry: false,
  });

  const [typeFilter, setTypeFilter] = useState<"ALL" | EmployeeType>("ALL");
  const [modalOpen, setModalOpen] = useState(false);
  const [mode, setMode] = useState<"edit" | "create">("create");
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const [draftName, setDraftName] = useState<string | null>(null);
  const [draftPhone, setDraftPhone] = useState<string | null>(null);
  const [draftEmail, setDraftEmail] = useState<string | null>(null);
  const [draftType, setDraftType] = useState<EmployeeType | null>(null);
  const [draftShift, setDraftShift] = useState<string | null>(null);
  const [draftSalary, setDraftSalary] = useState<string | null>(null);
  const [draftNotes, setDraftNotes] = useState<string | null>(null);
  const [draftIsActive, setDraftIsActive] = useState<boolean | null>(null);
  const [draftCreateAccount, setDraftCreateAccount] = useState(false);
  const [draftPermissions, setDraftPermissions] = useState<Record<
    string,
    boolean
  > | null>(null);
  const [accountEmailOverride, setAccountEmailOverride] = useState("");
  const [notice, setNotice] = useState<string | null>(null);

  const employeeList = useMemo(
    () => employeesQuery.data?.employees ?? [],
    [employeesQuery.data?.employees]
  );

  const filteredEmployees = useMemo(() => {
    if (typeFilter === "ALL") return employeeList;
    return employeeList.filter((e) => e.employeeType === typeFilter);
  }, [employeeList, typeFilter]);

  const activeTarget =
    mode === "edit"
      ? employeeList.find((e) => e.id === selectedId) ?? employeeList[0] ?? null
      : null;

  const name = mode === "create" ? (draftName ?? "") : (draftName ?? activeTarget?.name ?? "");
  const phone = mode === "create" ? (draftPhone ?? "") : (draftPhone ?? activeTarget?.phone ?? "");
  const email =
    mode === "create"
      ? (draftEmail ?? "")
      : (draftEmail ?? activeTarget?.membership?.user.email ?? activeTarget?.email ?? "");
  const employeeType: EmployeeType =
    mode === "create"
      ? (draftType ?? "TRAINER")
      : (draftType ?? activeTarget?.employeeType ?? "TRAINER");
  const shiftAccess =
    mode === "create"
      ? (draftShift ?? "")
      : (draftShift ?? activeTarget?.shiftAccess ?? "");
  const salaryPkr =
    mode === "create"
      ? (draftSalary ?? "0")
      : (draftSalary ?? String(activeTarget?.salaryPkr ?? 0));
  const notes = mode === "create" ? (draftNotes ?? "") : (draftNotes ?? activeTarget?.notes ?? "");
  const isActive =
    mode === "create" ? true : (draftIsActive ?? activeTarget?.isActive ?? true);
  const permissions: Record<string, boolean> =
    draftPermissions ??
    (mode === "edit" && activeTarget?.membership
      ? activeTarget.membership.permissions
      : ROLE_TEMPLATES[employeeType]);

  function selectEmployee(emp: EmployeeRecord) {
    setMode("edit");
    setSelectedId(emp.id);
    setDraftName(emp.name);
    setDraftPhone(emp.phone ?? "");
    setDraftEmail(emp.membership?.user.email ?? emp.email ?? "");
    setDraftType(emp.employeeType);
    setDraftShift(emp.shiftAccess ?? "");
    setDraftSalary(String(emp.salaryPkr ?? 0));
    setDraftNotes(emp.notes ?? "");
    setDraftIsActive(emp.isActive);
    setDraftPermissions(
      emp.membership
        ? { ...emp.membership.permissions }
        : { ...ROLE_TEMPLATES[emp.employeeType] }
    );
    setAccountEmailOverride(emp.email ?? "");
    setNotice(null);
    setModalOpen(true);
  }

  function startCreate() {
    setMode("create");
    setSelectedId(null);
    setDraftName("");
    setDraftPhone("");
    setDraftEmail("");
    setDraftType("TRAINER");
    setDraftShift("Evening Gents");
    setDraftSalary("0");
    setDraftNotes("");
    setDraftIsActive(true);
    setDraftCreateAccount(false);
    setDraftPermissions({ ...ROLE_TEMPLATES.TRAINER });
    setNotice(null);
    setModalOpen(true);
  }

  function handleTypeChange(nextType: EmployeeType) {
    setDraftType(nextType);
    if (mode === "create" || !activeTarget?.membership) {
      setDraftPermissions({ ...ROLE_TEMPLATES[nextType] });
    }
  }

  const saveMutation = useMutation({
    mutationFn: async (): Promise<{
      employee: EmployeeRecord;
      linkedExistingUser?: boolean;
      emailDelivery?: EmailDeliveryInfo | null;
    }> => {
      if (mode === "create") {
        return apiFetch<{
          employee: EmployeeRecord;
          linkedExistingUser?: boolean;
          emailDelivery?: EmailDeliveryInfo | null;
        }>("/api/employees", {
          method: "POST",
          body: JSON.stringify({
            name,
            phone: phone.trim() || null,
            email: email.trim() || null,
            employeeType,
            shiftAccess: shiftAccess.trim() || null,
            salaryPkr: Number(salaryPkr) || 0,
            notes: notes.trim() || null,
            createAccount: draftCreateAccount,
            ...(draftCreateAccount ? { permissions } : {}),
          }),
        });
      }
      if (!activeTarget) throw new Error("No employee selected");
      return apiFetch<{
        employee: EmployeeRecord;
        emailDelivery?: EmailDeliveryInfo | null;
      }>("/api/employees", {
        method: "PATCH",
        body: JSON.stringify({
          id: activeTarget.id,
          name,
          phone: phone.trim() || null,
          email: activeTarget.membership ? undefined : email.trim() || null,
          employeeType,
          shiftAccess: shiftAccess.trim() || null,
          salaryPkr: Number(salaryPkr) || 0,
          notes: notes.trim() || null,
          isActive,
          ...(activeTarget.membership ? { permissions } : {}),
        }),
      });
    },
    onSuccess: (res) => {
      cache.invalidateStaff();
      if (mode === "create") {
        const deliveryNote = !draftCreateAccount
          ? "No login account created (you can create one anytime in 1 click)."
          : res.linkedExistingUser
            ? "Linked to existing FitOps account."
            : res.emailDelivery?.sent
              ? "Login credentials emailed."
              : "Login account created (email delivery skipped/not configured).";
        setNotice(`Saved employee ${res.employee.name}. ${deliveryNote}`);
      } else {
        setNotice(`Updated ${res.employee.name}.`);
      }
      setModalOpen(false);
    },
  });

  const createAccountMutation = useMutation({
    mutationFn: (payload: { id: string; email?: string; permissions?: Record<string, boolean> }) =>
      apiFetch<{
        employee: EmployeeRecord;
        linkedExistingUser?: boolean;
        emailDelivery?: EmailDeliveryInfo | null;
      }>(`/api/employees/${payload.id}/account`, {
        method: "POST",
        body: JSON.stringify({
          ...(payload.email ? { email: payload.email } : {}),
          ...(payload.permissions ? { permissions: payload.permissions } : {}),
        }),
      }),
    onSuccess: (res) => {
      cache.invalidateStaff();
      const deliveryText = res.linkedExistingUser
        ? `Linked ${res.employee.name} to their existing FitOps account.`
        : res.emailDelivery?.sent
          ? `Created login account and emailed temporary password to ${res.employee.membership?.user.email}.`
          : `Created login account for ${res.employee.name} (email delivery skipped/not configured).`;
      setNotice(deliveryText);
      if (modalOpen) {
        selectEmployee(res.employee);
      }
    },
  });

  const resetPwMutation = useMutation({
    mutationFn: () => {
      if (!activeTarget) throw new Error("No employee selected");
      return apiFetch<{
        employee: EmployeeRecord;
        emailDelivery?: EmailDeliveryInfo | null;
      }>("/api/employees", {
        method: "PATCH",
        body: JSON.stringify({ id: activeTarget.id, resetPassword: true }),
      });
    },
    onSuccess: (res) => {
      const targetEmail = res.employee.membership?.user.email ?? email;
      setNotice(
        res.emailDelivery?.sent
          ? `Temporary password reset and emailed to ${targetEmail}.`
          : `Temporary password reset for ${targetEmail} (email delivery skipped/not configured).`
      );
    },
  });

  const errorMessage =
    (employeesQuery.error?.message ??
      (saveMutation.error instanceof ApiError ? saveMutation.error.message : null) ??
      (createAccountMutation.error instanceof ApiError
        ? createAccountMutation.error.message
        : null) ??
      (resetPwMutation.error instanceof ApiError
        ? resetPwMutation.error.message
        : null)) ||
    null;

  const columns: DataTableColumn<EmployeeRecord>[] = [
    {
      key: "name",
      header: "Employee",
      render: (e) => (
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-full bg-primary-container text-primary flex items-center justify-center text-[11px] font-semibold shrink-0">
            {getInitials(e.name)}
          </div>
          <div className="min-w-0">
            <p className="text-[13px] font-semibold text-on-surface truncate">
              {e.name}
            </p>
            <p className="text-[11px] text-on-surface-variant truncate">
              {e.membership?.user.email ?? e.email ?? e.phone ?? "No email"}
            </p>
          </div>
        </div>
      ),
    },
    {
      key: "type",
      header: "Type",
      render: (e) => (
        <StatusPill variant={e.employeeType === "TRAINER" ? "warning" : "primary"}>
          {e.employeeType}
        </StatusPill>
      ),
    },
    {
      key: "shift",
      header: "Shift & Pay",
      render: (e) => (
        <div className="flex flex-col gap-0.5">
          <span className="text-[12px] text-on-surface">{e.shiftAccess ?? "—"}</span>
          {e.salaryPkr > 0 && (
            <span className="text-[11px] text-on-surface-variant tabular-nums">
              {formatPKR(e.salaryPkr)}/mo
            </span>
          )}
        </div>
      ),
    },
    {
      key: "account",
      header: "Login Account",
      render: (e) =>
        e.membership ? (
          <StatusPill variant={e.membership.isActive ? "success" : "error"}>
            {e.membership.isActive ? "Account Active" : "Disabled"}
          </StatusPill>
        ) : e.email ? (
          <Button
            type="button"
            variant="secondary"
            size="sm"
            loading={
              createAccountMutation.isPending &&
              createAccountMutation.variables?.id === e.id
            }
            onClick={(ev) => {
              ev.stopPropagation();
              createAccountMutation.mutate({ id: e.id });
            }}
          >
            Create Account
          </Button>
        ) : (
          <Tag>No Account</Tag>
        ),
    },
    {
      key: "action",
      header: "Actions",
      align: "right",
      render: (e) => (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={(ev) => {
            ev.stopPropagation();
            selectEmployee(e);
          }}
        >
          Manage
        </Button>
      ),
    },
  ];

  const trainerCount = employeeList.filter((e) => e.employeeType === "TRAINER").length;
  const payrollRows = salariesQuery.data?.payroll ?? [];
  const salaryPayments = salariesQuery.data?.payments ?? [];
  const salarySummary = salariesQuery.data?.summary;

  const payrollColumns: DataTableColumn<PayrollRow>[] = [
    {
      key: "emp",
      header: "Employee",
      render: (r) => (
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-full bg-primary-container text-primary flex items-center justify-center text-[11px] font-semibold shrink-0">
            {getInitials(r.name)}
          </div>
          <div className="min-w-0">
            <p className="text-[13px] font-semibold text-on-surface truncate">
              {r.name}
            </p>
            <p className="text-[11px] text-on-surface-variant truncate">
              {r.employeeType}
              {r.shiftAccess ? ` · ${r.shiftAccess}` : ""}
            </p>
          </div>
        </div>
      ),
    },
    {
      key: "base",
      header: "Base Salary",
      align: "right",
      render: (r) => (
        <span className="tabular-nums text-on-surface">{formatPKR(r.baseSalary)}</span>
      ),
    },
    {
      key: "adj",
      header: "Bonus / Ded.",
      align: "right",
      render: (r) => (
        <div className="text-[12px] tabular-nums">
          <span className="text-on-success-container">+{formatPKR(r.bonus)}</span>
          <span className="text-on-surface-variant"> / </span>
          <span className="text-on-error-container">-{formatPKR(r.deduction)}</span>
        </div>
      ),
    },
    {
      key: "net",
      header: "Net Payable",
      align: "right",
      render: (r) => (
        <span className="font-semibold tabular-nums text-on-surface">
          {formatPKR(r.netPayable)}
        </span>
      ),
    },
    {
      key: "paid",
      header: "Paid",
      align: "right",
      render: (r) => (
        <span className="font-semibold tabular-nums text-on-success-container">
          {formatPKR(r.paidTotal)}
        </span>
      ),
    },
    {
      key: "due",
      header: "Balance Due",
      align: "right",
      render: (r) => (
        <span
          className={`font-semibold tabular-nums ${
            r.balanceDue > 0 ? "text-on-error-container" : "text-on-surface-variant"
          }`}
        >
          {formatPKR(r.balanceDue)}
        </span>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (r) => {
        if (r.status === "PAID") {
          return <StatusPill variant="success">Paid</StatusPill>;
        }
        if (r.status === "PARTIAL") {
          return <StatusPill variant="warning">Partial</StatusPill>;
        }
        if (r.status === "UNPAID") {
          return <StatusPill variant="error">Pending</StatusPill>;
        }
        return <Tag>No Base</Tag>;
      },
    },
    {
      key: "action",
      header: "Action",
      align: "right",
      render: (r) => (
        <Button
          type="button"
          variant={r.balanceDue > 0 ? "primary" : "secondary"}
          size="sm"
          onClick={() => {
            setPayEmployeeId(r.employeeId);
            setPaySalaryOpen(true);
          }}
        >
          {r.balanceDue > 0 ? "Pay Salary" : "Add Payment"}
        </Button>
      ),
    },
  ];

  const paymentColumns: DataTableColumn<SalaryPaymentRow>[] = [
    {
      key: "date",
      header: "Date",
      render: (p) => (
        <span className="text-[12px] text-on-surface-variant tabular-nums">
          {formatDateTime(p.paidAt)}
        </span>
      ),
    },
    {
      key: "txn",
      header: "Txn #",
      render: (p) => <Tag>#{p.txnCode ?? "—"}</Tag>,
    },
    {
      key: "emp",
      header: "Employee",
      render: (p) => (
        <div>
          <p className="text-[13px] font-semibold text-on-surface">
            {p.employee.name}
          </p>
          <p className="text-[11px] text-on-surface-variant">
            {p.employee.employeeType}
            {p.note ? ` · ${p.note}` : ""}
          </p>
        </div>
      ),
    },
    {
      key: "method",
      header: "Method / Account",
      render: (p) => (
        <div className="flex flex-col gap-0.5 text-[12px]">
          <span className="text-on-surface">
            {formatPaymentMethod(p.paymentMethod)}
          </span>
          <span className="text-[11px] text-on-surface-variant">
            {p.paidFrom === "BANK_RAAST" ? "Bank / Raast" : "Cash Drawer"}
          </span>
        </div>
      ),
    },
    {
      key: "amount",
      header: "Amount Paid",
      align: "right",
      render: (p) => (
        <span className="font-semibold text-on-error-container tabular-nums">
          {formatPKR(p.paidAmount)}
        </span>
      ),
    },
    {
      key: "by",
      header: "Logged By",
      render: (p) => (
        <span className="text-[12px] text-on-surface-variant">
          {p.paidBy.name}
        </span>
      ),
    },
  ];

  return (
    <>
      <div
        role="tablist"
        aria-label="Employees workspace tabs"
        className="border-b border-outline-variant flex items-center gap-6"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "employees"}
          onClick={() => setActiveTab("employees")}
          className={`pb-2.5 border-b-2 text-[13px] transition-colors cursor-pointer ${
            activeTab === "employees"
              ? "border-primary text-primary font-semibold"
              : "border-transparent text-on-surface-variant hover:text-on-surface font-medium"
          }`}
        >
          Employees &amp; Trainers ({employeeList.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "salaries"}
          onClick={() => setActiveTab("salaries")}
          className={`pb-2.5 border-b-2 text-[13px] transition-colors cursor-pointer ${
            activeTab === "salaries"
              ? "border-primary text-primary font-semibold"
              : "border-transparent text-on-surface-variant hover:text-on-surface font-medium"
          }`}
        >
          Salaries &amp; Payroll
        </button>
      </div>

      {activeTab === "employees" ? (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              ["ALL", `All (${employeeList.length})`],
              ["TRAINER", `Trainers (${trainerCount})`],
              ["MANAGER", "Managers"],
              ["RECEPTIONIST", "Receptionists"],
              ["MAINTENANCE", "Maintenance"],
              ["OTHER", "Other"],
            ] as const
          ).map(([val, label]) => (
            <button
              key={val}
              type="button"
              onClick={() => setTypeFilter(val)}
              className={`h-8 px-3 rounded-md border text-[12px] font-medium transition-colors cursor-pointer ${
                typeFilter === val
                  ? "border-primary bg-primary-container text-primary font-semibold"
                  : "border-outline-variant bg-surface text-on-surface-variant hover:text-on-surface"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <Button variant="primary" size="md" onClick={startCreate}>
          <Icon name="plus" className="h-3.5 w-3.5" />
          <span>Add Employee</span>
        </Button>
      </div>

      {!modalOpen && errorMessage && (
        <div className="rounded-md border border-error/40 bg-error-container px-4 py-3 text-[13px] text-on-error-container">
          {errorMessage}
        </div>
      )}
      {notice && (
        <div className="rounded-md border border-success/40 bg-success-container px-4 py-3 text-[13px] text-on-success-container">
          {notice}
        </div>
      )}

      <section className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <h2 className="text-[15px] font-semibold text-on-surface tabular-nums">
            Gym Employees ({filteredEmployees.length})
          </h2>
          <span className="text-[12px] text-on-surface-variant">
            Trainers &amp; staff · click any row to manage
          </span>
        </div>

        <DataTable
          columns={columns}
          rows={filteredEmployees}
          rowKey={(e) => e.id}
          loading={employeesQuery.isLoading}
          emptyMessage="No employees added yet."
          onRowClick={selectEmployee}
          mobileRender={(e) => (
            <div className="flex flex-col gap-2">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[13px] font-semibold text-on-surface truncate">
                    {e.name}
                  </p>
                  <p className="text-[12px] text-on-surface-variant truncate">
                    {e.membership?.user.email ?? e.email ?? e.phone ?? "No email"}
                  </p>
                </div>
                <StatusPill variant={e.employeeType === "TRAINER" ? "warning" : "primary"}>
                  {e.employeeType}
                </StatusPill>
              </div>
              <div className="flex items-center justify-between gap-2">
                <StatusPill variant={e.membership ? "success" : "neutral"}>
                  {e.membership ? "Account Active" : "No Login"}
                </StatusPill>
                <div className="flex items-center gap-1.5">
                  {!e.membership && e.email && (
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={(ev) => {
                        ev.stopPropagation();
                        createAccountMutation.mutate({ id: e.id });
                      }}
                    >
                      Create Account
                    </Button>
                  )}
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={(ev) => {
                      ev.stopPropagation();
                      selectEmployee(e);
                    }}
                  >
                    Manage
                  </Button>
                </div>
              </div>
            </div>
          )}
        />
      </section>

      <Modal
        open={modalOpen}
        onOpenChange={(open) => {
          setModalOpen(open);
        }}
        title={
          mode === "create"
            ? "New Employee"
            : `Manage Employee — ${name || "Employee"}`
        }
        description={
          mode === "create"
            ? "Add a trainer, manager, receptionist, or support employee."
            : "Update employee details, login account, and role permissions."
        }
        maxWidth="lg"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveMutation.mutate();
          }}
          className="flex flex-col gap-4"
        >
          <FormErrorBanner message={errorMessage} />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <FormField label="Employee Type *" className="sm:col-span-2">
              <Select
                value={employeeType}
                onValueChange={(v) => handleTypeChange(v as EmployeeType)}
                options={EMPLOYEE_TYPE_OPTIONS}
                searchable={false}
                className="w-full"
              />
            </FormField>

            <FormField label="Full Name *">
              <Input
                type="text"
                required
                value={name}
                onChange={(e) => setDraftName(e.target.value)}
                placeholder="Coach Kamran"
              />
            </FormField>

            <FormField label="Phone">
              <Input
                type="tel"
                prefixSlot="+92"
                value={phone}
                onChange={(e) => setDraftPhone(e.target.value)}
                placeholder="300-1234567"
                className="tabular-nums"
              />
            </FormField>

            <FormField
              label={
                mode === "create" && draftCreateAccount
                  ? "Login Email *"
                  : "Email (Optional)"
              }
            >
              <Input
                type="email"
                required={mode === "create" && draftCreateAccount}
                disabled={mode === "edit" && Boolean(activeTarget?.membership)}
                value={email}
                onChange={(e) => setDraftEmail(e.target.value)}
                placeholder="employee@gym.pk"
              />
            </FormField>

            <FormField label="Shift / Desk">
              <Input
                type="text"
                value={shiftAccess}
                onChange={(e) => setDraftShift(e.target.value)}
                placeholder="Evening Gents"
              />
            </FormField>

            <FormField label="Monthly Salary (PKR)" className="sm:col-span-2">
              <Input
                type="number"
                min={0}
                prefixSlot="Rs."
                value={salaryPkr}
                onChange={(e) => setDraftSalary(e.target.value)}
                className="tabular-nums"
              />
            </FormField>
          </div>

          {mode === "create" && (
            <div className="rounded-md border border-outline-variant bg-surface-subtle p-3 flex flex-col gap-2">
              <label className="flex items-start gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draftCreateAccount}
                  onChange={(e) => setDraftCreateAccount(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-outline-variant text-primary focus:ring-primary/20"
                />
                <div className="flex flex-col gap-0.5">
                  <span className="text-[13px] font-semibold text-on-surface">
                    Create Login Account &amp; Send Credentials
                  </span>
                  <span className="text-[11px] text-on-surface-variant">
                    Disabled by default. Works for Trainers and all employee types;
                    links automatically if this email already has a FitOps account.
                  </span>
                </div>
              </label>
            </div>
          )}

          {mode === "edit" && activeTarget && !activeTarget.membership && (
            <div className="rounded-md border border-primary/40 bg-primary-container/40 p-3.5 flex flex-col gap-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[13px] font-semibold text-on-surface">
                  Login Account Not Created
                </span>
                <Tag>Optional</Tag>
              </div>
              <p className="text-[12px] text-on-surface-variant">
                Create a login for this {activeTarget.employeeType.toLowerCase()} in one
                click. Same email can be shared across multiple gyms.
              </p>
              {!activeTarget.email && (
                <FormField label="Employee Email *">
                  <Input
                    type="email"
                    value={accountEmailOverride}
                    onChange={(e) => setAccountEmailOverride(e.target.value)}
                    placeholder="trainer@email.com"
                  />
                </FormField>
              )}
              <Button
                type="button"
                variant="primary"
                size="md"
                loading={createAccountMutation.isPending}
                onClick={() =>
                  createAccountMutation.mutate({
                    id: activeTarget.id,
                    email: activeTarget.email
                      ? activeTarget.email
                      : accountEmailOverride.trim() || email.trim(),
                    permissions,
                  })
                }
              >
                <Icon name="lock" className="h-3.5 w-3.5" />
                <span>1-Click Create Account</span>
              </Button>
            </div>
          )}

          {(mode === "create" ? draftCreateAccount : Boolean(activeTarget?.membership)) && (
            <div className="flex flex-col gap-2.5 pt-2 border-t border-outline-variant">
              <span className="text-[12px] font-semibold text-on-surface">
                Account Permissions
              </span>
              {PERMISSION_GROUPS.map((grp) => (
                <div
                  key={grp.group}
                  className="rounded-md border border-outline-variant bg-background/60 p-3 flex flex-col gap-2"
                >
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant">
                    {grp.group}
                  </span>
                  <div className="flex flex-col gap-1.5">
                    {grp.items.map((item) => (
                      <label
                        key={item.key}
                        className="flex items-center justify-between gap-2 text-[12px] text-on-surface cursor-pointer"
                      >
                        <span>{item.label}</span>
                        <input
                          type="checkbox"
                          checked={Boolean(permissions[item.key])}
                          onChange={(e) =>
                            setDraftPermissions({
                              ...permissions,
                              [item.key]: e.target.checked,
                            })
                          }
                          className="h-4 w-4 rounded border-outline-variant text-primary focus:ring-primary/20"
                        />
                      </label>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}

          {mode === "edit" && activeTarget && (
            <label className="flex items-center justify-between gap-2 pt-2 border-t border-outline-variant text-[13px] font-medium text-on-surface cursor-pointer">
              <span>Active Employee</span>
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setDraftIsActive(e.target.checked)}
                className="h-4 w-4 rounded border-outline-variant text-primary focus:ring-primary/20"
              />
            </label>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-outline-variant">
            {mode === "edit" && activeTarget?.membership ? (
              <Button
                type="button"
                variant="secondary"
                size="md"
                loading={resetPwMutation.isPending}
                onClick={() => resetPwMutation.mutate()}
              >
                Reset Password
              </Button>
            ) : (
              <span />
            )}

            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="secondary"
                size="md"
                onClick={() => setModalOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                variant="primary"
                size="md"
                loading={saveMutation.isPending}
              >
                {mode === "create" ? "Save Employee" : "Save Changes"}
              </Button>
            </div>
          </div>
        </form>
      </Modal>
        </>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <label
                htmlFor="payroll-month-picker"
                className="text-[12px] font-semibold text-on-surface"
              >
                Payroll Month
              </label>
              <Input
                id="payroll-month-picker"
                type="month"
                value={salaryMonth}
                onChange={(e) => setSalaryMonth(e.target.value)}
                className="w-44 tabular-nums"
              />
            </div>

            <Button
              variant="primary"
              size="md"
              onClick={() => {
                setPayEmployeeId(null);
                setPaySalaryOpen(true);
              }}
            >
              <Icon name="payments" className="h-3.5 w-3.5" />
              <span>Pay Salary</span>
            </Button>
          </div>

          {salariesQuery.error && (
            <div className="rounded-md border border-error/40 bg-error-container px-4 py-3 text-[13px] text-on-error-container">
              {salariesQuery.error.message}
            </div>
          )}
          {notice && (
            <div className="rounded-md border border-success/40 bg-success-container px-4 py-3 text-[13px] text-on-success-container">
              {notice}
            </div>
          )}

          {salariesQuery.isLoading || !salarySummary ? (
            <KpiGridSkeleton count={4} />
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
              <KpiCard
                label="Total Net Payroll"
                value={formatPKR(salarySummary.totalNetPayable)}
                subtext={`Base ${formatPKR(salarySummary.totalBasePayroll)}`}
                icon={<Icon name="wallet" className="h-4 w-4" />}
              />
              <KpiCard
                label="Paid This Month"
                value={formatPKR(salarySummary.totalPaid)}
                valueClassName="text-on-success-container"
                subtext={`${salaryPayments.length} salary transaction(s)`}
                icon={<Icon name="check" className="h-4 w-4" />}
              />
              <KpiCard
                label="Remaining Due"
                value={formatPKR(salarySummary.totalRemaining)}
                valueClassName={
                  salarySummary.totalRemaining > 0
                    ? "text-on-error-container"
                    : "text-on-surface"
                }
                subtext={`${salarySummary.unpaidEmployeesCount + salarySummary.partialEmployeesCount} employee(s) pending`}
                icon={<Icon name="warning" className="h-4 w-4" />}
              />
              <KpiCard
                label="Employees Paid"
                value={`${salarySummary.paidEmployeesCount} / ${salarySummary.totalEmployees}`}
                subtext={
                  salarySummary.totalBonus > 0 || salarySummary.totalDeduction > 0
                    ? `+${formatPKR(salarySummary.totalBonus)} bonus · -${formatPKR(salarySummary.totalDeduction)} ded.`
                    : `Month ${salaryMonth}`
                }
                icon={<Icon name="group" className="h-4 w-4" />}
              />
            </div>
          )}

          <section className="flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <h2 className="text-[15px] font-semibold text-on-surface tabular-nums">
                Monthly Payroll Calculations ({salaryMonth})
              </h2>
              <span className="text-[12px] text-on-surface-variant">
                Every payout automatically logs an Expense &amp; Transaction
              </span>
            </div>

            <DataTable
              columns={payrollColumns}
              rows={payrollRows}
              rowKey={(r) => r.employeeId}
              loading={salariesQuery.isLoading}
              emptyMessage="No employees found for payroll."
              mobileRender={(r) => (
                <div className="flex flex-col gap-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-[13px] font-semibold text-on-surface">
                        {r.name}
                      </p>
                      <p className="text-[11px] text-on-surface-variant">
                        {r.employeeType} · Base {formatPKR(r.baseSalary)}
                      </p>
                    </div>
                    <StatusPill
                      variant={
                        r.status === "PAID"
                          ? "success"
                          : r.status === "PARTIAL"
                            ? "warning"
                            : r.status === "UNPAID"
                              ? "error"
                              : "neutral"
                      }
                    >
                      {r.status === "NO_BASE" ? "No Base" : r.status}
                    </StatusPill>
                  </div>
                  <div className="flex items-center justify-between text-[12px] tabular-nums">
                    <span className="text-on-success-container">
                      Paid: {formatPKR(r.paidTotal)}
                    </span>
                    <span className="text-on-error-container font-semibold">
                      Due: {formatPKR(r.balanceDue)}
                    </span>
                  </div>
                  <Button
                    type="button"
                    variant={r.balanceDue > 0 ? "primary" : "secondary"}
                    size="sm"
                    onClick={() => {
                      setPayEmployeeId(r.employeeId);
                      setPaySalaryOpen(true);
                    }}
                  >
                    {r.balanceDue > 0 ? "Pay Salary" : "Add Payment"}
                  </Button>
                </div>
              )}
            />
          </section>

          <section className="flex flex-col gap-3">
            <h2 className="text-[15px] font-semibold text-on-surface tabular-nums">
              Salary Transactions ({salaryPayments.length})
            </h2>

            <DataTable
              columns={paymentColumns}
              rows={salaryPayments}
              rowKey={(p) => p.id}
              loading={salariesQuery.isLoading}
              emptyMessage={`No salary payments recorded for ${salaryMonth}.`}
              mobileRender={(p) => (
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <Tag>#{p.txnCode ?? "—"}</Tag>
                      <span className="text-[12px] font-semibold text-on-surface truncate">
                        {p.employee.name}
                      </span>
                    </div>
                    <p className="text-[11px] text-on-surface-variant mt-0.5">
                      {formatPaymentMethod(p.paymentMethod)} ·{" "}
                      {p.paidFrom === "BANK_RAAST" ? "Bank / Raast" : "Cash Drawer"}
                    </p>
                    <p className="text-[11px] text-on-surface-variant tabular-nums">
                      {formatDateTime(p.paidAt)}
                    </p>
                  </div>
                  <span className="font-semibold text-[13px] text-on-error-container tabular-nums shrink-0">
                    {formatPKR(p.paidAmount)}
                  </span>
                </div>
              )}
            />
          </section>

          <PaySalaryModal
            open={paySalaryOpen}
            onOpenChange={setPaySalaryOpen}
            salaryMonth={salaryMonth}
            payrollRows={payrollRows}
            initialEmployeeId={payEmployeeId}
            onSuccess={(msg) => setNotice(msg)}
          />
        </>
      )}
    </>
  );
}
