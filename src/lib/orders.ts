export const QRIS_MAX_IDR = 10_000_000;

export function formatPaymentDeadline(date: string | Date) {
  return new Intl.DateTimeFormat('id-ID', {
    dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Jakarta'
  }).format(new Date(date)) + ' WIB';
}

export function qrisLinkCutoff(paymentDueAt: string | Date) {
  // Other QRIS starts a separate 15-minute payment window when the code is issued.
  return new Date(Math.floor((+new Date(paymentDueAt) - 15 * 60_000) / 1000) * 1000);
}
