import type { Resend } from 'resend';

let resendClient: Resend | null = null;
let resendInitPromise: Promise<void> | null = null;

function initResend(): Promise<void> {
  if (!process.env.RESEND_API_KEY) return Promise.resolve();
  if (resendInitPromise) return resendInitPromise;
  resendInitPromise = (async () => {
    try {
      const { Resend } = await import('resend');
      resendClient = new Resend(process.env.RESEND_API_KEY);
    } catch {
      console.warn('Failed to initialize Resend client.');
    }
  })();
  return resendInitPromise;
}

export async function sendEmail(to: string, subject: string, html: string, verificationReference?: string): Promise<boolean> {
  let reason = 'missing_api_key';
  let providerStatus: number | undefined;
  if (process.env.RESEND_API_KEY) {
    reason = 'client_unavailable';
    await initResend();
    if (resendClient) {
      try {
        const { error } = await resendClient.emails.send({
          from: process.env.EMAIL_FROM || 'NakulaGarage <onboarding@resend.dev>',
          to,
          subject,
          html,
        });
        if (!error) {
          if (verificationReference) console.info('Verification email accepted by Resend.', { reference: verificationReference });
          return true;
        }
        reason = /^[a-z_]{1,48}$/.test(error.name) ? error.name : 'provider_rejected';
        providerStatus = Number.isInteger(error.statusCode) ? error.statusCode ?? undefined : undefined;
      } catch {
        reason = 'transport_failed';
      }
    }
  }
  if (verificationReference) {
    console.error('Verification email rejected.', { reference: verificationReference, reason, providerStatus });
  } else {
    console.error('Email was not accepted by the configured provider.');
  }
  return false;
}
