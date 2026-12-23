import type { TranslationKey } from './i18n';

/** Contexte d'affichage d'une erreur API pour choisir le message le plus adapté. */
export type ErrorContext =
  | 'general'
  | 'login'
  | 'register'
  | 'forgot'
  | 'reset'
  | 'profile'
  | 'password'
  | 'cart'
  | 'favorites'
  | 'order'
  | 'orders'
  | 'payment';

const FRENCH_FALLBACK_MESSAGES: Record<string, string> = {
  tooManyAttempts:
    'Trop de tentatives. Veuillez patienter quelques instants avant de réessayer.',
  loginError: 'Adresse e-mail ou mot de passe incorrect.',
  wrongCurrentPassword: 'Le mot de passe actuel saisi est incorrect.',
  sessionExpired: 'Votre session a expiré. Veuillez vous reconnecter.',
  emailInUse: 'Cette adresse e-mail est déjà associée à un compte.',
  resetCodeInvalid: 'Le code ou lien de réinitialisation est invalide ou a expiré.',
  invalidInput: 'Veuillez vérifier les informations saisies.',
  forbidden: 'Vous n’avez pas l’autorisation d’effectuer cette action.',
  notFound: 'La ressource demandée est introuvable.',
  networkError:
    'Impossible de contacter le serveur (réseau, CORS ou service indisponible). Vérifiez votre connexion et réessayez.',
  timeoutError:
    'Le serveur met trop de temps à répondre. Veuillez réessayer dans un instant.',
  serverError:
    'Une erreur est survenue sur le serveur. Veuillez réessayer plus tard.',
  registerError:
    'Impossible de créer le compte pour le moment. Veuillez réessayer.',
  forgotPasswordError:
    'Impossible d’envoyer la demande de réinitialisation pour le moment.',
  resetPasswordError:
    'Impossible de réinitialiser le mot de passe pour le moment.',
  profileUpdateError:
    'Impossible de mettre à jour votre profil pour le moment.',
  changePasswordError:
    'Impossible de modifier le mot de passe pour le moment.',
  cartError:
    'Une erreur est survenue lors de la mise à jour du panier.',
  favoritesError:
    'Une erreur est survenue lors de la mise à jour des favoris.',
  orderError:
    'Impossible de traiter votre commande pour le moment.',
  ordersError:
    'Impossible de charger vos commandes pour le moment.',
  paymentError:
    'Impossible d’initier ou de vérifier le paiement pour le moment.',
  genericError:
    'Une erreur inattendue est survenue. Veuillez réessayer.',
};

interface ErrorPayload {
  code?: string;
  error?: { code?: string };
}

interface AxiosLikeError {
  code?: string;
  message?: string;
  response?: {
    status?: number;
    data?: ErrorPayload;
  };
}

function resolveMessage(
  key: TranslationKey | keyof typeof FRENCH_FALLBACK_MESSAGES,
  t: (key: TranslationKey) => string,
): string {
  const translated = t(key as TranslationKey);
  if (translated && translated !== key) {
    return translated;
  }
  return FRENCH_FALLBACK_MESSAGES[key] ?? FRENCH_FALLBACK_MESSAGES.genericError;
}

function getContextFallbackKey(
  context: ErrorContext,
): keyof typeof FRENCH_FALLBACK_MESSAGES {
  switch (context) {
    case 'login':
      return 'loginError';
    case 'register':
      return 'registerError';
    case 'forgot':
      return 'forgotPasswordError';
    case 'reset':
      return 'resetPasswordError';
    case 'profile':
      return 'profileUpdateError';
    case 'password':
      return 'changePasswordError';
    case 'cart':
      return 'cartError';
    case 'favorites':
      return 'favoritesError';
    case 'order':
      return 'orderError';
    case 'orders':
      return 'ordersError';
    case 'payment':
      return 'paymentError';
    default:
      return 'genericError';
  }
}

/**
 * Traduit une erreur d'appel API en un message clair en français (ou dans la langue active).
 * N'expose jamais les messages bruts du serveur ou les charges utiles JSON.
 */
export function apiErrorMessage(
  error: unknown,
  t: (key: TranslationKey) => string,
  context: ErrorContext = 'general',
): string {
  const err = (error ?? {}) as AxiosLikeError;
  const status = err.response?.status;
  const responseData = err.response?.data;
  const code = responseData?.error?.code ?? responseData?.code;
  const transportCode = err.code;

  if (code === 'RATE_LIMITED' || status === 429) {
    return resolveMessage('tooManyAttempts', t);
  }

  if (status === 401) {
    if (context === 'login') return resolveMessage('loginError', t);
    if (context === 'password') return resolveMessage('wrongCurrentPassword', t);
    return resolveMessage('sessionExpired', t);
  }

  if (status === 409 || code === 'CONFLICT') {
    if (context === 'register' || context === 'profile') {
      return resolveMessage('emailInUse', t);
    }
    return resolveMessage(getContextFallbackKey(context), t);
  }

  if (status === 400) {
    if (context === 'reset') return resolveMessage('resetCodeInvalid', t);
    return resolveMessage('invalidInput', t);
  }

  if (status === 403) return resolveMessage('forbidden', t);
  if (status === 404) return resolveMessage('notFound', t);

  if (status === undefined) {
    if (transportCode === 'ECONNABORTED' || transportCode === 'ETIMEDOUT') {
      return resolveMessage('timeoutError', t);
    }
    return resolveMessage('networkError', t);
  }

  if (status >= 500 || code === 'INTERNAL_ERROR') {
    return resolveMessage('serverError', t);
  }

  return resolveMessage(getContextFallbackKey(context), t);
}