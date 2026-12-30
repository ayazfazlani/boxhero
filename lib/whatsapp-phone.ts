export const whatsappCountryCodes = [
  ["US / Canada", "+1"],
  ["United Kingdom", "+44"],
  ["Pakistan", "+92"],
  ["India", "+91"],
  ["United Arab Emirates", "+971"],
  ["Saudi Arabia", "+966"],
  ["Qatar", "+974"],
  ["Kuwait", "+965"],
  ["Bahrain", "+973"],
  ["Oman", "+968"],
  ["Bangladesh", "+880"],
  ["Sri Lanka", "+94"],
  ["Australia", "+61"],
  ["New Zealand", "+64"],
  ["Singapore", "+65"],
  ["Malaysia", "+60"],
  ["Indonesia", "+62"],
  ["Philippines", "+63"],
  ["Thailand", "+66"],
  ["Japan", "+81"],
  ["South Korea", "+82"],
  ["China", "+86"],
  ["Germany", "+49"],
  ["France", "+33"],
  ["Italy", "+39"],
  ["Spain", "+34"],
  ["Netherlands", "+31"],
  ["Switzerland", "+41"],
  ["Sweden", "+46"],
  ["Turkey", "+90"],
  ["Egypt", "+20"],
  ["South Africa", "+27"],
  ["Nigeria", "+234"],
  ["Kenya", "+254"],
  ["Brazil", "+55"],
  ["Mexico", "+52"],
] as const;

export type OptionalWhatsAppPhoneResult =
  | { ok: true; phone: string | null }
  | { ok: false; error: string };

export function normalizeOptionalWhatsAppPhone(
  countryCode: string,
  number: string
): OptionalWhatsAppPhoneResult {
  const trimmedNumber = number.trim();
  if (!trimmedNumber) return { ok: true, phone: null };
  if (!/^\+\d{1,4}$/.test(countryCode)) {
    return { ok: false, error: "Choose a WhatsApp country calling code." };
  }
  if (!/^[\d\s().-]+$/.test(trimmedNumber)) {
    return { ok: false, error: "Enter a valid WhatsApp number." };
  }
  const phone = `${countryCode}${trimmedNumber.replace(/\D/g, "")}`;
  if (!/^\+\d{8,15}$/.test(phone)) {
    return { ok: false, error: "WhatsApp number must contain 8–15 digits including the country calling code." };
  }
  return { ok: true, phone };
}

export function splitWhatsAppPhone(phone: string | null | undefined) {
  const digits = phone?.replace(/\D/g, "") ?? "";
  const matchingCode = [...whatsappCountryCodes]
    .map(([, code]) => code)
    .sort((left, right) => right.length - left.length)
    .find((code) => digits.startsWith(code.slice(1)));
  return matchingCode
    ? {
        whatsappCountryCode: matchingCode,
        whatsappNumber: digits.slice(matchingCode.length - 1),
      }
    : { whatsappCountryCode: "", whatsappNumber: digits };
}
