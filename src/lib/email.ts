import nodemailer from "nodemailer";

export interface WelcomeEmailInput {
  to: string;
  recipientName: string;
  gymName: string;
  branchName: string;
  temporaryPassword: string;
  roleLabel: "Member Portal" | "Staff Account" | "Employee Account";
}

export interface OtpEmailInput {
  to: string;
  recipientName?: string;
  otpCode: string;
  purpose: "REGISTER_VERIFY" | "PASSWORD_RESET";
}

export interface EmailDeliveryResult {
  sent: boolean;
  skipped?: boolean;
  transport: "resend" | "smtp" | "disabled";
  messageId?: string;
}

export function isEmailConfigured(): boolean {
  return Boolean(
    process.env.RESEND_API_KEY?.trim() || process.env.SMTP_HOST?.trim()
  );
}

export async function sendTransactionalEmail(input: {
  to: string;
  subject: string;
  text: string;
  html?: string;
}): Promise<EmailDeliveryResult> {
  const from = process.env.EMAIL_FROM?.trim() || "FitOps <noreply@fitops.pk>";
  const resendApiKey = process.env.RESEND_API_KEY?.trim();

  if (resendApiKey) {
    try {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${resendApiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from,
          to: [input.to],
          subject: input.subject,
          text: input.text,
          ...(input.html ? { html: input.html } : {}),
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as { id?: string };
        return { sent: true, transport: "resend", messageId: data.id };
      }
      const errText = await res.text().catch(() => "");
      console.warn("[FitOps Email] Resend returned non-OK status:", res.status, errText);
    } catch (err) {
      console.warn("[FitOps Email] Resend request failed:", err);
    }
  }

  const smtpHost = process.env.SMTP_HOST?.trim();
  if (smtpHost) {
    try {
      const transporter = nodemailer.createTransport({
        host: smtpHost,
        port: Number(process.env.SMTP_PORT ?? "587"),
        secure: process.env.SMTP_SECURE === "true",
        auth:
          process.env.SMTP_USER && process.env.SMTP_PASS
            ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
            : undefined,
      });

      const info = await transporter.sendMail({
        from,
        to: input.to,
        subject: input.subject,
        text: input.text,
        ...(input.html ? { html: input.html } : {}),
      });

      return { sent: true, transport: "smtp", messageId: info.messageId };
    } catch (err) {
      console.warn("[FitOps Email] SMTP send failed:", err);
    }
  }

  return { sent: false, skipped: true, transport: "disabled" };
}

export async function sendWelcomeEmail(
  input: WelcomeEmailInput
): Promise<EmailDeliveryResult> {
  const subject = `${input.gymName} — Your ${input.roleLabel} Login Credentials`;
  const text = [
    `Assalam-o-Alaikum ${input.recipientName},`,
    "",
    `Your ${input.roleLabel} for ${input.gymName} (${input.branchName}) is ready.`,
    `Login Email: ${input.to}`,
    `Temporary Password: ${input.temporaryPassword}`,
    "",
    "For security, you will be required to set a new password upon your first login.",
    "",
    `— ${input.gymName} Front Desk`,
  ].join("\n");

  return sendTransactionalEmail({
    to: input.to,
    subject,
    text,
  });
}

export async function sendOtpEmail(
  input: OtpEmailInput
): Promise<EmailDeliveryResult> {
  const isRegister = input.purpose === "REGISTER_VERIFY";
  const subject = isRegister
    ? "FitOps — Verify Your Gym Account Email"
    : "FitOps — Password Reset Verification Code";

  const greeting = input.recipientName
    ? `Assalam-o-Alaikum ${input.recipientName},`
    : "Assalam-o-Alaikum,";

  const text = [
    greeting,
    "",
    isRegister
      ? "Use the 6-digit verification code below to verify your FitOps account:"
      : "Use the 6-digit verification code below to reset your FitOps password:",
    "",
    `Verification Code: ${input.otpCode}`,
    "",
    "This code expires in 15 minutes. If you did not request this, you can safely ignore this message.",
    "",
    "— FitOps Support",
  ].join("\n");

  return sendTransactionalEmail({
    to: input.to,
    subject,
    text,
  });
}

export async function sendWorkspaceLinkedEmail(input: {
  to: string;
  recipientName: string;
  gymName: string;
  branchName: string;
  roleLabel: "Member Portal" | "Employee Account";
}): Promise<EmailDeliveryResult> {
  const subject = `${input.gymName} — Added to Your FitOps Account`;
  const text = [
    `Assalam-o-Alaikum ${input.recipientName},`,
    "",
    `Your ${input.roleLabel} for ${input.gymName} (${input.branchName}) has been linked to your existing FitOps account.`,
    `Sign in with your email (${input.to}) and existing password, then select ${input.gymName} from the gym switcher.`,
    "",
    `— ${input.gymName} Front Desk`,
  ].join("\n");

  return sendTransactionalEmail({
    to: input.to,
    subject,
    text,
  });
}
