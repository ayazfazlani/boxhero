export const supportWhatsAppPhone = "+923367057973";
export const supportWhatsAppDisplayPhone = "+92 336 705 7973";

export function supportWhatsAppUrl(message: string): string {
  const phoneDigits = supportWhatsAppPhone.replace(/\D/g, "");
  return `https://wa.me/${phoneDigits}?text=${encodeURIComponent(message)}`;
}
