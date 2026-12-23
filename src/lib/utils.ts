import type { Language } from './i18n';

const LOCALE_BY_LANGUAGE: Record<Language, string> = {
  fr: 'fr-CI',
  en: 'en-US',
  ar: 'ar-EG',
};

export function formatCurrency(
  amount: number,
  currency: string = 'XOF',
  lang: Language = 'fr'
): string {
  const safeAmount = Number.isFinite(amount) ? amount : 0;
  const normalizedCurrency = (currency || 'XOF').trim().toUpperCase();
  const locale = LOCALE_BY_LANGUAGE[lang] ?? 'fr-CI';

  const isZeroDecimal = normalizedCurrency === 'XOF' || normalizedCurrency === 'XAF' || normalizedCurrency === 'JPY';

  try {
    return new Intl.NumberFormat(locale, {
      style: 'currency',
      currency: normalizedCurrency,
      minimumFractionDigits: isZeroDecimal ? 0 : 2,
      maximumFractionDigits: isZeroDecimal ? 0 : 2,
    }).format(safeAmount);
  } catch {
    const formattedNumber = new Intl.NumberFormat(locale, {
      minimumFractionDigits: isZeroDecimal ? 0 : 2,
      maximumFractionDigits: isZeroDecimal ? 0 : 2,
    }).format(safeAmount);

    return `${formattedNumber} ${normalizedCurrency}`.trim();
  }
}