import { Resend } from "resend";
import { ministryName } from "@kcom/brand";

type Recipient = { email: string; name: string };

export type ContactAlert = {
  topic: string;
  name: string;
  email: string;
  message: string;
};

/** Delivers the site's transactional email. */
export type Mailer = {
  /** Reset link for a user who already has a password. */
  sendPasswordReset(to: Recipient, url: string): Promise<void>;
  /** Link for a user invited by an admin, who sets a first password with it. */
  sendInvite(to: Recipient, url: string): Promise<void>;
  /** Asks a new subscriber to confirm their address. */
  sendSubscriberConfirmation(email: string, confirmUrl: string): Promise<void>;
  /** Tells the team a contact message arrived. Does nothing without a notification address. */
  sendContactAlert(message: ContactAlert): Promise<void>;
  /** Tells the partnerships team a partner signed up. Does nothing without a notification address. */
  sendPartnershipAlert(message: PartnershipAlert): Promise<void>;
};

export type PartnershipAlert = { name: string; email: string; partnerTypes: string[] };

/** Drops the message: links are bearer tokens and must not land in logs. */
export const noopMailer: Mailer = {
  async sendPasswordReset() {
    console.warn("password reset requested but no mailer is configured");
  },
  async sendInvite() {
    console.warn("invite requested but no mailer is configured");
  },
  async sendSubscriberConfirmation() {
    console.warn("subscriber confirmation requested but no mailer is configured");
  },
  async sendContactAlert() {
    console.warn("contact message received but no mailer is configured");
  },
  async sendPartnershipAlert() {
    console.warn("partnership request received but no mailer is configured");
  },
};

const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`);

export type ResendMailerOptions = {
  apiKey: string;
  /** Sender address; its domain must be verified in Resend. */
  from: string;
  /** Where contact message alerts go. Unset disables them. */
  contactNotificationEmail?: string;
  /** Where partnership request alerts go. Unset disables them. */
  partnershipNotificationEmail?: string;
};

export function createResendMailer({
  apiKey,
  from,
  contactNotificationEmail,
  partnershipNotificationEmail,
}: ResendMailerOptions): Mailer {
  const resend = new Resend(apiKey);
  async function send(msg: {
    to: string;
    subject: string;
    text: string;
    html: string;
    replyTo?: string;
  }) {
    const { error } = await resend.emails.send({ from, ...msg });
    if (error) throw new Error(`email send failed: ${error.message}`);
  }
  const linkEmail = (to: Recipient, url: string, subject: string, intro: string) => {
    const name = to.name.trim() || "there";
    return send({
      to: to.email,
      subject,
      text: `Hello ${name},\n\n${intro}\n\n${url}\n\nIf you did not expect this email, you can ignore it.`,
      html: `<p>Hello ${escapeHtml(name)},</p><p>${escapeHtml(intro)}</p><p><a href="${escapeHtml(url)}">${escapeHtml(url)}</a></p><p>If you did not expect this email, you can ignore it.</p>`,
    });
  };
  return {
    sendPasswordReset: (to, url) =>
      linkEmail(
        to,
        url,
        "Reset your password",
        "Use the link below to choose a new password. The link is valid for one hour.",
      ),
    sendInvite: (to, url) =>
      linkEmail(
        to,
        url,
        "You have been invited to the admin site",
        "You have been invited to the Kingdom Capstone admin site. Use the link below to set your password.",
      ),
    sendSubscriberConfirmation: (email, confirmUrl) =>
      send({
        to: email,
        subject: "Confirm your subscription",
        text: `Please confirm your subscription to ${ministryName}:\n\n${confirmUrl}\n\nThe link expires in 48 hours. If you did not sign up, ignore this email and nothing will happen.`,
        html: `<p>Please confirm your subscription to ${ministryName}:</p><p><a href="${escapeHtml(confirmUrl)}">Confirm my subscription</a></p><p>The link expires in 48 hours. If you did not sign up, ignore this email and nothing will happen.</p>`,
      }),
    async sendContactAlert(m) {
      if (!contactNotificationEmail) return;
      await send({
        to: contactNotificationEmail,
        replyTo: m.email,
        subject: `New contact message (${m.topic}) from ${m.name}`,
        text: `Topic: ${m.topic}\nFrom: ${m.name} <${m.email}>\n\n${m.message}`,
        html: `<p><strong>Topic:</strong> ${escapeHtml(m.topic)}<br><strong>From:</strong> ${escapeHtml(m.name)} &lt;${escapeHtml(m.email)}&gt;</p><p style="white-space:pre-wrap">${escapeHtml(m.message)}</p>`,
      });
    },
    async sendPartnershipAlert(m) {
      if (!partnershipNotificationEmail) return;
      const types = m.partnerTypes.join(", ");
      await send({
        to: partnershipNotificationEmail,
        replyTo: m.email,
        subject: `New partnership request from ${m.name}`,
        text: `From: ${m.name} <${m.email}>\nWould like to be: ${types}`,
        html: `<p><strong>From:</strong> ${escapeHtml(m.name)} &lt;${escapeHtml(m.email)}&gt;<br><strong>Would like to be:</strong> ${escapeHtml(types)}</p>`,
      });
    },
  };
}

/** Resend when RESEND_API_KEY is set, otherwise the no-op mailer (dev, tests). */
export function mailerFromEnv(env: NodeJS.ProcessEnv = process.env): Mailer {
  if (!env.RESEND_API_KEY) return noopMailer;
  if (!env.EMAIL_FROM)
    throw new Error("EMAIL_FROM must be set when RESEND_API_KEY is set (a verified Resend sender)");
  return createResendMailer({
    apiKey: env.RESEND_API_KEY,
    from: env.EMAIL_FROM,
    contactNotificationEmail: env.CONTACT_NOTIFICATION_EMAIL || undefined,
    partnershipNotificationEmail: env.PARTNERSHIP_NOTIFICATION_EMAIL || undefined,
  });
}
