import axios, { AxiosError, type InternalAxiosRequestConfig } from 'axios';
import type {
  ApiEnvelope,
  ApiPaginated,
  AuthResponse,
  CartDto,
  CategoriesResponse,
  PaginationMeta,
  ProductDto,
  ProductListQuery,
  UserDto,
} from './types';

const isDev = import.meta.env.DEV;
export const API_BASE_URL = isDev
  ? '/api/v1'
  : (import.meta.env.VITE_API_BASE_URL || 'https://djorgbaye-backend.onrender.com/api/v1').replace(
      /\/+$/,
      ''
    );

export const api = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  headers: { 'Content-Type': 'application/json' },
  timeout: 15_000,
});

const TOKEN_KEY = 'loqta_token';
const REFRESH_TOKEN_KEY = 'loqta_refresh_token';

export function setToken(token: string | null): void {
  try {
    if (token) {
      localStorage.setItem(TOKEN_KEY, token.replace(/^Bearer\s+/i, '').trim());
    } else {
      localStorage.removeItem(TOKEN_KEY);
    }
  } catch {
    // storage indisponible
  }
}

export function getToken(): string | null {
  try {
    const raw = localStorage.getItem(TOKEN_KEY);
    if (!raw) return null;
    const cleaned = raw.replace(/^Bearer\s+/i, '').trim();
    return cleaned || null;
  } catch {
    return null;
  }
}

export function setRefreshToken(token: string | null): void {
  try {
    if (token) {
      localStorage.setItem(REFRESH_TOKEN_KEY, token.trim());
    } else {
      localStorage.removeItem(REFRESH_TOKEN_KEY);
    }
  } catch {
    // storage indisponible
  }
}

export function getRefreshToken(): string | null {
  try {
    const raw = localStorage.getItem(REFRESH_TOKEN_KEY);
    return raw ? raw.trim() || null : null;
  } catch {
    return null;
  }
}

function extractTokenFromObject(obj: Record<string, unknown>): string | null {
  const tokensObj =
    obj.tokens && typeof obj.tokens === 'object'
      ? (obj.tokens as Record<string, unknown>)
      : null;

  const candidates = [
    obj.accessToken,
    obj.token,
    obj.jwt,
    obj.access_token,
    tokensObj?.accessToken,
    tokensObj?.token,
    tokensObj?.access_token,
  ];

  for (const c of candidates) {
    if (typeof c === 'string' && c.trim()) {
      return c.replace(/^Bearer\s+/i, '').trim();
    }
  }
  return null;
}

function persistAuthSession(body: Record<string, unknown> | null | undefined): void {
  if (!body || typeof body !== 'object') return;
  const payload =
    'data' in body && body.data && typeof body.data === 'object'
      ? (body.data as Record<string, unknown>)
      : body;

  const accessToken =
    extractTokenFromObject(payload) ?? extractTokenFromObject(body);

  if (accessToken) {
    setToken(accessToken);
  }

  const refreshToken =
    typeof payload.refreshToken === 'string'
      ? payload.refreshToken
      : typeof payload.refresh_token === 'string'
        ? payload.refresh_token
        : typeof (body as Record<string, unknown>).refreshToken === 'string'
          ? ((body as Record<string, unknown>).refreshToken as string)
          : null;

  if (refreshToken) {
    setRefreshToken(refreshToken);
  }
}

function buildPaginationMeta(
  page: number,
  pageSize: number,
  total: number,
  totalPages: number
): PaginationMeta {
  const safePage = Math.max(1, page);
  const safePageSize = Math.max(1, pageSize);
  const safeTotal = Math.max(0, total);
  const safeTotalPages = Math.max(1, totalPages);

  return {
    page: safePage,
    pageSize: safePageSize,
    total: safeTotal,
    totalPages: safeTotalPages,
    hasNextPage: safePage < safeTotalPages,
    hasPreviousPage: safePage > 1,
  };
}

