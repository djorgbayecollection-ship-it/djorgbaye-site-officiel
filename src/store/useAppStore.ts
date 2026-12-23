import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { Language, dictionary, TranslationKey } from '../lib/i18n';
import {
  authService,
  cartService,
  favoriteService,
  getRefreshToken,
  getToken,
  setRefreshToken,
  setToken,
} from '../services/api';
import { mapBackendProduct } from '../lib/mappers';
import type { Product } from '../data/demoProducts';

interface User {
  id: string;
  email: string;
  fullName: string;
  role: string;
  phone?: string | null;
  preferredLang?: 'fr' | 'en' | 'ar';
}

export interface CartItem {
  /** Backend cart-item id — only present for synced (logged-in) baskets. */
  itemId?: string;
  /** Product id */
  id: string;
  /** Variant id if the product exposes variants */
  variantId?: string;
  quantity: number;
  product?: Product;
}

interface AppState {
  language: Language;
  setLanguage: (lang: Language) => void;
  t: (key: TranslationKey) => string;

  user: User | null;
  authHydrated: boolean;
  setUser: (user: User | null) => Promise<void>;
  initAuth: () => Promise<void>;

  favorites: string[];
  toggleFavorite: (id: string) => Promise<void>;

  cart: CartItem[];
  addToCart: (id: string, product?: Product) => Promise<void>;
  decreaseQuantity: (id: string) => Promise<void>;
  removeFromCart: (id: string) => Promise<void>;
  clearCart: () => Promise<void>;
}

const isDemoId = (id: string) => id.startsWith('demo-');

let initAuthPromise: Promise<void> | null = null;

function resolveVariantId(
  id: string,
  product?: Product,
  existingVariantId?: string
): string {
  if (existingVariantId) return existingVariantId;
  const rawProduct = product as
    | (Product & {
        defaultVariantId?: string;
        variantId?: string;
        variants?: Array<{ id?: string }>;
      })
    | undefined;

  return (
    rawProduct?.defaultVariantId ||
    rawProduct?.variantId ||
    rawProduct?.variants?.[0]?.id ||
    id
  );
}

function mapCartFromApi(payload: any): CartItem[] {
  const rawItems = Array.isArray(payload?.items)
    ? payload.items
    : Array.isArray(payload?.data?.items)
      ? payload.data.items
      : [];

  return rawItems
    .map((item: any) => {
      const mappedProduct = item.product
        ? mapBackendProduct(item.product)
        : undefined;
      const productId =
        item.product?.id ?? item.productId ?? item.variant?.productId ?? item.id;
      return {
        itemId: item.id as string,
        id: productId as string,
        variantId: item.variantId ?? item.variant?.id,
        quantity: Number(item.quantity ?? 1),
        product: mappedProduct,
      };
    })
    .filter((item: CartItem) => Boolean(item.id));
}

function isHardAuthFailure(err: unknown): boolean {
  const status = (err as { response?: { status?: number } })?.response?.status;
  return status === 401 || status === 403;
}

