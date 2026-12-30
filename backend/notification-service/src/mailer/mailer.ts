import nodemailer from 'nodemailer';
import { config } from '../config/env';

let transporter: nodemailer.Transporter | null = null;

export function getTransporter(): nodemailer.Transporter {
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host:   config.smtp.host,
      port:   config.smtp.port,
      secure: config.smtp.port === 465,
      auth: {
        user: config.smtp.user,
        pass: config.smtp.pass,
      },
    });
  }
  return transporter;
}

export async function verifyMailer(): Promise<void> {
  try {
    await getTransporter().verify();
    console.log('[Mailer] SMTP connection verified');
  } catch (err) {
    // Non-fatal — service still starts, failed sends are caught per-email
    console.warn('[Mailer] SMTP verification failed:', (err as Error).message);
  }
}

export interface SendEmailOptions {
  to:      string;
  subject: string;
  html:    string;
}

export async function sendEmail(opts: SendEmailOptions): Promise<void> {
  const from = `"${config.email.fromName}" <${config.smtp.user}>`;
  await getTransporter().sendMail({ from, to: opts.to, subject: opts.subject, html: opts.html });
  console.log(`[Mailer] Sent "${opts.subject}" → ${opts.to}`);
}
