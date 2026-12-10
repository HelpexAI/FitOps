"use client";

import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Icon } from "@/components/ui/Icon";
import { FormErrorBanner, FormField, Input } from "@/components/ui/Input";
import { CardListSkeleton } from "@/components/ui/Skeleton";
import { StatusPill } from "@/components/ui/StatusPill";
import { apiFetch, ApiError, formatDateTime } from "@/lib/client-api";

type AdminSettingsResponse = {
  admin: {
    id: string;
    username: string;
    name: string;
    lastLoginAt: string | null;
  };
  platform: {
    id: string;
    platformName: string;
    allowNewRegistrations: boolean;
    defaultRegFee: number;
    supportWhatsApp: string | null;
    updatedAt: string;
  };
  emailConfigured: boolean;
};

type PlatformErrors = {
  platformName?: string;
  defaultRegFee?: string;
  form?: string;
};

type AccountErrors = {
  name?: string;
  username?: string;
  currentPassword?: string;
  newPassword?: string;
  confirmPassword?: string;
  form?: string;
};

function PlatformDefaultsForm({
  platform,
  emailConfigured,
}: {
  platform: AdminSettingsResponse["platform"];
  emailConfigured: boolean;
}) {
  const queryClient = useQueryClient();
  const [platformName, setPlatformName] = useState(platform.platformName);
  const [allowNewRegistrations, setAllowNewRegistrations] = useState(
    platform.allowNewRegistrations
  );
  const [defaultRegFee, setDefaultRegFee] = useState(
    String(platform.defaultRegFee)
  );
  const [supportWhatsApp, setSupportWhatsApp] = useState(
    platform.supportWhatsApp ?? ""
  );
  const [platformErrors, setPlatformErrors] = useState<PlatformErrors>({});
  const [platformSavedMsg, setPlatformSavedMsg] = useState<string | null>(null);

  const updatePlatformMutation = useMutation({
    meta: {
      pendingTitle: "Saving Defaults...",
      pendingMessage: "Updating platform registration defaults.",
    },
    mutationFn: (payload: {
      section: "platform";
      platformName: string;
      allowNewRegistrations: boolean;
      defaultRegFee: number;
      supportWhatsApp: string | null;
    }) =>
      apiFetch<{ platform: AdminSettingsResponse["platform"] }>(
        "/api/admin/settings",
        {
          method: "PATCH",
          body: JSON.stringify(payload),
        }
      ),
    onSuccess: (res) => {
      queryClient.setQueryData<AdminSettingsResponse>(
        ["admin", "settings"],
        (prev) => (prev ? { ...prev, platform: res.platform } : prev)
      );
      setPlatformErrors({});
      setPlatformSavedMsg("Platform settings saved.");
    },
    onError: (err) => {
      const msg =
        err instanceof ApiError || err instanceof Error
          ? err.message
          : "Unable to save platform settings.";
      setPlatformErrors({ form: msg });
      setPlatformSavedMsg(null);
    },
  });

  function handleSavePlatform(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setPlatformSavedMsg(null);

    const nextErrors: PlatformErrors = {};
    const trimmedName = platformName.trim();
    const parsedFee = Number(defaultRegFee);

    if (trimmedName.length < 2) {
      nextErrors.platformName = "Platform name must be at least 2 characters.";
    }
    if (!Number.isFinite(parsedFee) || parsedFee < 0) {
      nextErrors.defaultRegFee = "Enter a valid non-negative fee.";
    }

    if (Object.keys(nextErrors).length > 0) {
      nextErrors.form = "Please check the highlighted platform fields.";
      setPlatformErrors(nextErrors);
      return;
    }

    setPlatformErrors({});
    updatePlatformMutation.mutate({
      section: "platform",
      platformName: trimmedName,
      allowNewRegistrations,
      defaultRegFee: Math.round(parsedFee),
      supportWhatsApp: supportWhatsApp.trim() ? supportWhatsApp.trim() : null,
    });
  }

  return (
    <Card>
      <div className="mb-4 flex items-start justify-between gap-3 border-b border-outline-variant pb-3">
        <div>
          <h2 className="text-[15px] font-semibold text-on-surface">
            Platform Defaults
          </h2>
          <p className="text-[12px] text-on-surface-variant">
            Controls applied to new gym signups across FitOps.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant">
            Email OTP
          </span>
          {emailConfigured ? (
            <StatusPill variant="success">Configured</StatusPill>
          ) : (
            <StatusPill variant="neutral">Skipped (No Env)</StatusPill>
          )}
        </div>
      </div>

      <form onSubmit={handleSavePlatform} noValidate className="space-y-4">
        <FormErrorBanner message={platformErrors.form} />

        {platformSavedMsg ? (
          <div className="rounded-md border border-success/40 bg-success-container px-3 py-2 text-[13px] text-on-success-container">
            {platformSavedMsg}
          </div>
        ) : null}

        <FormField
          label="Platform Name"
          htmlFor="admin-platform-name"
          error={platformErrors.platformName}
        >
          <Input
            id="admin-platform-name"
            value={platformName}
            onChange={(e) => setPlatformName(e.target.value)}
            invalid={Boolean(platformErrors.platformName)}
            placeholder="FitOps"
          />
        </FormField>

        <FormField
          label="Default One-Time Registration Fee"
          htmlFor="admin-default-reg-fee"
          hint="Applied when new gyms register before customizing their branch fee."
          error={platformErrors.defaultRegFee}
        >
          <Input
            id="admin-default-reg-fee"
            type="number"
            min={0}
            prefixSlot="Rs."
            value={defaultRegFee}
            onChange={(e) => setDefaultRegFee(e.target.value)}
            invalid={Boolean(platformErrors.defaultRegFee)}
          />
        </FormField>

        <FormField
          label="Support WhatsApp"
          htmlFor="admin-support-whatsapp"
          hint="Optional contact number for tenant support."
        >
          <Input
            id="admin-support-whatsapp"
            prefixSlot="+92"
            value={supportWhatsApp}
            onChange={(e) => setSupportWhatsApp(e.target.value)}
            placeholder="300 0000000"
          />
        </FormField>

        <label className="flex items-start gap-2.5 rounded-md border border-outline-variant bg-surface-subtle px-3 py-2.5">
          <input
            type="checkbox"
            checked={allowNewRegistrations}
            onChange={(e) => setAllowNewRegistrations(e.target.checked)}
            className="mt-0.5 h-4 w-4 accent-primary"
          />
          <div>
            <div className="text-[13px] font-medium text-on-surface">
              Allow New Gym Registrations
            </div>
            <div className="text-[12px] text-on-surface-variant">
              When disabled, /register rejects new gym account creation.
            </div>
          </div>
        </label>

        <div className="flex items-center justify-between gap-3 border-t border-outline-variant pt-3">
          <span className="text-[12px] text-on-surface-variant">
            Updated {formatDateTime(platform.updatedAt)}
          </span>
          <Button
            type="submit"
            variant="primary"
            loading={updatePlatformMutation.isPending}
          >
            <Icon name="check" className="h-4 w-4" />
            Save Defaults
          </Button>
        </div>
      </form>
    </Card>
  );
}

