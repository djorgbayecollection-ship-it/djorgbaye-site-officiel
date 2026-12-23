const PLACEHOLDER_HOSTS = [
  'placehold.co',
  'placehold.it',
  'via.placeholder.com',
  'placeholder.com',
  'dummyimage.com',
  'picsum.photos',
  'loremflickr.com',
  'example.com',
];

const ALLOWED_PROTOCOLS = new Set(['http:', 'https:']);

/**
 * Indique si une URL ou un chemin d'image produit peut être affiché en toute sécurité.
 * Accepte les URLs HTTP/HTTPS valides (hors domaines d'espace réservé), les chemins
 * relatifs vers le serveur / les ressources locales (`/uploads/...`, `/models/...`)
 * et les images encodées en `data:image/*`.
 */
export function isDisplayableImage(url?: string | null): boolean {
  if (!url) return false;
  const trimmed = url.trim();
  if (trimmed.length === 0) return false;

  if (/^data:image\/(png|jpe?g|webp|gif|avif|svg\+xml);base64,/i.test(trimmed)) {
    return true;
  }

  // Chemins relatifs servis par le front ou le backend (ex. /uploads/products/..., /models/...)
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return true;
  }

  try {
    const parsed = new URL(trimmed);
    if (!ALLOWED_PROTOCOLS.has(parsed.protocol.toLowerCase())) {
      return false;
    }

    const host = parsed.hostname.toLowerCase();
    if (!host) return false;

    return !PLACEHOLDER_HOSTS.some(
      (blocked) => host === blocked || host.endsWith(`.${blocked}`),
    );
  } catch {
    return false;
  }
}

/**
 * Normalise une URL d'image renvoyée par le backend (/api/v1/catalog/products) :
 * si l'image est un chemin relatif d'upload (`/uploads/...`), elle peut être
 * résolue face à l'origine du backend lorsque `apiBaseUrl` est fournie.
 */
export function resolveImageUrl(
  url?: string | null,
  apiBaseUrl?: string,
): string | undefined {
  if (!isDisplayableImage(url)) return undefined;
  const trimmed = url!.trim();

  if (trimmed.startsWith('/uploads/') && apiBaseUrl) {
    const backendOrigin = apiBaseUrl
      .replace(/\/api\/v\d+\/?$/i, '')
      .replace(/\/+$/, '');
    if (backendOrigin) {
      return `${backendOrigin}${trimmed}`;
    }
  }

  return trimmed;
}