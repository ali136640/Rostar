const PERSIAN_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'] as const;

/**
 * Convert all ASCII / Arabic-Indic digits inside a string or number to Persian digits.
 * Keeps decimal points, minus signs, currency words, and non-numeric text intact.
 */
export function toFa(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return '';
  const str = String(value);
  return str
    .replace(/[0-9]/g, (d) => PERSIAN_DIGITS[Number(d)])
    .replace(/[٠-٩]/g, (d) => PERSIAN_DIGITS[d.charCodeAt(0) - 0x0660]);
}

export function formatNumberFa(value: number | string | null | undefined): string {
  const num = typeof value === 'number' ? value : Number(String(value ?? '').replace(/,/g, ''));
  if (!Number.isFinite(num)) return toFa(value ?? '۰');
  return toFa(num.toLocaleString('fa-IR'));
}

export function formatPriceFa(amountToman: number | null | undefined, suffix = 'تومان'): string {
  const safe = Number.isFinite(Number(amountToman)) ? Math.round(Number(amountToman)) : 0;
  return `${toFa(safe.toLocaleString('fa-IR'))}${suffix ? ` ${suffix}` : ''}`;
}

export function formatPercentFa(percent: number | null | undefined): string {
  const safe = Number.isFinite(Number(percent)) ? Number(percent) : 0;
  return `${toFa(safe)}٪`;
}

export function formatWeightFa(weightKg: number | null | undefined, unit = 'کیلوگرم'): string {
  const safe = Number.isFinite(Number(weightKg)) ? Number(weightKg) : 0;
  return `${toFa(safe.toLocaleString('fa-IR'))} ${unit}`;
}

/**
 * Clean corrupted or mixed working hours strings (e.g. "۸:۰۰ الی ۰۰:.۱۶" or "8:00 تا 16:00.")
 * into clean Persian text with balanced HH:MM formatting.
 */
export function formatWorkingHoursFa(raw?: string | null): string {
  const source = String(raw || '').trim();
  if (!source) return 'شنبه تا پنجشنبه، ۰۸:۰۰ الی ۱۸:۰۰';

  // Convert Persian/Arabic digits temporarily to ASCII to repair bidi-corrupted times like 00:.16 or 16:.00
  const ascii = source
    .replace(/[۰-۹]/g, (d) => String(PERSIAN_DIGITS.indexOf(d as any)))
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    // Repair swapped minute/hour punctuation such as "00:.16" -> "16:00"
    .replace(/\b00\s*:\s*\.?\s*(\d{1,2})\b/g, '$1:00')
    // Repair stray dots right next to colons like "16:.00" or "8:.00"
    .replace(/(\d{1,2})\s*:\s*\.+\s*(\d{2})/g, '$1:$2')
    .replace(/(\d{1,2})\s*\.+\s*:\s*(\d{2})/g, '$1:$2')
    // Pad single digit hours e.g. "8:00" -> "08:00"
    .replace(/\b(\d):(\d{2})\b/g, '0$1:$2')
    // Trim trailing lone period after time
    .replace(/(\d{2}:\d{2})\s*\.+$/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();

  return toFa(ascii);
}

/**
 * Splits working hours text into tokens where HH:MM time expressions are marked as LTR
 * so colons never flip visually inside RTL paragraphs.
 */
export function splitWorkingHoursTokens(raw?: string | null): Array<{ text: string; isTime: boolean }> {
  const formatted = formatWorkingHoursFa(raw);
  const parts = formatted.split(/([۰-۹]{1,2}:[۰-۹]{2})/g);
  return parts
    .filter((p) => p.length > 0)
    .map((p) => ({
      text: p,
      isTime: /^[۰-۹]{1,2}:[۰-۹]{2}$/.test(p),
    }));
}

