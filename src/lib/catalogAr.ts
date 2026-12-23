import type { CategoryDto } from '../services/types';

/**
 * Libellés localisés (français par défaut pour DJOR-GBAYE + arabe en secours)
 * pour le catalogue dynamique renvoyé par /api/v1/catalog/categories et
 * /api/v1/catalog/products. Ne modifie jamais les prix (XOF), stocks ou identifiants.
 */

export const CATEGORY_NAME_BY_SLUG: Record<string, string> = {
  chaussettes: 'Chaussettes',
  't-shirts': 'T-shirts',
  tshirts: 'T-shirts',
  casquettes: 'Casquettes',
  accessoires: 'Accessoires',
  general: 'Général',
};

const CATEGORY_AR: Record<string, string> = {
  chaussettes: 'جوارب',
  't-shirts': 'تيشيرتات',
  tshirts: 'تيشيرتات',
  casquettes: 'قبعات',
  accessoires: 'إكسسوارات',
  general: 'عام',
  'général': 'عام',
};

const PRODUCT_AR: Array<{ pattern: RegExp; ar: string }> = [
  { pattern: /chaussettes?/i, ar: 'جوارب دجور غباي' },
  { pattern: /t-?shirts?/i, ar: 'تيشيرت دجور غباي' },
  { pattern: /casquettes?/i, ar: 'قبعة دجور غباي' },
];

/**
 * Retourne le libellé en français (ou normalisé) d'une catégorie à partir
 * d'un slug, d'un nom ou d'une liste de catégories issue de /api/v1/catalog/categories.
 */
export function resolveCategoryLabelFr(
  value?: string | null,
  categories?: CategoryDto[],
): string | undefined {
  if (!value) return undefined;
  const trimmed = value.trim();
  const key = trimmed.toLowerCase();

  if (Array.isArray(categories) && categories.length > 0) {
    const matched = categories.find(
      (cat) =>
        cat.slug?.toLowerCase() === key ||
        cat.id?.toLowerCase() === key ||
        cat.name?.toLowerCase() === key,
    );
    if (matched?.name) {
      return matched.name;
    }
  }

  return CATEGORY_NAME_BY_SLUG[key] ?? trimmed;
}

/**
 * Retourne le libellé arabe d'une catégorie (slug ou nom), si disponible.
 */
export function translateCategory(
  value?: string | null,
  categories?: CategoryDto[],
): string | undefined {
  if (!value) return undefined;
  const trimmed = value.trim();
  const slug = trimmed.toLowerCase();

  const apiMatch = Array.isArray(categories)
    ? categories.find(
        (cat) =>
          cat.slug?.toLowerCase() === slug ||
          cat.id?.toLowerCase() === slug ||
          cat.name?.toLowerCase() === slug,
      )
    : undefined;

  const lookupKey = (apiMatch?.slug ?? apiMatch?.name ?? slug).toLowerCase();
  const mappedName = CATEGORY_NAME_BY_SLUG[lookupKey] ?? trimmed;

  return (
    CATEGORY_AR[mappedName.trim().toLowerCase()] ??
    CATEGORY_AR[lookupKey] ??
    CATEGORY_AR[slug]
  );
}

/**
 * Retourne un libellé arabe générique de secours selon le type d'article
 * lorsque le backend ne fournit pas de traduction arabe.
 */
export function translateProductName(name?: string | null): string | undefined {
  if (!name) return undefined;
  return PRODUCT_AR.find((rule) => rule.pattern.test(name))?.ar;
}