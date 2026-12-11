"use client";

import React, { useMemo, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/Button";
import { FormErrorBanner, FormField, Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { Select } from "@/components/ui/Select";
import { ApiError, apiFetch, formatMemberDigits } from "@/lib/client-api";
import { queryKeys, useInvalidateFitOpsCache } from "@/lib/queries";

export interface EditableMemberData {
  id: string;
  memberCode: string;
  name: string;
  phone: string;
  email: string | null;
  emergencyPhone?: string | null;
  gender: "MALE" | "FEMALE";
  assignedTrainer?: string | null;
  status: string;
  notes?: string | null;
  hasPortalAccount?: boolean;
}

const STATUS_OPTIONS = [
  { value: "ACTIVE", label: "Active" },
  { value: "EXPIRING_SOON", label: "Expiring Soon" },
  { value: "EXPIRED", label: "Expired" },
  { value: "SUSPENDED", label: "Suspended" },
  { value: "INACTIVE", label: "Inactive" },
];

function EditMemberForm({
  member,
  onClose,
  onSaved,
}: {
  member: EditableMemberData;
  onClose: () => void;
  onSaved?: () => void;
}) {
  const cache = useInvalidateFitOpsCache();

  const [name, setName] = useState(member.name);
  const [phone, setPhone] = useState(member.phone);
  const [email, setEmail] = useState(member.email ?? "");
  const [emergencyPhone, setEmergencyPhone] = useState(member.emergencyPhone ?? "");
  const [gender, setGender] = useState<"MALE" | "FEMALE">(member.gender);
  const [assignedTrainer, setAssignedTrainer] = useState(
    member.assignedTrainer ?? ""
  );
  const [status, setStatus] = useState(member.status);
  const [notes, setNotes] = useState(member.notes ?? "");
  const [validationError, setValidationError] = useState<string | null>(null);

  const trainersQuery = useQuery<{
    employees: Array<{ id: string; name: string; shiftAccess: string | null }>;
  }>({
    queryKey: queryKeys.trainers,
    queryFn: () => apiFetch("/api/employees?type=TRAINER&activeOnly=true"),
    retry: false,
  });

  const trainerOptions = useMemo(() => {
    const base = [{ value: "", label: "None / Self-Workout" }];
    const list = trainersQuery.data?.employees ?? [];
    for (const t of list) {
      base.push({
        value: t.name,
        label: t.shiftAccess ? `${t.name} (${t.shiftAccess})` : t.name,
      });
    }
    if (
      assignedTrainer &&
      !base.some((o) => o.value === assignedTrainer)
    ) {
      base.push({ value: assignedTrainer, label: assignedTrainer });
    }
    return base;
  }, [assignedTrainer, trainersQuery.data?.employees]);

  const updateMutation = useMutation({
    meta: {
      pendingTitle: "Updating Member...",
      pendingMessage: "Saving updated member contact and profile details.",
    },
    mutationFn: () =>
      apiFetch(`/api/members/${member.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          name: name.trim(),
          phone: phone.trim(),
          email: email.trim(),
          emergencyPhone: emergencyPhone.trim(),
          gender,
          assignedTrainer,
          status,
          notes: notes.trim(),
        }),
      }),
    onSuccess: () => {
      cache.invalidateMembers(member.id);
      onSaved?.();
      onClose();
    },
  });

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setValidationError(null);

    if (name.trim().length < 2) {
      setValidationError("Full name must be at least 2 characters.");
      return;
    }
    if (phone.trim().length < 7) {
      setValidationError("Enter a valid phone number.");
      return;
    }
    if (member.hasPortalAccount && !email.trim()) {
      setValidationError(
        "Email cannot be blank while Member Portal login is active."
      );
      return;
    }

    updateMutation.mutate();
  }

  const errorMessage =
    validationError ??
    (updateMutation.error instanceof ApiError
      ? updateMutation.error.message
      : updateMutation.error
        ? "Unable to update member details."
        : null);

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
      <FormErrorBanner message={errorMessage} />

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <FormField label="Full Name *" htmlFor="edit-m-name">
          <Input
            id="edit-m-name"
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </FormField>

        <FormField label="Phone Number *" htmlFor="edit-m-phone">
          <Input
            id="edit-m-phone"
            type="tel"
            required
            prefixSlot="+92"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            className="tabular-nums"
          />
        </FormField>

        <FormField
          label={
            member.hasPortalAccount
              ? "Email Address (Login Email) *"
              : "Email Address"
          }
          htmlFor="edit-m-email"
        >
          <Input
            id="edit-m-email"
            type="email"
            required={Boolean(member.hasPortalAccount)}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="member@email.com"
          />
        </FormField>

        <FormField label="Emergency Contact" htmlFor="edit-m-emerg">
          <Input
            id="edit-m-emerg"
            type="tel"
            prefixSlot="+92"
            value={emergencyPhone}
            onChange={(e) => setEmergencyPhone(e.target.value)}
            placeholder="321-7654321"
            className="tabular-nums"
          />
        </FormField>

        <FormField label="Shift / Gender" htmlFor="edit-m-gender">
          <Select
            id="edit-m-gender"
            value={gender}
            onValueChange={(v) => setGender(v as "MALE" | "FEMALE")}
            options={[
              { value: "MALE", label: "Male (Gents Shift)" },
              { value: "FEMALE", label: "Female (Ladies Shift)" },
            ]}
            searchable={false}
            className="w-full"
          />
        </FormField>

        <FormField label="Status" htmlFor="edit-m-status">
          <Select
            id="edit-m-status"
            value={status}
            onValueChange={setStatus}
            options={STATUS_OPTIONS}
            searchable={false}
            className="w-full"
          />
        </FormField>

        <FormField
          label="Assigned Floor Trainer"
          htmlFor="edit-m-trainer"
          className="sm:col-span-2"
        >
          <Select
            id="edit-m-trainer"
            value={assignedTrainer}
            onValueChange={setAssignedTrainer}
            options={trainerOptions}
            searchable={false}
            className="w-full"
          />
        </FormField>

        <FormField
          label="Notes"
          htmlFor="edit-m-notes"
          className="sm:col-span-2"
        >
          <textarea
            id="edit-m-notes"
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Optional member notes or medical/training reminders..."
            className="w-full rounded-md border border-outline-variant bg-surface px-3 py-2 text-[13px] text-on-surface placeholder:text-on-surface-variant/70 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
          />
        </FormField>
      </div>

      <div className="flex items-center justify-end gap-2 pt-3 border-t border-outline-variant">
        <Button type="button" variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button
          type="submit"
          variant="primary"
          loading={updateMutation.isPending}
        >
          Save Changes
        </Button>
      </div>
    </form>
  );
}

export function EditMemberModal({
  open,
  onOpenChange,
  member,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  member: EditableMemberData | null;
  onSaved?: () => void;
}) {
  return (
    <Modal
      open={open && Boolean(member)}
      onOpenChange={onOpenChange}
      title={
        member
          ? `Edit Member — ${member.name} (#${formatMemberDigits(member.memberCode)})`
          : "Edit Member"
      }
      description="Update member email, phone number, shift, trainer, status, and notes."
      maxWidth="lg"
    >
      {member ? (
        <EditMemberForm
          key={`${member.id}:${member.email ?? ""}:${member.phone}:${member.name}`}
          member={member}
          onClose={() => onOpenChange(false)}
          onSaved={onSaved}
        />
      ) : null}
    </Modal>
  );
}