api.interceptors.request.use((config) => {
  const token = getToken();
  if (token && !config.headers.Authorization) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

type RetryableRequestConfig = InternalAxiosRequestConfig & { _retry?: boolean };

let isRefreshing = false;
let pendingQueue: Array<{
  resolve: (token: string | null) => void;
  reject: (err: unknown) => void;
}> = [];

function flushRefreshQueue(error: unknown, newToken: string | null): void {
  for (const item of pendingQueue) {
    if (error) {
      item.reject(error);
    } else {
      item.resolve(newToken);
    }
  }
  pendingQueue = [];
}

function isAuthEndpoint(url: string): boolean {
  return (
    url.includes('/auth/login') ||
    url.includes('/auth/register') ||
    url.includes('/auth/refresh') ||
    url.includes('/auth/logout')
  );
}

api.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const status = error.response?.status;
    const originalRequest = error.config as RetryableRequestConfig | undefined;
    const url = originalRequest?.url ?? '';
    const canAttemptRefresh =
      status === 401 &&
      originalRequest &&
      !originalRequest._retry &&
      !isAuthEndpoint(url) &&
      Boolean(getRefreshToken());

    if (canAttemptRefresh) {
      originalRequest._retry = true;

      if (isRefreshing) {
        return new Promise((resolve, reject) => {
          pendingQueue.push({
            resolve: (newToken) => {
              if (newToken) {
                originalRequest.headers.Authorization = `Bearer ${newToken}`;
              }
              resolve(api(originalRequest));
            },
            reject,
          });
        });
      }

      isRefreshing = true;
      try {
        const refreshed = await authService.refresh();
        const nextToken = refreshed?.accessToken ?? getToken();
        flushRefreshQueue(null, nextToken);
        if (nextToken) {
          originalRequest.headers.Authorization = `Bearer ${nextToken}`;
        }
        return api(originalRequest);
      } catch (refreshError) {
        flushRefreshQueue(refreshError, null);
        const refreshStatus = (refreshError as AxiosError)?.response?.status;
        if (refreshStatus === 401 || refreshStatus === 403) {
          setToken(null);
          setRefreshToken(null);
        }
        return Promise.reject(refreshError);
      } finally {
        isRefreshing = false;
      }
    }

    const isGuestAuthCheck = status === 401 && url.includes('/auth/me');
    if (!isGuestAuthCheck) {
      const responseData = error.response?.data as
        | { error?: { code?: string }; code?: string }
        | undefined;
      const code = responseData?.error?.code ?? responseData?.code;
      if (error.code === 'ECONNABORTED') {
        console.error('API Error: request timed out');
      } else {
        console.error(
          `API Error: ${status ?? 'network'} ${code ?? error.message}`
        );
      }
    }
    return Promise.reject(error);
  }
);

export type LoginPayload =
  | { identifier: string; password: string }
  | { email: string; password: string };

export interface RegisterPayload {
  email: string;
  password: string;
  fullName: string;
  phone?: string | null;
  preferredLang?: 'fr' | 'en' | 'ar';
}

export type DeliveryZoneType = 'ABIDJAN' | 'INTERIOR' | 'PICKUP';

export interface AddressInput {
  recipientName: string;
  phone: string;
  city: string;
  commune?: string | null;
  streetDetail: string;
  landmark?: string | null;
  zoneType: DeliveryZoneType;
  isDefault?: boolean;
}

export interface CreateOrderItemInput {
  variantId: string;
  quantity: number;
}

export interface CreateOrderPayload {
  addressId?: string;
  deliveryRateId?: string;
  items?: CreateOrderItemInput[];
  notes?: string | null;
}

export interface PushTokenPayload {
  token: string;
  platform: 'web' | 'android' | 'ios';
}

export const healthService = {
  check: async () => {
    const res = await api.get('/health');
    return res.data;
  },
};