export const useAppStore = create<AppState>()(
  persist(
    (set, get) => ({
      language: 'fr',
      setLanguage: (lang) => {
        set({ language: lang });
        const currentUser = get().user;
        if (currentUser && typeof authService.updateProfile === 'function') {
          authService.updateProfile({ preferredLang: lang }).catch(() => {
            // La langue reste appliquée localement même si l'appel échoue
          });
        }
      },
      t: (key) => {
        const currentLang = get().language;
        const dictForLang = dictionary[currentLang] ?? dictionary.fr;
        return dictForLang[key] ?? dictionary.fr[key] ?? String(key);
      },

      user: null,
      authHydrated: false,

      setUser: async (user) => {
        set({ user });
        if (!user) {
          set({ favorites: [], cart: [] });
          return;
        }

        const guestItems = get().cart.filter(
          (item) => !item.itemId && !isDemoId(item.id)
        );

        if (guestItems.length > 0) {
          await Promise.allSettled(
            guestItems.map((item) => {
              const targetId = resolveVariantId(
                item.id,
                item.product,
                item.variantId
              );
              return cartService.addItem(targetId, item.quantity);
            })
          );
        }

        const [cartRes, favRes] = await Promise.allSettled([
          cartService.get(),
          favoriteService.list({ page: 1, pageSize: 100 }),
        ]);

        const updates: Partial<AppState> = {};
        if (cartRes.status === 'fulfilled') {
          updates.cart = mapCartFromApi(cartRes.value.data);
        }
        if (favRes.status === 'fulfilled') {
          updates.favorites = (favRes.value.data ?? []).map((p: any) => p.id);
        }
        if (Object.keys(updates).length > 0) {
          set(updates);
        }
      },

      initAuth: async () => {
        if (initAuthPromise) return initAuthPromise;

        initAuthPromise = (async () => {
          const hasAccess = Boolean(getToken());
          const hasRefresh = Boolean(getRefreshToken());

          if (!hasAccess && !hasRefresh) {
            set({ user: null, authHydrated: true });
            return;
          }

          try {
            const response = await authService.me();
            const userData: any =
              (response as any)?.data?.data ??
              (response as any)?.data ??
              response;

            if (!userData?.id) {
              set({ authHydrated: true });
              return;
            }

            if (
              userData.preferredLang &&
              dictionary[userData.preferredLang as Language]
            ) {
              set({ language: userData.preferredLang as Language });
            }

            await get().setUser(userData);
            set({ authHydrated: true });
          } catch (err) {
            if (isHardAuthFailure(err)) {
              setToken(null);
              setRefreshToken(null);
              set({ user: null, favorites: [], cart: [] });
            }
            set({ authHydrated: true });
          } finally {
            initAuthPromise = null;
          }
        })();

        return initAuthPromise;
      },

      favorites: [],
      toggleFavorite: async (id) => {
        const { user, favorites } = get();
        const isFavorite = favorites.includes(id);
        const previousFavorites = favorites;

        // Mise à jour optimiste immédiate
        set({
          favorites: isFavorite
            ? favorites.filter((fid) => fid !== id)
            : [...favorites, id],
        });

        if (user && !isDemoId(id)) {
          try {
            if (typeof favoriteService.toggle === 'function') {
              await favoriteService.toggle(id);
            } else if (isFavorite) {
              await favoriteService.remove(id);
            } else {
              await favoriteService.add(id);
            }
          } catch (err) {
            if (isHardAuthFailure(err)) {
              set({ favorites: previousFavorites });
            }
          }
        }
      },

      cart: [],
      addToCart: async (id, product) => {
        const { user, cart } = get();
        const previousCart = cart;
        const existing = cart.find((item) => item.id === id);
        const variantId = resolveVariantId(id, product, existing?.variantId);

        // Mise à jour optimiste immédiate
        set((state) => {
          const currentExisting = state.cart.find((item) => item.id === id);
          if (currentExisting) {
            return {
              cart: state.cart.map((item) =>
                item.id === id
                  ? {
                      ...item,
                      variantId,
                      quantity: item.quantity + 1,
                      product: item.product ?? product,
                    }
                  : item
              ),
            };
          }
          return {
            cart: [...state.cart, { id, variantId, quantity: 1, product }],
          };
        });

        if (user && !isDemoId(id) && !isDemoId(variantId)) {
          try {
            const response = await cartService.addItem(variantId, 1);
            const serverItems = mapCartFromApi(response.data);
            if (serverItems.length > 0) {
              set({ cart: serverItems });
            }
          } catch (err) {
            if (isHardAuthFailure(err)) {
              set({ cart: previousCart });
            }
          }
        }
      },

      decreaseQuantity: async (id) => {
        const { user, cart } = get();
        const previousCart = cart;
        const entry = cart.find((item) => item.id === id);
        if (!entry) return;

        // Mise à jour optimiste immédiate
        set((state) => {
          const current = state.cart.find((item) => item.id === id);
          if (!current) return state;
          if (current.quantity > 1) {
            return {
              cart: state.cart.map((item) =>
                item.id === id ? { ...item, quantity: item.quantity - 1 } : item
              ),
            };
          }
          return { cart: state.cart.filter((item) => item.id !== id) };
        });

        if (user && entry.itemId) {
          try {
            const response =
              entry.quantity > 1
                ? await cartService.updateItem(entry.itemId, entry.quantity - 1)
                : await cartService.removeItem(entry.itemId);
            const serverItems = mapCartFromApi(response.data);
            set({ cart: serverItems });
          } catch (err) {
            if (isHardAuthFailure(err)) {
              set({ cart: previousCart });
            }
          }
        }
      },

      removeFromCart: async (id) => {
        const { user, cart } = get();
        const previousCart = cart;
        const entry = cart.find((item) => item.id === id);

        // Mise à jour optimiste immédiate
        set((state) => ({
          cart: state.cart.filter((item) => item.id !== id),
        }));

        if (user && entry?.itemId) {
          try {
            const response = await cartService.removeItem(entry.itemId);
            const serverItems = mapCartFromApi(response.data);
            set({ cart: serverItems });
          } catch (err) {
            if (isHardAuthFailure(err)) {
              set({ cart: previousCart });
            }
          }
        }
      },

      clearCart: async () => {
        const { user, cart } = get();
        const previousCart = cart;

        set({ cart: [] });

        if (user) {
          try {
            await cartService.clear();
          } catch (err) {
            if (isHardAuthFailure(err)) {
              set({ cart: previousCart });
            }
          }
        }
      },
    }),
    {
      name: 'loqta-storage',
      partialize: (state) => ({
        language: state.language,
        user: state.user,
        favorites: state.favorites,
        cart: state.cart,
      }),
    }
  )
);