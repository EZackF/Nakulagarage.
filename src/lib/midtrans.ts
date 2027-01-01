import { createHash, timingSafeEqual } from 'node:crypto';
import type { MidtransChannel, Order, PaymentLink } from '../types.js';
import { QRIS_MAX_IDR } from './orders.js';

export const NON_QRIS_MAX_IDR = 100_000_000;

export const MIDTRANS_SUPPORTED_CHANNELS: readonly MidtransChannel[] = [
  'other_qris',
  'bca_va',
  'bni_va',
  'bri_va',
  'echannel',
  'permata_va',
  'credit_card',
] as const;

const CHANNEL_LABELS: Record<MidtransChannel, string> = {
  other_qris: 'QRIS',
  bca_va: 'BCA Virtual Account',
  bni_va: 'BNI Virtual Account',
  bri_va: 'BRI Virtual Account',
  echannel: 'Mandiri Bill / VA',
  permata_va: 'Permata Virtual Account',
  credit_card: 'Kartu Kredit (Visa/Mastercard/JCB)',
};

export function isSupportedMidtransChannel(value: unknown): value is MidtransChannel {
  return typeof value === 'string' && (MIDTRANS_SUPPORTED_CHANNELS as readonly string[]).includes(value);
}

export function allowedMidtransChannels(): MidtransChannel[] {
  const raw = process.env.MIDTRANS_ENABLED_CHANNELS?.trim();
  if (!raw) return ['other_qris'];
  const parsed = raw
    .split(',')
    .map((part) => part.trim().toLowerCase())
    .filter((part): part is MidtransChannel => isSupportedMidtransChannel(part));
  const unique = Array.from(new Set(parsed));
  return unique.length > 0 ? unique : ['other_qris'];
}

export function channelMaxAmount(channel: MidtransChannel): number {
  return channel === 'other_qris' ? QRIS_MAX_IDR : NON_QRIS_MAX_IDR;
}

export function maxCheckoutTotalForChannels(channels: readonly MidtransChannel[]): number {
  return channels.some((c) => c !== 'other_qris') ? NON_QRIS_MAX_IDR : QRIS_MAX_IDR;
}

export function midtransChannelLabel(channel: MidtransChannel): string {
  return CHANNEL_LABELS[channel] ?? 'QRIS';
}

export function orderPaymentMethodForChannel(channel: MidtransChannel): 'QRIS' | 'Virtual Account' | 'Credit Card' {
  if (channel === 'other_qris') return 'QRIS';
  if (channel === 'credit_card') return 'Credit Card';
  return 'Virtual Account';
}

export function matchesWebhookPaymentType(channel: MidtransChannel, paymentType: unknown): boolean {
  if (typeof paymentType !== 'string') return false;
  const normalized = paymentType.trim().toLowerCase();
  if (channel === 'other_qris') return normalized === 'qris';
  if (channel === 'credit_card') return normalized === 'credit_card';
  if (channel === 'echannel') return normalized === 'echannel';
  return normalized === 'bank_transfer';
}

export function matchesPurchasePaymentMethod(channel: MidtransChannel, paymentMethod: unknown): boolean {
  if (typeof paymentMethod !== 'string') return false;
  const upper = paymentMethod.trim().toUpperCase();
  if (!upper) return false;
  if (channel === 'other_qris') return upper === 'QRIS';
  if (channel === 'credit_card') return upper === 'CREDIT_CARD' || upper === 'CREDIT CARD' || upper === 'CARD';
  if (channel === 'bca_va') return upper === 'BCA_VA' || upper === 'BCA' || upper === 'BANK_TRANSFER';
  if (channel === 'bni_va') return upper === 'BNI_VA' || upper === 'BNI' || upper === 'BANK_TRANSFER';
  if (channel === 'bri_va') return upper === 'BRI_VA' || upper === 'BRI' || upper === 'BANK_TRANSFER';
  if (channel === 'permata_va') return upper === 'PERMATA_VA' || upper === 'PERMATA' || upper === 'BANK_TRANSFER';
  if (channel === 'echannel') return upper === 'ECHANNEL' || upper === 'MANDIRI_BILL' || upper === 'MANDIRI';
  return false;
}

export function midtransConfig() {
  const hosted = process.env.NODE_ENV === 'production' || !!process.env.VERCEL;
  const mode = process.env.MIDTRANS_ENV ?? (hosted ? '' : 'sandbox');
  if (mode === 'sandbox' && (!hosted || process.env.VERCEL_ENV === 'preview')) {
    const key = process.env.MIDTRANS_SANDBOX_SERVER_KEY?.trim();
    const signatureKey = process.env.MIDTRANS_SANDBOX_SIGNATURE_KEY?.trim() || key;
    if (key && signatureKey && /^SB-Mid-server-\S+$/.test(key)) {
      return { mode, key, signatureKey, endpoint: 'https://api.sandbox.midtrans.com/v1/payment-links', origin: 'https://app.sandbox.midtrans.com' } as const;
    }
  }
  if (mode === 'production' && hosted && (!process.env.VERCEL || process.env.VERCEL_ENV === 'production')) {
    const key = process.env.MIDTRANS_PRODUCTION_SERVER_KEY?.trim();
    const signatureKey = process.env.MIDTRANS_PRODUCTION_SIGNATURE_KEY?.trim();
    if (key && signatureKey && /^Mid-server-\S+$/.test(key)) {
      return { mode, key, signatureKey, endpoint: 'https://api.midtrans.com/v1/payment-links', origin: 'https://app.midtrans.com' } as const;
    }
  }
  return null;
}