export const authService = {
  login: async (data: LoginPayload): Promise<ApiEnvelope<AuthResponse>> => {
    const normalizedPayload =
      'identifier' in data
        ? data
        : { identifier: data.email, password: data.password };

    const res = await api.post('/auth/login', normalizedPayload);
    const body = res.data;
    persistAuthSession(body);

    return body?.data ? { data: body.data } : { data: body };
  },

  register: async (data: RegisterPayload): Promise<ApiEnvelope<AuthResponse>> => {
    const payload = {
      ...data,
      preferredLang: data.preferredLang ?? 'fr',
    };
    const res = await api.post('/auth/register', payload);
    const body = res.data;
    persistAuthSession(body);

    return body?.data ? { data: body.data } : { data: body };
  },

  refresh: async (): Promise<{ accessToken?: string; refreshToken?: string }> => {
    const refreshToken = getRefreshToken();
    const res = await api.post(
      '/auth/refresh',
      refreshToken ? { refreshToken } : {}
    );
    const body = res.data;
    persistAuthSession(body);
    return body?.data ?? body;
  },

  logout: async () => {
    const refreshToken = getRefreshToken();
    try {
      const res = await api.post(
        '/auth/logout',
        refreshToken ? { refreshToken } : {}
      );
      return res.data;
    } finally {
      setToken(null);
      setRefreshToken(null);
    }
  },

  me: async (): Promise<ApiEnvelope<UserDto>> => {
    const res = await api.get('/auth/me');
    const body = res.data;
    const rawUser = body?.data?.user ?? body?.user ?? body?.data ?? body;
    return { data: rawUser };
  },

  updateProfile: async (data: {
    fullName?: string;
    phone?: string | null;
    preferredLang?: 'fr' | 'en' | 'ar';
  }): Promise<ApiEnvelope<UserDto>> => {
    const res = await api.patch('/auth/me', data);
    const body = res.data;
    const rawUser = body?.data?.user ?? body?.user ?? body?.data ?? body;
    return { data: rawUser };
  },

  forgotPassword: async (
    email: string
  ): Promise<ApiEnvelope<{ message: string; resetUrl?: string }>> => {
    const res = await api.post('/auth/forgot-password', { email });
    return res.data?.data ? res.data : { data: res.data };
  },

  resetPassword: async (data: {
    token: string;
    newPassword: string;
  }): Promise<ApiEnvelope<{ message: string; reset?: boolean }>> => {
    const res = await api.post('/auth/reset-password', data);
    return res.data?.data ? res.data : { data: res.data };
  },

  changePassword: async (data: {
    currentPassword: string;
    newPassword: string;
  }): Promise<ApiEnvelope<{ message: string }>> => {
    try {
      const res = await api.put('/users/me/password', data);
      return res.data?.data ? res.data : { data: res.data };
    } catch {
      const res = await api.patch('/auth/me', data);
      return res.data?.data ? res.data : { data: res.data };
    }
  },
};

export const favoriteService = {
  list: async (params?: {
    page?: number;
    pageSize?: number;
  }): Promise<ApiPaginated<ProductDto>> => {
    const res = await api.get('/favorites', { params });
    const body = res.data;
    const rawFavorites = Array.isArray(body)
      ? body
      : Array.isArray(body?.favorites)
        ? body.favorites
        : Array.isArray(body?.data)
          ? body.data
          : [];

    const items = rawFavorites
      .map((entry: unknown) => {
        if (entry && typeof entry === 'object' && 'product' in entry) {
          return (entry as { product: ProductDto }).product;
        }
        return entry as ProductDto;
      })
      .filter(Boolean);

    const page = params?.page ?? body?.meta?.page ?? 1;
    const pageSize =
      params?.pageSize ?? body?.meta?.pageSize ?? Math.max(items.length, 1);
    const total = body?.meta?.total ?? body?.total ?? items.length;
    const totalPages =
      body?.meta?.totalPages ?? Math.max(1, Math.ceil(total / pageSize));

    return {
      data: items,
      meta: buildPaginationMeta(page, pageSize, total, totalPages),
    };
  },

  toggle: async (productId: string) => {
    const res = await api.post('/favorites/toggle', { productId });
    return res.data;
  },

  add: async (productId: string) => {
    try {
      const res = await api.post('/favorites/toggle', { productId });
      return res.data;
    } catch {
      const res = await api.post(`/favorites/${encodeURIComponent(productId)}`);
      return res.data;
    }
  },

  remove: async (productId: string) => {
    await api.delete(`/favorites/${encodeURIComponent(productId)}`);
  },
};

