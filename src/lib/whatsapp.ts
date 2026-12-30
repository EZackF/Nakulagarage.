export const WHATSAPP_NUMBER = '6282112770776';
export const WHATSAPP_DISPLAY = '0821-1277-0776';

export function whatsappLink(message: string) {
  return `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`;
}
