"use client";

import React, { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { DataTable, type DataTableColumn } from "@/components/ui/DataTable";
import { Icon } from "@/components/ui/Icon";
import { FormField, Input } from "@/components/ui/Input";
import { StatusPill } from "@/components/ui/StatusPill";
import { ApiError, apiFetch } from "@/lib/client-api";
import { queryKeys, useInvalidateFitOpsCache } from "@/lib/queries";
import { useAuthSession } from "@/lib/useAuthSession";

interface StaffMember {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  role: "OWNER" | "MANAGER" | "RECEPTIONIST" | "TRAINER";
  shiftAccess: string | null;
  permissions: Record<string, boolean>;
  isActive: boolean;
}

const ROLE_TEMPLATES: Record<StaffMember["role"], Record<string, boolean>> = {
  OWNER: {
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
      { key: "manageStaff", label: "Manage staff accounts & permissions" },
    ],
  },
] as const;

export default function StaffPage() {
  const { data: session } = useAuthSession({ requireStaff: true });
  const cache = useInvalidateFitOpsCache();

  const staffQuery = useQuery<{ staff: StaffMember[] }, ApiError>({
    queryKey: queryKeys.staff,
    queryFn: () => apiFetch<{ staff: StaffMember[] }>("/api/staff"),
    enabled: Boolean(session),
    retry: false,
  });

  const [mode, setMode] = useState<"edit" | "create">("edit");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState<string | null>(null);
  const [draftEmail, setDraftEmail] = useState<string | null>(null);
  const [draftPhone, setDraftPhone] = useState<string | null>(null);
  const [draftRole, setDraftRole] = useState<StaffMember["role"] | null>(null);
  const [draftShift, setDraftShift] = useState<string | null>(null);
  const [draftPermissions, setDraftPermissions] = useState<Record<
    string,
    boolean
  > | null>(null);
  const [draftIsActive, setDraftIsActive] = useState<boolean | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const staffList = staffQuery.data?.staff ?? [];
  const activeTarget =
    mode === "edit"
      ? staffList.find((s) => s.id === selectedId) ?? staffList[0] ?? null
      : null;

  const name = draftName ?? activeTarget?.name ?? "";
  const email = draftEmail ?? activeTarget?.email ?? "";
  const phone = draftPhone ?? activeTarget?.phone ?? "";
  const role = draftRole ?? activeTarget?.role ?? "RECEPTIONIST";
  const shiftAccess = draftShift ?? activeTarget?.shiftAccess ?? "";
  const permissions =
    draftPermissions ??
    (activeTarget
      ? { ...ROLE_TEMPLATES[activeTarget.role], ...activeTarget.permissions }
      : ROLE_TEMPLATES.RECEPTIONIST);
  const isActive = draftIsActive ?? activeTarget?.isActive ?? true;

  function selectStaffMember(m: StaffMember) {
    setMode("edit");
    setSelectedId(m.id);
    setDraftName(null);
    setDraftEmail(null);
    setDraftPhone(null);
    setDraftRole(null);
    setDraftShift(null);
    setDraftPermissions(null);
    setDraftIsActive(null);
    setNotice(null);
  }

  function startCreate() {
    setMode("create");
    setSelectedId(null);
    setDraftName("");
    setDraftEmail("");
    setDraftPhone("");
    setDraftRole("RECEPTIONIST");
    setDraftShift("Evening Gents");
    setDraftPermissions({ ...ROLE_TEMPLATES.RECEPTIONIST });
    setDraftIsActive(true);
    setNotice(null);
  }

  function applyRoleTemplate(nextRole: StaffMember["role"]) {
    setDraftRole(nextRole);
    setDraftPermissions({ ...ROLE_TEMPLATES[nextRole] });
  }

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (mode === "create") {
        return apiFetch<{ staff: StaffMember }>("/api/staff", {
          method: "POST",
          body: JSON.stringify({
            name,
            email,
            phone: phone.trim() || null,
            role,
            shiftAccess: shiftAccess.trim() || null,
            permissions,
          }),
        });
      }
      if (!activeTarget) throw new Error("No staff selected");
      return apiFetch<{ staff: StaffMember }>("/api/staff", {
        method: "PATCH",
        body: JSON.stringify({
          id: activeTarget.id,
          name,
          phone: phone.trim() || null,
          role,
          shiftAccess: shiftAccess.trim() || null,
          permissions,
          isActive,
        }),
      });
    },
    onSuccess: (res) => {
      cache.invalidateStaff();
      if (mode === "create") {
        setNotice(
          `Created ${res.staff.name} and dispatched temporary credentials.`
        );
        selectStaffMember(res.staff);
      } else {
        setNotice(`Saved permissions for ${res.staff.name}.`);
      }
    },
  });

  const resetPwMutation = useMutation({
    mutationFn: () => {
      if (!activeTarget) throw new Error("No staff selected");
      return apiFetch("/api/staff", {
        method: "PATCH",
        body: JSON.stringify({ id: activeTarget.id, resetPassword: true }),
      });
    },
    onSuccess: () => {
      setNotice(`Temporary password reset and emailed to ${email}.`);
    },
  });

  const errorMessage =
    (staffQuery.error?.message ??
      (saveMutation.error instanceof ApiError
        ? saveMutation.error.message
        : null) ??
      (resetPwMutation.error instanceof ApiError
        ? resetPwMutation.error.message
        : null)) ||
    null;

  const columns: DataTableColumn<StaffMember>[] = [
    {
      key: "name",
      header: "Staff Member",
      render: (m) => (
        <div>
          <span className="text-[13px] font-semibold text-on-surface block">
            {m.name}
          </span>
          <span className="text-[12px] text-on-surface-variant">{m.email}</span>
        </div>
      ),
    },
    {
      key: "role",
      header: "Role",
      render: (m) => <StatusPill variant="primary">{m.role}</StatusPill>,
    },
    {
      key: "shift",
      header: "Shift / Access",
      render: (m) => (
        <span className="text-on-surface-variant">{m.shiftAccess ?? "—"}</span>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (m) => (
        <StatusPill variant={m.isActive ? "success" : "error"}>
          {m.isActive ? "Active" : "Disabled"}
        </StatusPill>
      ),
    },
    {
      key: "action",
      header: "Actions",
      align: "right",
      render: (m) => (
        <span className="text-[12px] font-semibold text-primary">
          {mode === "edit" && activeTarget?.id === m.id ? "Editing" : "Edit"}
        </span>
      ),
    },
  ];

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="text-[13px] text-on-surface-variant">
          1-click role templates and granular per-staff permissions
        </span>
        <Button variant="primary" size="md" onClick={startCreate}>
          <Icon name="plus" className="h-3.5 w-3.5" />
          <span>Add Staff Account</span>
        </Button>
      </div>

      {errorMessage && (
        <div className="rounded-md border border-error/40 bg-error-container px-4 py-3 text-[13px] text-on-error-container">
          {errorMessage}
        </div>
      )}
      {notice && (
        <div className="rounded-md border border-success/40 bg-success-container px-4 py-3 text-[13px] text-on-success-container">
          {notice}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <section className="lg:col-span-7 flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h2 className="text-[15px] font-semibold text-on-surface tabular-nums">
              Active Gym Staff ({staffList.length})
            </h2>
            <span className="text-[12px] text-on-surface-variant">
              Click a row to edit permissions
            </span>
          </div>
          <DataTable
            columns={columns}
            rows={staffList}
            rowKey={(s) => s.id}
            loading={staffQuery.isLoading}
            onRowClick={selectStaffMember}
            rowClassName={(s) =>
              mode === "edit" && activeTarget?.id === s.id
                ? "bg-primary-container/40"
                : ""
            }
            mobileRender={(m) => (
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[13px] font-semibold text-on-surface truncate">
                    {m.name}
                  </p>
                  <p className="text-[12px] text-on-surface-variant truncate">
                    {m.email}
                  </p>
                  <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                    <StatusPill variant="primary">{m.role}</StatusPill>
                    <StatusPill variant={m.isActive ? "success" : "error"}>
                      {m.isActive ? "Active" : "Disabled"}
                    </StatusPill>
                  </div>
                </div>
                <span className="text-[12px] font-semibold text-primary shrink-0">
                  {mode === "edit" && activeTarget?.id === m.id ? "Editing" : "Edit"}
                </span>
              </div>
            )}
          />
        </section>

        <Card padding="md" className="lg:col-span-5 flex flex-col gap-4">
          <header className="pb-3 border-b border-outline-variant">
            <h2 className="text-[15px] font-semibold text-on-surface">
              {mode === "create"
                ? "New Staff Account"
                : `Staff Permissions — ${name || "Select Staff"}`}
            </h2>
          </header>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              saveMutation.mutate();
            }}
            className="flex flex-col gap-4"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <FormField label="Full Name *">
                <Input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setDraftName(e.target.value)}
                />
              </FormField>
              <FormField label="Login Email *">
                <Input
                  type="email"
                  required
                  disabled={mode === "edit"}
                  value={email}
                  onChange={(e) => setDraftEmail(e.target.value)}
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
              <FormField label="Shift / Desk">
                <Input
                  type="text"
                  value={shiftAccess}
                  onChange={(e) => setDraftShift(e.target.value)}
                  placeholder="Evening Gents"
                />
              </FormField>
            </div>

            <div className="flex flex-col gap-1.5">
              <span className="text-[12px] font-semibold text-on-surface">
                Role Template (1-Click Preset)
              </span>
              <div className="bg-surface-subtle p-1 rounded-md border border-outline-variant grid grid-cols-2 sm:grid-cols-4 gap-1">
                {(["MANAGER", "RECEPTIONIST", "TRAINER", "OWNER"] as const).map(
                  (r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => applyRoleTemplate(r)}
                      className={`h-7 px-2 rounded text-[11px] font-semibold transition-colors duration-150 ${
                        role === r
                          ? "bg-surface text-on-surface border border-outline-variant"
                          : "text-on-surface-variant hover:text-on-surface border border-transparent"
                      }`}
                    >
                      {r[0] + r.slice(1).toLowerCase()}
                    </button>
                  )
                )}
              </div>
            </div>

            <div className="flex flex-col gap-3.5 border-t border-outline-variant pt-3">
              {PERMISSION_GROUPS.map((g) => (
                <div key={g.group} className="flex flex-col gap-1.5">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant">
                    {g.group}
                  </p>
                  {g.items.map((item) => (
                    <label
                      key={item.key}
                      className="flex items-center gap-2 cursor-pointer py-0.5"
                    >
                      <input
                        type="checkbox"
                        checked={Boolean(permissions[item.key])}
                        onChange={(e) =>
                          setDraftPermissions({
                            ...permissions,
                            [item.key]: e.target.checked,
                          })
                        }
                        className="w-4 h-4 rounded border-outline-variant text-primary focus:ring-primary/20"
                      />
                      <span className="text-[13px] text-on-surface">
                        {item.label}
                      </span>
                    </label>
                  ))}
                </div>
              ))}

              {mode === "edit" && (
                <label className="flex items-center gap-2 pt-2.5 border-t border-outline-variant cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isActive}
                    onChange={(e) => setDraftIsActive(e.target.checked)}
                    className="w-4 h-4 rounded border-outline-variant text-primary focus:ring-primary/20"
                  />
                  <span className="text-[12px] font-semibold text-on-surface">
                    Account Active (allow sign-in)
                  </span>
                </label>
              )}
            </div>

            <footer className="pt-3 border-t border-outline-variant flex flex-wrap items-center justify-between gap-2">
              {mode === "edit" ? (
                <Button
                  type="button"
                  variant="secondary"
                  size="md"
                  loading={resetPwMutation.isPending}
                  disabled={saveMutation.isPending}
                  onClick={() => resetPwMutation.mutate()}
                >
                  Reset Password
                </Button>
              ) : (
                <span />
              )}
              <Button
                type="submit"
                variant="primary"
                size="lg"
                loading={saveMutation.isPending}
              >
                {saveMutation.isPending
                  ? "Saving..."
                  : mode === "create"
                    ? "Create Staff Account"
                    : "Save Permissions"}
              </Button>
            </footer>
          </form>
        </Card>
      </div>
    </>
  );
}