export const cartService = {
  get: async (): Promise<ApiEnvelope<CartDto>> => {
    const res = await api.get('/cart');
    const body = res.data;
    const cart = body?.cart ?? body?.data ?? body;
    return { data: cart };
  },

  addItem: async (
    variantId: string,
    quantity = 1
  ): Promise<ApiEnvelope<CartDto>> => {
    const res = await api.post('/cart/items', { variantId, quantity });
    const body = res.data;
    const cart = body?.cart ?? body?.data ?? body;
    return { data: cart };
  },

  updateItem: async (
    itemId: string,
    quantity: number
  ): Promise<ApiEnvelope<CartDto>> => {
    const res = await api.patch(`/cart/items/${itemId}`, { quantity });
    const body = res.data;
    const cart = body?.cart ?? body?.data ?? body;
    return { data: cart };
  },

  removeItem: async (itemId: string): Promise<ApiEnvelope<CartDto>> => {
    const res = await api.delete(`/cart/items/${itemId}`);
    const body = res.data;
    const cart = body?.cart ?? body?.data ?? body;
    return { data: cart };
  },

  clear: async () => {
    await api.delete('/cart');
  },
};

export const productService = {
  getProducts: async (
    params?: ProductListQuery & {
      categorySlug?: string;
      limit?: number;
      featured?: boolean;
      size?: string;
      colorName?: string;
      minPriceXof?: number;
      maxPriceXof?: number;
    }
  ): Promise<ApiPaginated<ProductDto>> => {
    const raw = params as Record<string, unknown> | undefined;
    const categorySlug =
      params?.categorySlug ??
      params?.category ??
      (typeof raw?.categoryId === 'string' ? raw.categoryId : undefined);
    const limit = params?.limit ?? params?.pageSize;
    const search =
      params?.search ?? (typeof raw?.q === 'string' ? raw.q : undefined);

    const queryParams = params
      ? {
          page: params.page,
          ...(limit !== undefined ? { limit } : {}),
          ...(categorySlug ? { categorySlug } : {}),
          ...(search ? { search } : {}),
          ...(params.featured !== undefined ? { featured: params.featured } : {}),
          ...(params.size ? { size: params.size } : {}),
          ...(params.colorName ? { colorName: params.colorName } : {}),
          ...(params.minPriceXof !== undefined
            ? { minPriceXof: params.minPriceXof }
            : {}),
          ...(params.maxPriceXof !== undefined
            ? { maxPriceXof: params.maxPriceXof }
            : {}),
        }
      : undefined;

    const res = await api.get('/catalog/products', { params: queryParams });
    const body = res.data;
    const items = Array.isArray(body)
      ? body
      : Array.isArray(body?.products)
        ? body.products
        : Array.isArray(body?.items)
          ? body.items
          : Array.isArray(body?.data)
            ? body.data
            : [];

    const pagination = body?.pagination;
    const page = params?.page ?? pagination?.page ?? body?.page ?? 1;
    const pageSize =
      limit ??
      pagination?.limit ??
      body?.pageSize ??
      Math.max(items.length, 1);
    const total = pagination?.total ?? body?.total ?? items.length;
    const totalPages =
      pagination?.totalPages ??
      body?.totalPages ??
      Math.max(1, Math.ceil(total / pageSize));

    return {
      data: items,
      meta: buildPaginationMeta(page, pageSize, total, totalPages),
    };
  },

  getProduct: async (slugOrId: string): Promise<ApiEnvelope<ProductDto>> => {
    const res = await api.get(`/catalog/products/${slugOrId}`);
    const body = res.data;
    const product = body?.product ?? body?.data ?? body;
    return { data: product };
  },
};

