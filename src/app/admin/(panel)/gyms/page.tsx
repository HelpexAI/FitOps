"use client";

import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { DataTable, type DataTableColumn } from "@/components/ui/DataTable";
import { Icon } from "@/components/ui/Icon";
import { FormErrorBanner, FormField, Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { StatusPill } from "@/components/ui/StatusPill";
import { apiFetch, ApiError, formatShortDate } from "@/lib/client-api";

type FilterStatus = "ALL" | "ACTIVE" | "SUSPENDED" | "ONBOARDING_PENDING";

type AdminGymRow = {
  id: string;
  name: string;
  slug: string;
  ownerName: string;
  email: string;
  phone: string;
  planTier: string;
  onboardingCompleted: boolean;
  isActive: boolean;
  createdAt: string;
  primaryBranch: {
    id: string;
    name: string;
    city: string;
    phone: string;
  } | null;
  counts: {
    branches: number;
    members: number;
    users: number;
    transactions: number;
  };
};

type AdminGymsResponse = {
  summary: {
    totalGyms: number;
    activeGyms: number;
    suspendedGyms: number;
    pendingOnboardingCount: number;
    totalBranches: number;
    totalMembers: number;
    platformGrossVolume: number;
  };
  gyms: AdminGymRow[];
};

const STATUS_TABS: { key: FilterStatus; label: string }[] = [
  { key: "ALL", label: "All Gyms" },
  { key: "ACTIVE", label: "Active" },
  { key: "SUSPENDED", label: "Suspended" },
  { key: "ONBOARDING_PENDING", label: "Pending Setup" },
];

export default function SuperAdminGymsPage() {
  const queryClient = useQueryClient();
  const [statusFilter, setStatusFilter] = useState<FilterStatus>("ALL");
  const [search, setSearch] = useState("");
  const [editingGym, setEditingGym] = useState<AdminGymRow | null>(null);
  const [editName, setEditName] = useState("");
  const [editActive, setEditActive] = useState(true);
  const [editOnboardingCompleted, setEditOnboardingCompleted] = useState(true);
  const [formError, setFormError] = useState<string | null>(null);
  const [nameError, setNameError] = useState<string | null>(null);
  const [bannerMessage, setBannerMessage] = useState<string | null>(null);
  const [deletingGym, setDeletingGym] = useState<AdminGymRow | null>(null);
  const [deleteConfirmName, setDeleteConfirmName] = useState("");
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const trimmedSearch = search.trim();

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["admin", "gyms", { status: statusFilter, search: trimmedSearch }],
    queryFn: () => {
      const params = new URLSearchParams();
      if (statusFilter !== "ALL") params.set("status", statusFilter);
      if (trimmedSearch) params.set("search", trimmedSearch);
      const qs = params.toString();
      return apiFetch<AdminGymsResponse>(`/api/admin/gyms${qs ? `?${qs}` : ""}`);
    },
  });

  const patchGymMutation = useMutation({
    meta: {
      pendingTitle: "Updating Gym...",
      pendingMessage: "Saving tenant status and profile changes.",
    },
    mutationFn: (payload: {
      id: string;
      name?: string;
      isActive?: boolean;
      onboardingCompleted?: boolean;
    }) =>
      apiFetch<{ gym: AdminGymRow }>("/api/admin/gyms", {
        method: "PATCH",
        body: JSON.stringify(payload),
      }),
    onSuccess: (_res, variables) => {
      void queryClient.invalidateQueries({ queryKey: ["admin", "gyms"] });
      setEditingGym(null);
      setFormError(null);
      setNameError(null);
      setBannerMessage(
        variables.name !== undefined
          ? "Gym record updated."
          : variables.isActive
            ? "Gym access activated."
            : "Gym access suspended."
      );
    },
    onError: (err) => {
      const msg =
        err instanceof ApiError || err instanceof Error
          ? err.message
          : "Unable to update gym record.";
      setFormError(msg);
    },
  });

  const deleteGymMutation = useMutation({
    meta: {
      pendingTitle: "Removing Gym Permanently...",
      pendingMessage: "Deleting all branches, members, employees, and ledger records.",
    },
    mutationFn: (id: string) =>
      apiFetch<{ deleted: boolean; id: string; name: string; deletedOrphanUsers: number }>(
        "/api/admin/gyms",
        {
          method: "DELETE",
          body: JSON.stringify({ id }),
        }
      ),
    onSuccess: (res) => {
      void queryClient.invalidateQueries({ queryKey: ["admin", "gyms"] });
      void queryClient.invalidateQueries({ queryKey: ["admin"] });
      setDeletingGym(null);
      setEditingGym(null);
      setDeleteConfirmName("");
      setDeleteError(null);
      setBannerMessage(
        `Permanently deleted "${res.name}" and all its database records (${res.deletedOrphanUsers} unlinked user account${res.deletedOrphanUsers === 1 ? "" : "s"} removed).`
      );
    },
    onError: (err) => {
      setDeleteError(
        err instanceof ApiError || err instanceof Error
          ? err.message
          : "Unable to delete gym."
      );
    },
  });

  function openDeleteModal(gym: AdminGymRow) {
    setDeletingGym(gym);
    setDeleteConfirmName("");
    setDeleteError(null);
  }

  function openEditModal(gym: AdminGymRow) {
    setEditingGym(gym);
    setEditName(gym.name);
    setEditActive(gym.isActive);
    setEditOnboardingCompleted(gym.onboardingCompleted);
    setFormError(null);
    setNameError(null);
  }

  function handleSaveModal(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!editingGym) return;

    const nextName = editName.trim();
    if (nextName.length < 2) {
      setNameError("Gym name must be at least 2 characters.");
      setFormError("Please review the highlighted field below.");
      return;
    }

    setNameError(null);
    setFormError(null);
    patchGymMutation.mutate({
      id: editingGym.id,
      name: nextName,
      isActive: editActive,
      onboardingCompleted: editOnboardingCompleted,
    });
  }

  const gyms = data?.gyms ?? [];
  const summary = data?.summary;

  const columns: DataTableColumn<AdminGymRow>[] = [
    {
      key: "gym",
      header: "Gym",
      render: (row) => (
        <div className="min-w-0">
          <div className="truncate font-semibold text-on-surface">
            {row.name}
          </div>
          <div className="truncate text-[12px] text-on-surface-variant">
            {row.primaryBranch
              ? `${row.primaryBranch.name} · ${row.primaryBranch.city}`
              : row.slug}
          </div>
        </div>
      ),
    },
    {
      key: "owner",
      header: "Owner",
      render: (row) => (
        <div className="min-w-0">
          <div className="truncate font-medium text-on-surface">
            {row.ownerName}
          </div>
          <div className="truncate text-[12px] text-on-surface-variant">
            {row.email} · {row.phone}
          </div>
        </div>
      ),
    },
    {
      key: "counts",
      header: "Usage",
      align: "right",
      render: (row) => (
        <div className="tabular-nums text-[12px] text-on-surface">
          <div>
            {row.counts.members} members · {row.counts.users} users
          </div>
          <div className="text-on-surface-variant">
            {row.counts.branches} branches · {row.counts.transactions} txns
          </div>
        </div>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (row) => (
        <div className="flex flex-wrap items-center gap-1.5">
          {row.isActive ? (
            <StatusPill variant="success">Active</StatusPill>
          ) : (
            <StatusPill variant="error">Suspended</StatusPill>
          )}
          {row.onboardingCompleted ? (
            <StatusPill variant="primary">Ready</StatusPill>
          ) : (
            <StatusPill variant="warning">Pending Setup</StatusPill>
          )}
        </div>
      ),
    },
    {
      key: "created",
      header: "Created",
      align: "right",
      render: (row) => (
        <span className="tabular-nums text-on-surface-variant">
          {formatShortDate(row.createdAt)}
        </span>
      ),
    },
    {
      key: "actions",
      header: "Actions",
      align: "right",
      render: (row) => (
        <div className="flex items-center justify-end gap-1.5">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={patchGymMutation.isPending}
            onClick={() =>
              patchGymMutation.mutate({
                id: row.id,
                isActive: !row.isActive,
              })
            }
          >
            {row.isActive ? "Suspend" : "Activate"}
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => openEditModal(row)}
          >
            Manage
          </Button>
          <Button
            type="button"
            variant="danger"
            size="sm"
            disabled={deleteGymMutation.isPending}
            onClick={() => openDeleteModal(row)}
          >
            Delete
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-[20px] font-bold tracking-tight text-on-surface">
            Gyms Directory
          </h1>
          <p className="mt-0.5 text-[13px] text-on-surface-variant">
            Search registered tenant gyms, review onboarding state, and manage access.
          </p>
        </div>

        {summary ? (
          <div className="flex flex-wrap items-center gap-2 text-[12px] text-on-surface-variant">
            <span className="rounded border border-outline-variant bg-surface px-2.5 py-1 tabular-nums">
              {summary.totalGyms} total
            </span>
            <span className="rounded border border-outline-variant bg-surface px-2.5 py-1 tabular-nums">
              {summary.activeGyms} active
            </span>
            <span className="rounded border border-outline-variant bg-surface px-2.5 py-1 tabular-nums">
              {summary.suspendedGyms} suspended
            </span>
          </div>
        ) : null}
      </div>

      {bannerMessage ? (
        <div className="flex items-center justify-between gap-3 rounded-md border border-outline-variant bg-surface px-4 py-2.5 text-[13px] text-on-surface">
          <span>{bannerMessage}</span>
          <button
            type="button"
            onClick={() => setBannerMessage(null)}
            className="text-on-surface-variant hover:text-on-surface"
            aria-label="Dismiss message"
          >
            <Icon name="close" className="h-4 w-4" />
          </button>
        </div>
      ) : null}

      {isError ? (
        <Card className="border-error/40 bg-error-container">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-[13px] text-on-error-container">
              {error instanceof Error ? error.message : "Failed to load gyms."}
            </span>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => void refetch()}
            >
              Retry
            </Button>
          </div>
        </Card>
      ) : null}

      <Card padding="none">
        <div className="flex flex-col gap-3 border-b border-outline-variant p-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-1.5">
            {STATUS_TABS.map((tab) => {
              const active = statusFilter === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setStatusFilter(tab.key)}
                  className={
                    active
                      ? "rounded-md border border-primary bg-primary-container px-3 py-1.5 text-[12px] font-semibold text-primary"
                      : "rounded-md border border-outline-variant bg-surface px-3 py-1.5 text-[12px] font-medium text-on-surface-variant hover:bg-surface-subtle hover:text-on-surface"
                  }
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="w-full lg:w-72">
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search gym, owner, email, or city..."
              leftIcon={<Icon name="search" className="h-4 w-4" />}
              rightAction={
                search ? (
                  <button
                    type="button"
                    onClick={() => setSearch("")}
                    className="text-on-surface-variant hover:text-on-surface"
                    aria-label="Clear search"
                  >
                    <Icon name="close" className="h-3.5 w-3.5" />
                  </button>
                ) : undefined
              }
            />
          </div>
        </div>

        <DataTable
          columns={columns}
          rows={gyms}
          rowKey={(row) => row.id}
          loading={isLoading}
          emptyMessage="No gyms match the selected filter."
          mobileRender={(row) => (
            <div className="space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate font-semibold text-on-surface">
                    {row.name}
                  </p>
                  <p className="truncate text-[12px] text-on-surface-variant">
                    {row.ownerName} · {row.email}
                  </p>
                  {row.primaryBranch ? (
                    <p className="truncate text-[12px] text-on-surface-variant">
                      {row.primaryBranch.name} · {row.primaryBranch.city}
                    </p>
                  ) : null}
                </div>
                <div className="flex flex-col items-end gap-1">
                  {row.isActive ? (
                    <StatusPill variant="success">Active</StatusPill>
                  ) : (
                    <StatusPill variant="error">Suspended</StatusPill>
                  )}
                  {!row.onboardingCompleted ? (
                    <StatusPill variant="warning">Pending Setup</StatusPill>
                  ) : null}
                </div>
              </div>

              <div className="flex items-center justify-between text-[12px] text-on-surface-variant">
                <span className="tabular-nums">
                  {row.counts.members} members · {row.counts.branches} branches
                </span>
                <span className="tabular-nums">
                  {formatShortDate(row.createdAt)}
                </span>
              </div>

              <div className="flex items-center gap-2 pt-1">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  className="flex-1"
                  disabled={patchGymMutation.isPending}
                  onClick={() =>
                    patchGymMutation.mutate({
                      id: row.id,
                      isActive: !row.isActive,
                    })
                  }
                >
                  {row.isActive ? "Suspend" : "Activate"}
                </Button>
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  className="flex-1"
                  onClick={() => openEditModal(row)}
                >
                  Manage
                </Button>
                <Button
                  type="button"
                  variant="danger"
                  size="sm"
                  disabled={deleteGymMutation.isPending}
                  onClick={() => openDeleteModal(row)}
                >
                  Delete
                </Button>
              </div>
            </div>
          )}
        />
      </Card>

      <Modal
        open={Boolean(editingGym)}
        onOpenChange={(open) => {
          if (!open) {
            setEditingGym(null);
            setFormError(null);
            setNameError(null);
          }
        }}
        title={editingGym ? `Manage ${editingGym.name}` : "Manage Gym"}
        description={
          editingGym
            ? `Tenant slug: ${editingGym.slug} · Owner: ${editingGym.ownerName}`
            : undefined
        }
        maxWidth="sm"
      >
        <form onSubmit={handleSaveModal} noValidate className="space-y-4">
          <FormErrorBanner message={formError ?? undefined} />

          <FormField
            label="Gym Name"
            htmlFor="admin-edit-gym-name"
            error={nameError ?? undefined}
          >
            <Input
              id="admin-edit-gym-name"
              value={editName}
              onChange={(e) => {
                setEditName(e.target.value);
                if (nameError) setNameError(null);
              }}
              invalid={Boolean(nameError)}
              placeholder="Gym name"
            />
          </FormField>

          <label className="flex items-start gap-2.5 rounded-md border border-outline-variant bg-surface-subtle px-3 py-2.5">
            <input
              type="checkbox"
              checked={editActive}
              onChange={(e) => setEditActive(e.target.checked)}
              className="mt-0.5 h-4 w-4 accent-primary"
            />
            <div>
              <div className="text-[13px] font-medium text-on-surface">
                Tenant Active
              </div>
              <div className="text-[12px] text-on-surface-variant">
                Uncheck to suspend dashboard and portal access for this gym.
              </div>
            </div>
          </label>

          <label className="flex items-start gap-2.5 rounded-md border border-outline-variant bg-surface-subtle px-3 py-2.5">
            <input
              type="checkbox"
              checked={editOnboardingCompleted}
              onChange={(e) => setEditOnboardingCompleted(e.target.checked)}
              className="mt-0.5 h-4 w-4 accent-primary"
            />
            <div>
              <div className="text-[13px] font-medium text-on-surface">
                Onboarding Completed
              </div>
              <div className="text-[12px] text-on-surface-variant">
                Determines whether the gym goes straight to its dashboard or setup flow.
              </div>
            </div>
          </label>

          <div className="flex items-center justify-between gap-2 border-t border-outline-variant pt-3">
            <Button
              type="button"
              variant="danger"
              onClick={() => {
                if (!editingGym) return;
                const target = editingGym;
                setEditingGym(null);
                openDeleteModal(target);
              }}
            >
              Remove Permanently
            </Button>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="secondary"
                onClick={() => setEditingGym(null)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                variant="primary"
                loading={patchGymMutation.isPending}
              >
                Save Changes
              </Button>
            </div>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(deletingGym)}
        onOpenChange={(open) => {
          if (!open) {
            setDeletingGym(null);
            setDeleteConfirmName("");
            setDeleteError(null);
          }
        }}
        title={deletingGym ? `Permanently Remove ${deletingGym.name}` : "Remove Gym"}
        description="This action cannot be undone. All branches, members, subscriptions, employees, attendance logs, expenses, and transactions for this gym will be deleted from the database."
        maxWidth="sm"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!deletingGym) return;
            if (deleteConfirmName.trim() !== deletingGym.name.trim()) {
              setDeleteError(`Type "${deletingGym.name}" exactly to confirm.`);
              return;
            }
            setDeleteError(null);
            deleteGymMutation.mutate(deletingGym.id);
          }}
          noValidate
          className="space-y-4"
        >
          <FormErrorBanner message={deleteError ?? undefined} />

          {deletingGym ? (
            <div className="rounded-md border border-error/30 bg-error-container px-3 py-2.5 text-[12px] text-on-error-container tabular-nums">
              Removing <strong>{deletingGym.name}</strong> will wipe{" "}
              {deletingGym.counts.branches} branch(es), {deletingGym.counts.members}{" "}
              member(s), and {deletingGym.counts.transactions} transaction(s).
            </div>
          ) : null}

          <FormField
            label={
              deletingGym
                ? `Type "${deletingGym.name}" to confirm permanent deletion`
                : "Confirm Gym Name"
            }
            htmlFor="admin-delete-gym-confirm"
          >
            <Input
              id="admin-delete-gym-confirm"
              value={deleteConfirmName}
              onChange={(e) => {
                setDeleteConfirmName(e.target.value);
                if (deleteError) setDeleteError(null);
              }}
              placeholder={deletingGym?.name ?? "Gym name"}
            />
          </FormField>

          <div className="flex items-center justify-end gap-2 border-t border-outline-variant pt-3">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setDeletingGym(null)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="danger"
              loading={deleteGymMutation.isPending}
              disabled={
                !deletingGym ||
                deleteConfirmName.trim() !== deletingGym.name.trim()
              }
            >
              Delete Gym Permanently
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