function SuperAdminAccountForm({
  admin,
}: {
  admin: AdminSettingsResponse["admin"];
}) {
  const queryClient = useQueryClient();
  const [adminName, setAdminName] = useState(admin.name);
  const [adminUsername, setAdminUsername] = useState(admin.username);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [accountErrors, setAccountErrors] = useState<AccountErrors>({});
  const [accountSavedMsg, setAccountSavedMsg] = useState<string | null>(null);

  const updateAccountMutation = useMutation({
    meta: {
      pendingTitle: "Updating Account...",
      pendingMessage: "Saving Super Admin credentials.",
    },
    mutationFn: (payload: {
      section: "account";
      name: string;
      username: string;
      currentPassword?: string;
      newPassword?: string;
    }) =>
      apiFetch<{ admin: AdminSettingsResponse["admin"] }>(
        "/api/admin/settings",
        {
          method: "PATCH",
          body: JSON.stringify(payload),
        }
      ),
    onSuccess: (res) => {
      queryClient.setQueryData<AdminSettingsResponse>(
        ["admin", "settings"],
        (prev) => (prev ? { ...prev, admin: res.admin } : prev)
      );
      queryClient.setQueryData(["admin", "me"], { admin: res.admin });
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setAccountErrors({});
      setAccountSavedMsg("Super Admin account updated.");
    },
    onError: (err) => {
      const msg =
        err instanceof ApiError || err instanceof Error
          ? err.message
          : "Unable to update Super Admin account.";
      setAccountErrors({ form: msg });
      setAccountSavedMsg(null);
    },
  });

  function handleSaveAccount(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setAccountSavedMsg(null);

    const nextErrors: AccountErrors = {};
    const trimmedName = adminName.trim();
    const trimmedUsername = adminUsername.trim().toLowerCase();

    if (trimmedName.length < 2) {
      nextErrors.name = "Display name must be at least 2 characters.";
    }
    if (trimmedUsername.length < 3 || !/^[a-z0-9_.-]+$/.test(trimmedUsername)) {
      nextErrors.username =
        "Username must be at least 3 characters (letters, numbers, ., _, -).";
    }

    if (newPassword || currentPassword || confirmPassword) {
      if (!currentPassword) {
        nextErrors.currentPassword = "Enter your current password to change it.";
      }
      if (newPassword.length < 6) {
        nextErrors.newPassword = "New password must be at least 6 characters.";
      }
      if (newPassword !== confirmPassword) {
        nextErrors.confirmPassword = "Passwords do not match.";
      }
    }

    if (Object.keys(nextErrors).length > 0) {
      nextErrors.form = "Please review the highlighted account fields.";
      setAccountErrors(nextErrors);
      return;
    }

    setAccountErrors({});
    updateAccountMutation.mutate({
      section: "account",
      name: trimmedName,
      username: trimmedUsername,
      ...(newPassword ? { currentPassword, newPassword } : {}),
    });
  }

  return (
    <Card>
      <div className="mb-4 flex items-start justify-between gap-3 border-b border-outline-variant pb-3">
        <div>
          <h2 className="text-[15px] font-semibold text-on-surface">
            Super Admin Account
          </h2>
          <p className="text-[12px] text-on-surface-variant">
            Update your administrator username, display name, or password.
          </p>
        </div>
        {admin.lastLoginAt ? (
          <span className="text-[12px] text-on-surface-variant">
            Last login {formatDateTime(admin.lastLoginAt)}
          </span>
        ) : null}
      </div>

      <form onSubmit={handleSaveAccount} noValidate className="space-y-4">
        <FormErrorBanner message={accountErrors.form} />

        {accountSavedMsg ? (
          <div className="rounded-md border border-success/40 bg-success-container px-3 py-2 text-[13px] text-on-success-container">
            {accountSavedMsg}
          </div>
        ) : null}

        <FormField
          label="Display Name"
          htmlFor="admin-account-name"
          error={accountErrors.name}
        >
          <Input
            id="admin-account-name"
            value={adminName}
            onChange={(e) => setAdminName(e.target.value)}
            invalid={Boolean(accountErrors.name)}
            placeholder="Platform Administrator"
          />
        </FormField>

        <FormField
          label="Username"
          htmlFor="admin-account-username"
          error={accountErrors.username}
        >
          <Input
            id="admin-account-username"
            value={adminUsername}
            onChange={(e) => setAdminUsername(e.target.value)}
            invalid={Boolean(accountErrors.username)}
            placeholder="admin"
          />
        </FormField>

        <div className="border-t border-outline-variant pt-3">
          <p className="mb-3 text-[12px] font-semibold uppercase tracking-wider text-on-surface-variant">
            Change Password (Optional)
          </p>

          <div className="space-y-3">
            <FormField
              label="Current Password"
              htmlFor="admin-current-password"
              error={accountErrors.currentPassword}
            >
              <Input
                id="admin-current-password"
                type="password"
                autoComplete="current-password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                invalid={Boolean(accountErrors.currentPassword)}
                placeholder="Enter current password"
              />
            </FormField>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <FormField
                label="New Password"
                htmlFor="admin-new-password"
                error={accountErrors.newPassword}
              >
                <Input
                  id="admin-new-password"
                  type="password"
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  invalid={Boolean(accountErrors.newPassword)}
                  placeholder="Min 6 characters"
                />
              </FormField>

              <FormField
                label="Confirm New Password"
                htmlFor="admin-confirm-password"
                error={accountErrors.confirmPassword}
              >
                <Input
                  id="admin-confirm-password"
                  type="password"
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  invalid={Boolean(accountErrors.confirmPassword)}
                  placeholder="Repeat new password"
                />
              </FormField>
            </div>
          </div>
        </div>

        <div className="flex justify-end border-t border-outline-variant pt-3">
          <Button
            type="submit"
            variant="primary"
            loading={updateAccountMutation.isPending}
          >
            <Icon name="shield" className="h-4 w-4" />
            Update Account
          </Button>
        </div>
      </form>
    </Card>
  );
}