export const categoryService = {
  list: async (): Promise<CategoriesResponse> => {
    const res = await api.get('/catalog/categories');
    const body = res.data;
    if (Array.isArray(body)) return body;
    if (Array.isArray(body?.categories)) return body.categories;
    if (Array.isArray(body?.data)) return body.data;
    return [];
  },
};

export const deliveryService = {
  listRates: async (zoneType?: DeliveryZoneType) => {
    const res = await api.get('/catalog/delivery-rates', {
      params: zoneType ? { zoneType } : undefined,
    });
    const body = res.data;
    if (Array.isArray(body)) return body;
    if (Array.isArray(body?.rates)) return body.rates;
    if (Array.isArray(body?.deliveryRates)) return body.deliveryRates;
    if (Array.isArray(body?.data)) return body.data;
    return [];
  },
};

export const addressService = {
  list: async () => {
    const res = await api.get('/addresses');
    const body = res.data;
    if (Array.isArray(body)) return body;
    if (Array.isArray(body?.addresses)) return body.addresses;
    if (Array.isArray(body?.data)) return body.data;
    return [];
  },

  create: async (payload: AddressInput) => {
    const res = await api.post('/addresses', payload);
    return res.data?.address ?? res.data?.data ?? res.data;
  },

  update: async (addressId: string, payload: Partial<AddressInput>) => {
    const res = await api.patch(`/addresses/${addressId}`, payload);
    return res.data?.address ?? res.data?.data ?? res.data;
  },

  remove: async (addressId: string) => {
    await api.delete(`/addresses/${addressId}`);
  },
};

export const orderService = {
  create: async (payload: CreateOrderPayload) => {
    const res = await api.post('/orders', payload);
    return res.data?.order ?? res.data?.data ?? res.data;
  },

  list: async () => {
    const res = await api.get('/orders');
    const body = res.data;
    if (Array.isArray(body)) return body;
    if (Array.isArray(body?.orders)) return body.orders;
    if (Array.isArray(body?.data)) return body.data;
    return [];
  },

  get: async (orderId: string) => {
    const res = await api.get(`/orders/${orderId}`);
    return res.data?.order ?? res.data?.data ?? res.data;
  },
};

export const paymentService = {
  initiateGeniusPay: async (payload: {
    orderId: string;
    channel?: 'MOBILE_MONEY' | 'WAVE' | 'CARD';
    phone?: string;
    returnUrl?: string;
    successUrl?: string;
    errorUrl?: string;
  }) => {
    const bodyPayload: Record<string, unknown> = {
      orderId: payload.orderId,
      returnUrl: payload.returnUrl,
      successUrl: payload.successUrl ?? payload.returnUrl,
      errorUrl: payload.errorUrl ?? payload.returnUrl,
    };
    if (payload.channel) bodyPayload.channel = payload.channel;
    if (payload.phone) bodyPayload.phone = payload.phone;

    const res = await api.post('/payments/geniuspay/initiate', bodyPayload);
    return res.data?.data ?? res.data;
  },

  getStatus: async (orderId: string) => {
    const res = await api.get(`/payments/orders/${orderId}`, {
      params: { _t: Date.now() },
      headers: {
        'Cache-Control': 'no-cache, no-store, must-revalidate',
        Pragma: 'no-cache',
      },
    });
    return res.data?.data ?? res.data;
  },
};

export const notificationService = {
  registerPushToken: async (payload: PushTokenPayload) => {
    const res = await api.post('/notifications/push-tokens', payload);
    return res.data?.data ?? res.data;
  },

  removePushToken: async (token: string) => {
    await api.delete('/notifications/push-tokens', { data: { token } });
  },
};