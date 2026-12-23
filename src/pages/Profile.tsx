import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { api, authService, orderService, paymentService } from '../services/api';
import { apiErrorMessage } from '../lib/apiErrors';
import { formatCurrency } from '../lib/utils';
import { useAppStore } from '../store/useAppStore';
import {
  BellRing,
  CheckCircle2,
  ShieldCheck,
  Lock,
  Package,
  RefreshCw,
  ExternalLink,
  ChevronDown,
  ChevronUp,
  Pencil,
  X,
  Eye,
  EyeOff,
  Truck,
} from 'lucide-react';

const profileSchema = z.object({
  fullName: z.string().trim().min(2, { message: 'fieldRequired' }),
  phone: z
    .string()
    .trim()
    .max(20, { message: 'fieldRequired' })
    .refine((v) => v === '' || /^[+\d\s()-]{5,20}$/.test(v), {
      message: 'invalidPhone',
    }),
});

type ProfileForm = z.infer<typeof profileSchema>;

const passwordSchema = z
  .object({
    currentPassword: z.string().min(1, { message: 'fieldRequired' }),
    newPassword: z.string().min(8, { message: 'passwordTooShort' }),
    confirmNewPassword: z.string(),
  })
  .refine((data) => data.newPassword === data.confirmNewPassword, {
    message: 'passwordsNoMatch',
    path: ['confirmNewPassword'],
  });

type PasswordForm = z.infer<typeof passwordSchema>;

interface OrderItemSummary {
  id?: string;
  quantity?: number;
  unitPriceXof?: number;
  productName?: string;
  variantLabel?: string;
  product?: { name?: string; nameFr?: string };
}

interface PaymentSummary {
  id?: string;
  provider?: string;
  channel?: string | null;
  status?: string;
  externalReference?: string | null;
  amountXof?: number;
}

interface OrderRecord {
  id: string;
  orderNumber?: string;
  status?: string;
  totalXof?: number;
  subtotalXof?: number;
  shippingFeeXof?: number;
  deliveryFeeXof?: number;
  currency?: string;
  createdAt?: string;
  updatedAt?: string;
  items?: OrderItemSummary[];
  payments?: PaymentSummary[];
}

const DELIVERED_NOTIF_STORAGE_KEY = 'loqta_seen_delivered_orders_v1';

function getSeenDeliveredMap(): Record<string, string> {
  try {
    const raw = localStorage.getItem(DELIVERED_NOTIF_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, string>) : {};
  } catch {
    return {};
  }
}

function markDeliveredSeen(order: OrderRecord): void {
  try {
    const current = getSeenDeliveredMap();
    current[order.id] = order.updatedAt || order.createdAt || 'delivered';
    localStorage.setItem(DELIVERED_NOTIF_STORAGE_KEY, JSON.stringify(current));
  } catch {
    // storage indisponible
  }
}

function getOrderStatusBadge(status?: string): { label: string; className: string } {
  switch (status) {
    case 'PAID':
      return { label: 'Payée', className: 'bg-emerald-50 text-emerald-700 border-emerald-200' };
    case 'PREPARING':
    case 'PROCESSING':
      return { label: 'En préparation', className: 'bg-blue-50 text-blue-700 border-blue-200' };
    case 'SHIPPED':
      return { label: 'Expédiée', className: 'bg-indigo-50 text-indigo-700 border-indigo-200' };
    case 'DELIVERED':
      return { label: 'Livrée', className: 'bg-green-50 text-green-700 border-green-200' };
    case 'EXCHANGE_REQUESTED':
      return { label: 'Échange demandé', className: 'bg-violet-50 text-violet-700 border-violet-200' };
    case 'EXCHANGED':
      return { label: 'Échangée', className: 'bg-indigo-100 text-indigo-800 border-indigo-300' };
    case 'CANCELLED':
      return { label: 'Annulée', className: 'bg-red-50 text-red-700 border-red-200' };
    case 'PENDING_PAYMENT':
    default:
      return {
        label: 'En attente de paiement',
        className: 'bg-amber-50 text-amber-800 border-amber-200',
      };
  }
}

function getPaymentStatusLabel(status?: string): string {
  switch (status) {
    case 'SUCCEEDED':
    case 'PAID':
      return 'Paiement confirmé';
    case 'FAILED':
      return 'Paiement échoué';
    case 'REFUNDED':
      return 'Remboursé';
    case 'PENDING':
      return 'En attente';
    default:
      return status || 'Non initié';
  }
}

function extractCheckoutUrl(payload: Record<string, unknown> | null | undefined): string | null {
  if (!payload || typeof payload !== 'object') return null;
  const candidates = [
    payload.checkoutUrl,
    payload.paymentUrl,
    payload.redirectUrl,
    payload.authorizationUrl,
    payload.url,
  ];
  for (const c of candidates) {
    if (typeof c === 'string' && /^https?:\/\//i.test(c.trim())) {
      return c.trim();
    }
  }
  return null;
}