export default function SuperAdminSettingsPage() {
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["admin", "settings"],
    queryFn: () => apiFetch<AdminSettingsResponse>("/api/admin/settings"),
  });

  if (isLoading) {
    return (
      <div className="space-y-5">
        <div>
          <h1 className="text-[20px] font-bold tracking-tight text-on-surface">
            Platform Settings
          </h1>
          <p className="mt-0.5 text-[13px] text-on-surface-variant">
            Configure global registration defaults and Super Admin credentials.
          </p>
        </div>
        <CardListSkeleton rows={2} />
      </div>
    );
  }

  if (isError || !data) {
    return (
      <Card className="border-error/40 bg-error-container">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="text-[13px] text-on-error-container">
            {error instanceof Error ? error.message : "Failed to load admin settings."}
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
    );
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-[20px] font-bold tracking-tight text-on-surface">
          Platform Settings
        </h1>
        <p className="mt-0.5 text-[13px] text-on-surface-variant">
          Manage platform-wide registration policies, default gym fees, and your Super Admin login.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        <PlatformDefaultsForm
          key={data.platform.updatedAt}
          platform={data.platform}
          emailConfigured={data.emailConfigured}
        />
        <SuperAdminAccountForm
          key={`${data.admin.id}:${data.admin.username}:${data.admin.name}`}
          admin={data.admin}
        />
      </div>
    </div>
  );
}
