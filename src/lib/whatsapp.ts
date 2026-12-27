/** Where project requests are sent: country code first, digits only. */
export const WHATSAPP_NUMBER = "963991423345";

/** Opens a chat with the message already written; the sender still presses send. */
export function whatsappUrl(text: string, number: string = WHATSAPP_NUMBER): string {
  return `https://wa.me/${number}${text && `?text=${encodeURIComponent(text)}`}`;
}