type Config = NonNullable<ReturnType<typeof midtransConfig>>;

export function readPaymentDetails(raw: string | null): Order['paymentDetails'] {
  const { midtransSandbox, ...details } = JSON.parse(raw ?? '{}') ?? {};
  if (midtransSandbox && !details.midtrans) {
    details.midtrans = { ...midtransSandbox, environment: 'sandbox' };
  }
  return details;
}

export function signedNotification(body: Record<string, unknown>, key: string) {
  const { order_id, status_code, gross_amount, signature_key } = body;
  if (typeof order_id !== 'string' || !/^[a-zA-Z0-9_-]{1,100}$/.test(order_id)
    || typeof status_code !== 'string' || !/^\d{3}$/.test(status_code)
    || typeof gross_amount !== 'string' || !/^\d+(?:\.00)?$/.test(gross_amount)
    || typeof signature_key !== 'string' || !/^[a-f0-9]{128}$/i.test(signature_key)) return false;
  const expected = createHash('sha512').update(order_id + status_code + gross_amount + key).digest();
  return timingSafeEqual(expected, Buffer.from(signature_key, 'hex'));
}

const headers = ({ key }: Config) => ({
  Authorization: `Basic ${Buffer.from(`${key}:`).toString('base64')}`,
  Accept: 'application/json',
  'Content-Type': 'application/json',
});

interface Purchase {
  order_id: string;
  payment_status: string;
  payment_method: string;
  amount_value: number;
  amount_currency: string;
}

interface LinkDetails {
  gross_amount: number;
  usage: number;
  custom_field1?: string;
  expires_at: string;
  payment_link_url: string;
  purchases: Purchase[];
}

export async function getPaymentLink(link: PaymentLink, config: Config): Promise<LinkDetails | null> {
  if (config.mode !== link.environment || !allowedMidtransChannels().includes(link.channel)) {
    throw new Error('Unexpected payment environment');
  }
  const response = await fetch(`${config.endpoint}/${encodeURIComponent(link.id)}`, {
    headers: headers(config), signal: AbortSignal.timeout(5_000), redirect: 'error',
  });
  if (response.status === 404 && !link.url) return null;
  if (!response.ok) throw new Error(`Midtrans detail returned ${response.status}`);
  const detail = await response.json();
  if (detail.order_id !== link.id || detail.payment_link_type !== 'FIXED_AMOUNT'
    || detail.enabled_payments?.length !== 1 || detail.enabled_payments[0] !== link.channel
    || detail.usage_limit !== 1 || detail.currency !== 'IDR' || !Array.isArray(detail.purchases)
    || !Number.isFinite(Date.parse(detail.expires_at))) throw new Error('Unexpected Midtrans link');
  return detail;
}

export async function createPaymentLink(link: PaymentLink, total: number, orderId: string, config: Config) {
  if (link.environment !== config.mode || !allowedMidtransChannels().includes(link.channel)) {
    throw new Error('Unexpected payment environment');
  }
  const deadline = Date.parse(link.expiresAt);
  const duration = Math.ceil((deadline - Date.now()) / 60_000);
  if (duration < 1) throw new Error('Payment deadline passed');
  // Midtrans uses whole minutes. Anchor the start so retries never extend the deadline.
  const start = new Date(deadline - duration * 60_000 + 7 * 3_600_000);
  const startTime = start.toISOString().slice(0, 19).replace('T', ' ') + ' +0700';
  const result = await fetch(config.endpoint, {
    method: 'POST', headers: headers(config), signal: AbortSignal.timeout(8_000), redirect: 'error',
    body: JSON.stringify({
      transaction_details: { order_id: link.id, payment_link_id: link.id, gross_amount: total },
      title: `Nakula Garage ${orderId}`.slice(0, 40),
      custom_field1: orderId,
      usage_limit: 1,
      enabled_payments: [link.channel],
      expiry: { start_time: startTime, duration, unit: 'minutes' },
    }),
  });

  let paymentUrl: string;
  if (result.ok) {
    const created = await result.json();
    if (created.order_id !== link.id) throw new Error('Unexpected Midtrans order');
    paymentUrl = created.payment_url;
  } else if (result.status === 400 || result.status === 409) {
    const existing = await getPaymentLink(link, config);
    if (!existing || existing.gross_amount !== total || existing.custom_field1 !== orderId
      || Date.parse(existing.expires_at) !== deadline) {
      throw new Error('Unexpected Midtrans payment details');
    }
    paymentUrl = existing.payment_link_url;
  } else {
    throw new Error(`Midtrans returned ${result.status}`);
  }

  if (!validPaymentUrl(paymentUrl, config.origin)) throw new Error('Unexpected Midtrans payment URL');
  return paymentUrl;
}

function validPaymentUrl(value: string, origin: string) {
  try {
    const url = new URL(value);
    return url.origin === origin && !url.username && !url.password
      && /^\/payment-links\/[a-z0-9-]+$/i.test(url.pathname);
  } catch {
    return false;
  }
}

export function visiblePaymentDetails(raw: string | null, pending: boolean) {
  const details = readPaymentDetails(raw);
  const link = details.midtrans;
  if (!link?.url) return details;
  const config = midtransConfig();
  if (!pending || !config || link.environment !== config.mode || !allowedMidtransChannels().includes(link.channel)
    || !validPaymentUrl(link.url, config.origin)) delete link.url;
  return details;
}
