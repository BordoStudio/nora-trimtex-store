import { config } from "./config.js";

type EmailMessage = { to: string; subject: string; text: string; html?: string; replyTo?: string };
type Notification = Omit<EmailMessage, "to">;
/** The Worker's Email Sending binding. */
export type Mailer = { send(message: EmailMessage & { from: { email: string; name: string } }): Promise<unknown> };

export async function sendEmail(message: EmailMessage) {
  if (!config.EMAIL) throw new Error("Email Sending is not connected to this Worker");
  await config.EMAIL.send({ from: { email: config.NOTIFICATION_FROM_EMAIL, name: "Nora TrimTex" }, ...message });
  return true;
}

/** False when letters to customers are switched off. */
export const sendCustomerEmail = async (message: EmailMessage) => config.CUSTOMER_EMAIL && sendEmail(message);

export async function sendOwnerNotification(notification: Notification) {
  const recipients = [...new Set([config.NOTIFICATION_TO_EMAIL, config.NOTIFICATION_COPY_TO_EMAIL].filter(Boolean))];
  const results = await Promise.allSettled(recipients.map((to) => sendEmail({ ...notification, to })));
  const failed = results.find((result) => result.status === "rejected");
  if (failed?.status === "rejected") throw failed.reason;
  return true;
}