const DELIVERY_STEPS = [
  { key: 'PENDING_PAYMENT', label: 'En attente' },
  { key: 'PAID', label: 'Payée' },
  { key: 'PREPARING', label: 'Préparation' },
  { key: 'SHIPPED', label: 'Expédiée' },
  { key: 'DELIVERED', label: 'Livrée' },
] as const;

function getStepIndex(status?: string): number {
  switch (status) {
    case 'DELIVERED':
    case 'EXCHANGE_REQUESTED':
    case 'EXCHANGED':
      return 4;
    case 'SHIPPED':
      return 3;
    case 'PREPARING':
    case 'PROCESSING':
      return 2;
    case 'PAID':
      return 1;
    case 'PENDING_PAYMENT':
    default:
      return 0;
  }
}

export function Profile() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const highlightedOrderId = searchParams.get('order') ?? '';

  const { t, user, language, setUser } = useAppStore();
  const [email, setEmail] = useState(user?.email ?? '');
  const [phone, setPhone] = useState<string | null>(null);
  const [memberSince, setMemberSince] = useState('');
  const [role, setRole] = useState<string | undefined>(user?.role);
  const [status, setStatus] = useState<'idle' | 'saved' | 'error'>('idle');
  const [serverError, setServerError] = useState('');
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);

  const [pwStatus, setPwStatus] = useState<'idle' | 'saved' | 'error'>('idle');
  const [pwError, setPwError] = useState('');
  const [showCurrentPw, setShowCurrentPw] = useState(false);
  const [showNewPw, setShowNewPw] = useState(false);
  const [showConfirmPw, setShowConfirmPw] = useState(false);

  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [ordersError, setOrdersError] = useState('');
  const [showAllOrders, setShowAllOrders] = useState(false);
  const [expandedOrderId, setExpandedOrderId] = useState<string | null>(
    highlightedOrderId || null,
  );
  const [retryingPaymentId, setRetryingPaymentId] = useState<string | null>(null);

  const [statusModalOrder, setStatusModalOrder] = useState<OrderRecord | null>(null);
  const [deliveredNotifOrder, setDeliveredNotifOrder] = useState<OrderRecord | null>(null);
  const [previousStatuses, setPreviousStatuses] = useState<Record<string, string>>({});

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ProfileForm>({
    resolver: zodResolver(profileSchema),
    defaultValues: {
      fullName: user?.fullName ?? '',
      phone: '',
    },
  });

  const {
    register: registerPw,
    handleSubmit: handleSubmitPw,
    reset: resetPw,
    formState: { errors: pwErrors, isSubmitting: pwSubmitting },
  } = useForm<PasswordForm>({ resolver: zodResolver(passwordSchema) });

  const loadOrders = async (options?: { showPopupOnTransition?: boolean }) => {
    if (!user) return;
    setOrdersLoading(true);
    setOrdersError('');
    try {
      const list = await orderService.list();
      const normalized = Array.isArray(list) ? (list as OrderRecord[]) : [];
      setOrders(normalized);

      const seenMap = getSeenDeliveredMap();

      let newlyDelivered: OrderRecord | null = null;
      for (const ord of normalized) {
        const prevStatus = previousStatuses[ord.id];
        const marker = ord.updatedAt || ord.createdAt || 'delivered';
        const alreadySeen = seenMap[ord.id] === marker;

        if (
          ord.status === 'DELIVERED' &&
          !alreadySeen &&
          (options?.showPopupOnTransition ||
            (prevStatus && prevStatus !== 'DELIVERED') ||
            !prevStatus)
        ) {
          newlyDelivered = ord;
          break;
        }
      }

      const nextStatuses: Record<string, string> = {};
      for (const ord of normalized) {
        nextStatuses[ord.id] = ord.status || 'PENDING_PAYMENT';
      }
      setPreviousStatuses(nextStatuses);

      if (newlyDelivered) {
        setDeliveredNotifOrder(newlyDelivered);
      }
    } catch (err) {
      setOrdersError(apiErrorMessage(err, t, 'orders'));
    } finally {
      setOrdersLoading(false);
    }
  };

  useEffect(() => {
    let cancelled = false;

    async function loadProfile() {
      if (!user) return;
      try {
        const response = await api.get('/users/me');
        if (cancelled) return;
        const profile = response.data?.data ?? response.data?.user ?? response.data;
        if (!profile) return;

        setEmail(profile.email ?? user.email);
        setPhone(profile.phone ?? null);
        setMemberSince(profile.createdAt ?? '');
        setRole(profile.role ?? user.role);
        reset({
          fullName: profile.fullName ?? user.fullName,
          phone: profile.phone ?? '',
        });
      } catch {
        try {
          const meRes = await authService.me();
          if (cancelled) return;
          const profile = meRes.data;
          if (!profile) return;
          setEmail(profile.email ?? user.email);
          setPhone(profile.phone ?? null);
          setMemberSince(profile.createdAt ?? '');
          setRole(profile.role ?? user.role);
          reset({
            fullName: profile.fullName ?? user.fullName,
            phone: profile.phone ?? '',
          });
        } catch {
          // Conserve les informations déjà présentes dans le store local
        }
      }
    }

    loadProfile();
    void loadOrders();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, reset]);

  const sortedOrders = useMemo(() => {
    return [...orders].sort((a, b) => {
      if (a.id === highlightedOrderId) return -1;
      if (b.id === highlightedOrderId) return 1;
      const ta = a.createdAt ? new Date(a.createdAt).getTime() : 0;
      const tb = b.createdAt ? new Date(b.createdAt).getTime() : 0;
      return tb - ta;
    });
  }, [orders, highlightedOrderId]);

  const visibleOrders = useMemo(() => {
    if (showAllOrders) return sortedOrders;
    return sortedOrders.slice(0, 3);
  }, [sortedOrders, showAllOrders]);

  const openEditModal = () => {
    setServerError('');
    setStatus('idle');
    reset({
      fullName: user?.fullName ?? '',
      phone: phone ?? '',
    });
    setIsEditModalOpen(true);
  };

  const closeEditModal = () => {
    if (isSubmitting) return;
    setIsEditModalOpen(false);
  };

  const openOrderStatusModal = async (order: OrderRecord) => {
    setStatusModalOrder(order);
    try {
      const detail = (await orderService.get(order.id)) as OrderRecord | null;
      if (detail?.id) {
        const merged = { ...order, ...detail };
        setOrders((prev) => prev.map((o) => (o.id === order.id ? merged : o)));
        setStatusModalOrder(merged);
      }
    } catch {
      // Garde les données déjà chargées
    }
  };

  const handleToggleOrderDetails = async (orderId: string) => {
    if (expandedOrderId === orderId) {
      setExpandedOrderId(null);
      return;
    }
    setExpandedOrderId(orderId);
    try {
      const detail = (await orderService.get(orderId)) as OrderRecord | null;
      if (detail?.id) {
        setOrders((prev) =>
          prev.map((o) => (o.id === orderId ? { ...o, ...detail } : o)),
        );
      }
    } catch {
      // Garde les données déjà chargées dans la liste
    }
  };

  const handleRetryPayment = async (order: OrderRecord) => {
    setRetryingPaymentId(order.id);
    setOrdersError('');
    try {
      const returnUrl = `${window.location.origin}/profile?order=${encodeURIComponent(order.id)}`;
      const res = (await paymentService.initiateGeniusPay({
        orderId: order.id,
        returnUrl,
        successUrl: returnUrl,
        errorUrl: returnUrl,
      })) as Record<string, unknown>;

      const url = extractCheckoutUrl(res);
      if (url) {
        window.location.assign(url);
        return;
      }
      await loadOrders({ showPopupOnTransition: true });
    } catch (err) {
      setOrdersError(apiErrorMessage(err, t, 'payment'));
    } finally {
      setRetryingPaymentId(null);
    }
  };

  const dismissDeliveredNotification = (order: OrderRecord) => {
    markDeliveredSeen(order);
    setDeliveredNotifOrder(null);
  };

  if (!user) {
    return (
      <div className="container mx-auto px-4 py-24 text-center">
        <h1 className="text-2xl font-black text-gray-900 mb-4">{t('requireLogin')}</h1>
        <div className="flex justify-center gap-3">
          <button
            type="button"
            onClick={() => navigate('/login')}
            className="bg-orange-600 text-white px-8 py-3 rounded-full font-bold hover:bg-orange-700 transition"
          >
            {t('login')}
          </button>
          <button
            type="button"
            onClick={() => navigate('/')}
            className="bg-gray-100 text-gray-700 px-8 py-3 rounded-full font-bold hover:bg-gray-200 transition"
          >
            {t('backToHome')}
          </button>
        </div>
      </div>
    );
  }

  const onSubmit = async (data: ProfileForm) => {
    setStatus('idle');
    setServerError('');
    try {
      const payload = {
        fullName: data.fullName,
        phone: data.phone === '' ? null : data.phone,
      };

      let updated: any;
      try {
        const response = await api.patch('/users/me', payload);
        updated = response.data?.data ?? response.data?.user ?? response.data;
      } catch {
        const fallbackRes = await authService.updateProfile(payload);
        updated = fallbackRes.data;
      }

      if (updated) {
        const nextFullName = updated.fullName ?? data.fullName;
        const nextPhone = updated.phone !== undefined ? updated.phone : payload.phone;
        setEmail(updated.email ?? email);
        setPhone(nextPhone);
        reset({
          fullName: nextFullName,
          phone: nextPhone ?? '',
        });
        await setUser({
          ...user,
          fullName: nextFullName,
          phone: nextPhone,
        });
      }
      setStatus('saved');
      setIsEditModalOpen(false);
      setTimeout(() => setStatus('idle'), 3000);
    } catch (error) {
      setServerError(apiErrorMessage(error, t, 'profile'));
      setStatus('error');
    }
  };

  const onChangePassword = async (data: PasswordForm) => {
    setPwStatus('idle');
    setPwError('');
    try {
      await authService.changePassword({
        currentPassword: data.currentPassword,
        newPassword: data.newPassword,
      });
      setPwStatus('saved');
      resetPw();
      setTimeout(() => setPwStatus('idle'), 3000);
    } catch (error) {
      setPwError(apiErrorMessage(error, t, 'password'));
      setPwStatus('error');
    }
  };

  const dateLocale =
    language === 'ar' ? 'ar-EG' : language === 'en' ? 'en-US' : 'fr-CI';

  return (
    <div className="container mx-auto px-4 py-10 max-w-5xl">
      <h1 className="text-3xl font-black text-gray-900 mb-6">{t('myProfile')}</h1>

      {/* Bannière de notification de livraison */}
      {deliveredNotifOrder && (
        <div
          role="status"
          className="mb-6 rounded-2xl border border-emerald-200 bg-emerald-50 px-5 py-4 text-emerald-900 flex flex-wrap items-center justify-between gap-3 shadow-sm"
        >
          <div className="flex items-center gap-3">
            <BellRing className="w-5 h-5 text-emerald-600 shrink-0" />
            <div className="text-sm">
              <p className="font-bold">
                Commande{' '}
                {deliveredNotifOrder.orderNumber || `#${deliveredNotifOrder.id.slice(0, 8)}`}{' '}
                livrée !
              </p>
              <p className="text-xs text-emerald-800">
                Votre colis a bien été marqué comme livré. Vous pouvez consulter le détail du suivi.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                const target = deliveredNotifOrder;
                dismissDeliveredNotification(target);
                void openOrderStatusModal(target);
              }}
              className="px-3.5 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 transition"
            >
              Voir le reçu
            </button>
            <button
              type="button"
              onClick={() => dismissDeliveredNotification(deliveredNotifOrder)}
              className="px-3 py-1.5 rounded-xl border border-emerald-300 bg-white text-emerald-800 text-xs font-bold hover:bg-emerald-100 transition"
            >
              Compris
            </button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
        {/* Carte d'information */}
        <aside className="md:col-span-1 bg-white rounded-2xl border border-gray-100 shadow-sm p-6 h-fit">
          <div className="flex items-center gap-3 mb-5">
            <span className="w-12 h-12 rounded-full bg-orange-50 text-orange-600 flex items-center justify-center text-xl font-black">
              {user.fullName?.charAt(0)?.toUpperCase() ?? '?'}
            </span>
            <div className="min-w-0">
              <p className="font-bold text-gray-900 truncate">{user.fullName}</p>
              <p className="text-sm text-gray-500 truncate">{email || user.email}</p>
            </div>
          </div>
          <dl className="space-y-3 text-sm">
            <div className="flex justify-between gap-2">
              <dt className="text-gray-500">{t('phoneLabel')}</dt>
              <dd className="font-semibold text-gray-900 text-end">
                {phone ?? t('noPhone')}
              </dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-gray-500">{t('memberSince')}</dt>
              <dd className="font-semibold text-gray-900">
                {memberSince
                  ? new Date(memberSince).toLocaleDateString(dateLocale)
                  : '—'}
              </dd>
            </div>
            {(role === 'Admin' || role === 'ADMIN') && (
              <div className="flex items-center gap-2 text-orange-700 bg-orange-50 rounded-lg px-3 py-2">
                <ShieldCheck className="w-4 h-4" />
                <span className="text-xs font-bold">{role}</span>
              </div>
            )}
          </dl>
        </aside>

        {/* Commandes + Infos perso + Mot de passe */}
        <section className="md:col-span-2 space-y-8">
          {/* 3 dernières commandes */}
          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6">
            <div className="flex items-center justify-between gap-3 mb-6">
              <div className="flex items-center gap-2">
                <Package className="w-5 h-5 text-orange-600" />
                <h2 className="text-xl font-black text-gray-900">
                  {showAllOrders ? 'Mes commandes' : '3 dernières commandes'}
                </h2>
              </div>
              <div className="flex items-center gap-2">
                {sortedOrders.length > 3 && (
                  <button
                    type="button"
                    onClick={() => setShowAllOrders((prev) => !prev)}
                    className="text-xs font-bold text-orange-600 hover:underline px-2 py-1"
                  >
                    {showAllOrders ? 'Voir les 3 dernières' : `Voir tout (${sortedOrders.length})`}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void loadOrders({ showPopupOnTransition: true })}
                  disabled={ordersLoading}
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-gray-600 hover:text-orange-600 border border-gray-200 px-3 py-1.5 rounded-lg transition disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${ordersLoading ? 'animate-spin' : ''}`} />
                  Actualiser
                </button>
              </div>
            </div>

            {ordersError && (
              <div className="mb-4 bg-red-50 text-red-600 p-3 rounded-lg text-sm" role="alert">
                {ordersError}
              </div>
            )}

            {ordersLoading && orders.length === 0 ? (
              <div className="space-y-3">
                <div className="h-20 bg-gray-100 animate-pulse rounded-xl" />
                <div className="h-20 bg-gray-100 animate-pulse rounded-xl" />
              </div>
            ) : visibleOrders.length === 0 ? (
              <p className="text-sm text-gray-500 py-6 text-center">
                Aucune commande enregistrée pour le moment.
              </p>
            ) : (
              <div className="space-y-3">
                {visibleOrders.map((order) => {
                  const badge = getOrderStatusBadge(order.status);
                  const latestPayment = order.payments?.[0];
                  const isHighlighted = order.id === highlightedOrderId;
                  const isExpanded = expandedOrderId === order.id;

                  return (
                    <div
                      key={order.id}
                      className={`rounded-xl border p-4 transition ${
                        isHighlighted
                          ? 'border-orange-400 bg-orange-50/40'
                          : 'border-gray-100 bg-gray-50/50'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-bold text-gray-900 text-sm">
                              {order.orderNumber || `Commande #${order.id.slice(0, 8)}`}
                            </span>
                            <span
                              className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${badge.className}`}
                            >
                              {badge.label}
                            </span>
                          </div>
                          <p className="text-xs text-gray-500 mt-1">
                            {order.createdAt
                              ? new Date(order.createdAt).toLocaleString(dateLocale)
                              : ''}
                            {latestPayment?.status
                              ? ` · ${getPaymentStatusLabel(latestPayment.status)}`
                              : ''}
                          </p>
                        </div>

                        <div className="flex items-center gap-2">
                          <span className="font-black text-orange-600 text-sm me-1">
                            {formatCurrency(
                              order.totalXof ?? 0,
                              order.currency || 'XOF',
                              language,
                            )}
                          </span>
                          <button
                            type="button"
                            onClick={() => void openOrderStatusModal(order)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-gray-200 bg-white text-xs font-bold text-gray-700 hover:border-orange-300 hover:text-orange-600 transition"
                          >
                            <Truck className="w-3.5 h-3.5" />
                            Statut
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleToggleOrderDetails(order.id)}
                            className="p-1.5 rounded-lg border border-gray-200 bg-white text-gray-600 hover:text-orange-600"
                            aria-label="Détails de la commande"
                          >
                            {isExpanded ? (
                              <ChevronUp className="w-4 h-4" />
                            ) : (
                              <ChevronDown className="w-4 h-4" />
                            )}
                          </button>
                        </div>
                      </div>

                      {isExpanded && (
                        <div className="mt-4 pt-3 border-t border-gray-200/70 space-y-3 text-xs text-gray-700">
                          {Array.isArray(order.items) && order.items.length > 0 && (
                            <ul className="space-y-1.5">
                              {order.items.map((item, idx) => (
                                <li
                                  key={item.id ?? idx}
                                  className="flex justify-between gap-2"
                                >
                                  <span>
                                    {item.quantity ?? 1} ×{' '}
                                    {item.productName ||
                                      item.product?.nameFr ||
                                      item.product?.name ||
                                      'Article'}
                                    {item.variantLabel ? ` (${item.variantLabel})` : ''}
                                  </span>
                                  <span className="font-semibold">
                                    {formatCurrency(
                                      (item.unitPriceXof ?? 0) * (item.quantity ?? 1),
                                      order.currency || 'XOF',
                                      language,
                                    )}
                                  </span>
                                </li>
                              ))}
                            </ul>
                          )}

                          {latestPayment?.externalReference && (
                            <p className="text-gray-500">
                              Référence Genius Pay :{' '}
                              <span className="font-mono text-gray-800">
                                {latestPayment.externalReference}
                              </span>
                            </p>
                          )}

                          {order.status === 'PENDING_PAYMENT' && (
                            <button
                              type="button"
                              disabled={retryingPaymentId === order.id}
                              onClick={() => void handleRetryPayment(order)}
                              className="inline-flex items-center gap-1.5 bg-orange-600 text-white px-4 py-2 rounded-lg font-bold hover:bg-orange-700 disabled:opacity-50 transition"
                            >
                              {retryingPaymentId === order.id
                                ? 'Ouverture Genius Pay...'
                                : 'Payer avec Genius Pay'}
                              <ExternalLink className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Informations personnelles (résumé + bouton Modifier -> modale) */}
          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6">
            <div className="flex items-center justify-between gap-3 mb-5">
              <h2 className="text-xl font-black text-gray-900">{t('personalInfo')}</h2>
              <button
                type="button"
                onClick={openEditModal}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-orange-600 text-white text-sm font-bold hover:bg-orange-700 transition"
              >
                <Pencil className="w-4 h-4" />
                Modifier
              </button>
            </div>

            {status === 'saved' && (
              <div
                className="mb-4 bg-orange-50 text-orange-700 p-3 rounded-lg text-sm flex items-center gap-2"
                role="status"
              >
                <CheckCircle2 className="w-4 h-4" />
                {t('profileUpdated')}
              </div>
            )}

            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
              <div className="rounded-xl bg-gray-50 p-3.5 border border-gray-100">
                <dt className="text-xs font-semibold text-gray-500 mb-1">{t('fullName')}</dt>
                <dd className="font-bold text-gray-900">{user.fullName}</dd>
              </div>
              <div className="rounded-xl bg-gray-50 p-3.5 border border-gray-100">
                <dt className="text-xs font-semibold text-gray-500 mb-1">{t('email')}</dt>
                <dd className="font-bold text-gray-900 truncate">{email || user.email}</dd>
              </div>
              <div className="rounded-xl bg-gray-50 p-3.5 border border-gray-100 sm:col-span-2">
                <dt className="text-xs font-semibold text-gray-500 mb-1">{t('phoneLabel')}</dt>
                <dd className="font-bold text-gray-900">{phone ?? t('noPhone')}</dd>
              </div>
            </dl>
          </div>

          {/* Mot de passe avec icône œil */}
          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6">
            <div className="flex items-center gap-2 mb-6">
              <Lock className="w-5 h-5 text-orange-600" />
              <h2 className="text-xl font-black text-gray-900">{t('changePassword')}</h2>
            </div>
            <form
              onSubmit={handleSubmitPw(onChangePassword)}
              noValidate
              className="space-y-5"
            >
              {pwStatus === 'saved' && (
                <div
                  className="bg-orange-50 text-orange-700 p-3 rounded-lg text-sm flex items-center gap-2"
                  role="status"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  {t('changePasswordSuccess')}
                </div>
              )}
              {(pwError || pwStatus === 'error') && (
                <div className="bg-red-50 text-red-600 p-3 rounded-lg text-sm" role="alert">
                  {pwError || t('changePasswordError')}
                </div>
              )}

              <div>
                <label
                  htmlFor="currentPassword"
                  className="block text-sm font-semibold text-gray-700 mb-1.5"
                >
                  {t('currentPassword')}
                </label>
                <div className="relative">
                  <input
                    id="currentPassword"
                    type={showCurrentPw ? 'text' : 'password'}
                    autoComplete="current-password"
                    className={`w-full px-4 py-3 pe-12 border rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 ${
                      pwErrors.currentPassword ? 'border-red-300' : 'border-gray-200'
                    }`}
                    {...registerPw('currentPassword')}
                  />
                  <button
                    type="button"
                    onClick={() => setShowCurrentPw((prev) => !prev)}
                    className="absolute inset-y-0 end-0 px-3.5 text-gray-500 hover:text-gray-800 flex items-center"
                    aria-label={
                      showCurrentPw
                        ? 'Masquer le mot de passe actuel'
                        : 'Afficher le mot de passe actuel'
                    }
                  >
                    {showCurrentPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                {pwErrors.currentPassword && (
                  <p className="text-red-500 text-xs mt-1">
                    {t(pwErrors.currentPassword.message as never)}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="newPassword"
                  className="block text-sm font-semibold text-gray-700 mb-1.5"
                >
                  {t('newPassword')}
                </label>
                <div className="relative">
                  <input
                    id="newPassword"
                    type={showNewPw ? 'text' : 'password'}
                    autoComplete="new-password"
                    className={`w-full px-4 py-3 pe-12 border rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 ${
                      pwErrors.newPassword ? 'border-red-300' : 'border-gray-200'
                    }`}
                    {...registerPw('newPassword')}
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPw((prev) => !prev)}
                    className="absolute inset-y-0 end-0 px-3.5 text-gray-500 hover:text-gray-800 flex items-center"
                    aria-label={
                      showNewPw
                        ? 'Masquer le nouveau mot de passe'
                        : 'Afficher le nouveau mot de passe'
                    }
                  >
                    {showNewPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                {pwErrors.newPassword && (
                  <p className="text-red-500 text-xs mt-1">
                    {t(pwErrors.newPassword.message as never)}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="confirmNewPassword"
                  className="block text-sm font-semibold text-gray-700 mb-1.5"
                >
                  {t('confirmPassword')}
                </label>
                <div className="relative">
                  <input
                    id="confirmNewPassword"
                    type={showConfirmPw ? 'text' : 'password'}
                    autoComplete="new-password"
                    className={`w-full px-4 py-3 pe-12 border rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 ${
                      pwErrors.confirmNewPassword ? 'border-red-300' : 'border-gray-200'
                    }`}
                    {...registerPw('confirmNewPassword')}
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPw((prev) => !prev)}
                    className="absolute inset-y-0 end-0 px-3.5 text-gray-500 hover:text-gray-800 flex items-center"
                    aria-label={
                      showConfirmPw
                        ? 'Masquer la confirmation du mot de passe'
                        : 'Afficher la confirmation du mot de passe'
                    }
                  >
                    {showConfirmPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                {pwErrors.confirmNewPassword && (
                  <p className="text-red-500 text-xs mt-1">
                    {t(pwErrors.confirmNewPassword.message as never)}
                  </p>
                )}
              </div>

              <button
                type="submit"
                disabled={pwSubmitting}
                className="px-8 py-3 bg-orange-600 text-white rounded-xl font-bold hover:bg-orange-700 disabled:opacity-50 transition"
              >
                {pwSubmitting ? t('saving') : t('changePassword')}
              </button>
            </form>
          </div>
        </section>
      </div>

      {/* Modale de suivi / statut de commande */}
      {statusModalOrder && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="order-status-modal-title"
          onClick={() => setStatusModalOrder(null)}
        >
          <div
            className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl border border-gray-100 space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-gray-100 pb-4">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-orange-600">
                  Suivi de livraison
                </p>
                <h3 id="order-status-modal-title" className="text-xl font-black text-gray-900">
                  {statusModalOrder.orderNumber || `Commande #${statusModalOrder.id.slice(0, 8)}`}
                </h3>
                <p className="text-xs text-gray-500 mt-0.5">
                  {statusModalOrder.createdAt
                    ? new Date(statusModalOrder.createdAt).toLocaleString(dateLocale)
                    : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setStatusModalOrder(null)}
                className="p-1.5 rounded-lg text-gray-500 hover:bg-gray-100 hover:text-gray-800"
                aria-label="Fermer la modale de suivi"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {statusModalOrder.status === 'DELIVERED' && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-900 flex items-center gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>
                  Cette commande est <strong>Livrée</strong>. La notification de livraison a bien été prise en compte.
                </span>
              </div>
            )}

            {/* Timeline */}
            <div className="grid grid-cols-5 gap-1.5 text-center">
              {DELIVERY_STEPS.map((step, idx) => {
                const activeIndex = getStepIndex(statusModalOrder.status);
                const done = idx <= activeIndex && statusModalOrder.status !== 'CANCELLED';
                return (
                  <div key={step.key} className="space-y-1.5">
                    <div
                      className={`h-2 rounded-full ${
                        statusModalOrder.status === 'CANCELLED'
                          ? 'bg-red-200'
                          : done
                            ? 'bg-emerald-600'
                            : 'bg-gray-200'
                      }`}
                    />
                    <span
                      className={`block text-[10px] font-bold ${
                        done ? 'text-gray-900' : 'text-gray-400'
                      }`}
                    >
                      {step.label}
                    </span>
                  </div>
                );
              })}
            </div>

            {/* Articles */}
            {Array.isArray(statusModalOrder.items) && statusModalOrder.items.length > 0 && (
              <div className="space-y-2 border-t border-gray-100 pt-3">
                <p className="text-xs font-bold uppercase text-gray-500">Articles</p>
                <ul className="space-y-1.5 text-xs text-gray-800">
                  {statusModalOrder.items.map((item, idx) => (
                    <li key={item.id ?? idx} className="flex justify-between gap-2">
                      <span>
                        {item.quantity ?? 1} ×{' '}
                        {item.productName ||
                          item.product?.nameFr ||
                          item.product?.name ||
                          'Article'}
                        {item.variantLabel ? ` (${item.variantLabel})` : ''}
                      </span>
                      <span className="font-semibold">
                        {formatCurrency(
                          (item.unitPriceXof ?? 0) * (item.quantity ?? 1),
                          statusModalOrder.currency || 'XOF',
                          language,
                        )}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="flex items-center justify-between border-t border-gray-100 pt-3 text-sm">
              <span className="font-bold text-gray-700">Total</span>
              <span className="font-black text-orange-600">
                {formatCurrency(
                  statusModalOrder.totalXof ?? 0,
                  statusModalOrder.currency || 'XOF',
                  language,
                )}
              </span>
            </div>

            <div className="flex items-center justify-end gap-2">
              {statusModalOrder.status === 'PENDING_PAYMENT' && (
                <button
                  type="button"
                  disabled={retryingPaymentId === statusModalOrder.id}
                  onClick={() => void handleRetryPayment(statusModalOrder)}
                  className="inline-flex items-center gap-1.5 bg-orange-600 text-white px-4 py-2 rounded-xl text-xs font-bold hover:bg-orange-700 disabled:opacity-50 transition"
                >
                  {retryingPaymentId === statusModalOrder.id
                    ? 'Ouverture Genius Pay...'
                    : 'Payer avec Genius Pay'}
                  <ExternalLink className="w-3.5 h-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setStatusModalOrder(null)}
                className="px-4 py-2 rounded-xl border border-gray-200 text-xs font-bold text-gray-700 hover:bg-gray-50"
              >
                Fermer
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modale de notification de livraison */}
      {deliveredNotifOrder && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delivered-notif-modal-title"
          onClick={() => dismissDeliveredNotification(deliveredNotifOrder)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl border border-emerald-100 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="w-10 h-10 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center">
                  <CheckCircle2 className="w-6 h-6" />
                </span>
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-600">
                    Notification client
                  </p>
                  <h3 id="delivered-notif-modal-title" className="text-lg font-black text-gray-900">
                    Commande livrée
                  </h3>
                </div>
              </div>
              <button
                type="button"
                onClick={() => dismissDeliveredNotification(deliveredNotifOrder)}
                className="p-1.5 rounded-lg text-gray-500 hover:bg-gray-100 hover:text-gray-800"
                aria-label="Fermer la notification"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-sm text-gray-700">
              Votre commande{' '}
              <strong className="text-gray-900">
                {deliveredNotifOrder.orderNumber || `#${deliveredNotifOrder.id.slice(0, 8)}`}
              </strong>{' '}
              (
              <span className="font-bold text-emerald-700">
                {formatCurrency(
                  deliveredNotifOrder.totalXof ?? 0,
                  deliveredNotifOrder.currency || 'XOF',
                  language,
                )}
              </span>
              ) a bien été marquée comme <strong>Livrée</strong>.
            </p>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  const target = deliveredNotifOrder;
                  dismissDeliveredNotification(target);
                  void openOrderStatusModal(target);
                }}
                className="px-4 py-2 rounded-xl border border-gray-200 text-xs font-bold text-gray-700 hover:bg-gray-50"
              >
                Voir le suivi
              </button>
              <button
                type="button"
                onClick={() => dismissDeliveredNotification(deliveredNotifOrder)}
                className="px-5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 transition"
              >
                OK
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modale de modification du profil */}
      {isEditModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-profile-modal-title"
          onClick={closeEditModal}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl border border-gray-100"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 mb-5">
              <h3 id="edit-profile-modal-title" className="text-xl font-black text-gray-900">
                {t('personalInfo')}
              </h3>
              <button
                type="button"
                onClick={closeEditModal}
                className="p-1.5 rounded-lg text-gray-500 hover:bg-gray-100 hover:text-gray-800"
                aria-label="Fermer la modale"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
              {(serverError || status === 'error') && (
                <div className="bg-red-50 text-red-600 p-3 rounded-lg text-sm" role="alert">
                  {serverError || t('profileUpdateError')}
                </div>
              )}

              <div>
                <label
                  htmlFor="modal-fullName"
                  className="block text-sm font-semibold text-gray-700 mb-1.5"
                >
                  {t('fullName')}
                </label>
                <input
                  id="modal-fullName"
                  type="text"
                  autoComplete="name"
                  className={`w-full px-4 py-3 border rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 ${
                    errors.fullName ? 'border-red-300' : 'border-gray-200'
                  }`}
                  {...register('fullName')}
                />
                {errors.fullName && (
                  <p className="text-red-500 text-xs mt-1">
                    {t(errors.fullName.message as never)}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="modal-email"
                  className="block text-sm font-semibold text-gray-700 mb-1.5"
                >
                  {t('email')}
                </label>
                <input
                  id="modal-email"
                  type="email"
                  disabled
                  value={email || user.email}
                  className="w-full px-4 py-3 border border-gray-200 rounded-xl bg-gray-50 text-gray-400 cursor-not-allowed"
                />
              </div>

              <div>
                <label
                  htmlFor="modal-phone"
                  className="block text-sm font-semibold text-gray-700 mb-1.5"
                >
                  {t('phoneLabel')}
                </label>
                <input
                  id="modal-phone"
                  type="tel"
                  autoComplete="tel"
                  placeholder={t('noPhone')}
                  className={`w-full px-4 py-3 border rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 ${
                    errors.phone ? 'border-red-300' : 'border-gray-200'
                  }`}
                  {...register('phone')}
                />
                {errors.phone && (
                  <p className="text-red-500 text-xs mt-1">
                    {t(errors.phone.message as never)}
                  </p>
                )}
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={closeEditModal}
                  disabled={isSubmitting}
                  className="px-5 py-2.5 rounded-xl border border-gray-200 text-gray-700 font-bold text-sm hover:bg-gray-50 disabled:opacity-50"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-6 py-2.5 rounded-xl bg-orange-600 text-white font-bold text-sm hover:bg-orange-700 disabled:opacity-50 transition"
                >
                  {isSubmitting ? t('saving') : t('saveChanges')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default Profile;