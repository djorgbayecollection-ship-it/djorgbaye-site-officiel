import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  Bell,
  CheckCircle2,
  ExternalLink,
  Lock,
  MapPin,
  Plus,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import {
  addressService,
  cartService,
  deliveryService,
  getToken,
  notificationService,
  orderService,
  paymentService,
  type AddressInput,
  type CreateOrderItemInput,
  type DeliveryZoneType,
} from '../services/api';
import { formatCurrency } from '../lib/utils';
import { pickLocalized } from '../lib/i18n';
import type { Product } from '../data/demoProducts';

interface AddressItem extends AddressInput {
  id: string;
}

interface DeliveryRateItem {
  id: string;
  name?: string;
  label?: string;
  city?: string;
  commune?: string;
  zoneType?: DeliveryZoneType | string;
}

type ProductWithVariant = Product & {
  defaultVariantId?: string;
  variantId?: string;
  variants?: Array<{ id?: string; isActive?: boolean }>;
};

interface PendingCheckoutDraft {
  selectedAddressId: string;
  showNewAddress: boolean;
  newAddress: AddressInput;
  selectedRateId: string;
  notes: string;
  autoResume: boolean;
}

interface CheckoutPaymentState {
  orderId: string;
  orderNumber?: string;
  reference?: string;
  provider?: string;
  fallbackUsed?: boolean;
  paymentUrl?: string | null;
  orderStatus: string;
  paymentStatus?: string;
  totalXof: number;
  currency: string;
}

const CHECKOUT_DRAFT_KEY = 'loqta_pending_checkout_v1';
const PUSH_TOKEN_STORAGE_KEY = 'loqta_push_token_web';

function extractPaymentUrl(payload: unknown): string | null {
  const seen = new Set<unknown>();
  const keys = [
    'paymentUrl',
    'checkoutUrl',
    'redirectUrl',
    'authorizationUrl',
    'paymentLink',
    'webUrl',
    'url',
    'payment_url',
    'checkout_url',
    'redirect_url',
    'authorization_url',
    'payment_link',
    'web_url',
  ];

  const walk = (node: unknown): string | null => {
    if (!node || typeof node !== 'object' || seen.has(node)) return null;
    seen.add(node);

    if (Array.isArray(node)) {
      for (const item of node) {
        const found = walk(item);
        if (found) return found;
      }
      return null;
    }

    const obj = node as Record<string, unknown>;
    for (const k of keys) {
      const v = obj[k];
      if (typeof v === 'string' && /^https?:\/\//i.test(v.trim())) {
        return v.trim();
      }
    }
    for (const v of Object.values(obj)) {
      const found = walk(v);
      if (found) return found;
    }
    return null;
  };

  return walk(payload);
}

function resolveProductVariantId(product?: Product): string | undefined {
  if (!product) return undefined;
  const ext = product as ProductWithVariant;
  if (ext.defaultVariantId) return ext.defaultVariantId;
  if (ext.variantId) return ext.variantId;
  const active = (ext.variants ?? []).find((v) => v.isActive !== false && v.id);
  return active?.id ?? ext.variants?.[0]?.id;
}

function extractServerOrderItems(cartData: unknown): CreateOrderItemInput[] {
  if (!cartData || typeof cartData !== 'object') return [];
  const obj = cartData as Record<string, unknown>;
  const rawItems = Array.isArray(obj.items)
    ? obj.items
    : Array.isArray(obj.lines)
      ? obj.lines
      : [];

  const result: CreateOrderItemInput[] = [];
  for (const entry of rawItems) {
    if (!entry || typeof entry !== 'object') continue;
    const line = entry as Record<string, unknown>;
    const variantObj =
      line.variant && typeof line.variant === 'object'
        ? (line.variant as Record<string, unknown>)
        : null;
    const productObj =
      line.product && typeof line.product === 'object'
        ? (line.product as Record<string, unknown>)
        : null;
    const variantsArr = Array.isArray(productObj?.variants)
      ? (productObj.variants as Array<Record<string, unknown>>)
      : [];

    const variantId =
      (typeof line.variantId === 'string' && line.variantId.trim()) ||
      (typeof variantObj?.id === 'string' && variantObj.id.trim()) ||
      (typeof productObj?.defaultVariantId === 'string' && productObj.defaultVariantId.trim()) ||
      (typeof variantsArr[0]?.id === 'string' && variantsArr[0].id.trim()) ||
      undefined;

    const quantity =
      typeof line.quantity === 'number' && Number.isFinite(line.quantity)
        ? Math.max(0, Math.floor(line.quantity))
        : 0;

    if (variantId && quantity > 0) {
      result.push({ variantId, quantity });
    }
  }
  return result;
}

function readDraft(): PendingCheckoutDraft | null {
  try {
    const raw = sessionStorage.getItem(CHECKOUT_DRAFT_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as PendingCheckoutDraft;
  } catch {
    return null;
  }
}

function writeDraft(draft: PendingCheckoutDraft): void {
  try {
    sessionStorage.setItem(CHECKOUT_DRAFT_KEY, JSON.stringify(draft));
  } catch {
    // ignore storage errors
  }
}

function clearDraft(): void {
  try {
    sessionStorage.removeItem(CHECKOUT_DRAFT_KEY);
  } catch {
    // ignore storage errors
  }
}

async function notifyPaymentEvent(title: string, body: string): Promise<void> {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  try {
    let permission = Notification.permission;
    if (permission === 'default') {
      permission = await Notification.requestPermission();
    }
    if (permission === 'granted') {
      new Notification(title, { body });
    }
  } catch {
    // ignore notification errors
  }
}

async function syncWebPushTokenIfAvailable(): Promise<void> {
  try {
    const existingToken = localStorage.getItem(PUSH_TOKEN_STORAGE_KEY);
    if (!existingToken) return;
    await notificationService.registerPushToken({
      token: existingToken,
      platform: 'web',
    });
  } catch {
    // non-blocking
  }
}

export function Checkout() {
  const { cart, clearCart, language, t, user } = useAppStore();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const queryOrderId = searchParams.get('order') ?? '';
  const isAuthenticated = Boolean(getToken() || user);

  const initialDraft = useMemo(() => readDraft(), []);

  const [addresses, setAddresses] = useState<AddressItem[]>([]);
  const [selectedAddressId, setSelectedAddressId] = useState<string>(
    initialDraft?.selectedAddressId ?? '',
  );
  const [showNewAddress, setShowNewAddress] = useState<boolean>(
    initialDraft?.showNewAddress ?? false,
  );

  const [newAddress, setNewAddress] = useState<AddressInput>(
    initialDraft?.newAddress ?? {
      recipientName: user?.fullName ?? '',
      phone: '',
      city: 'Abidjan',
      commune: 'Cocody',
      streetDetail: '',
      landmark: '',
      zoneType: 'ABIDJAN',
      isDefault: true,
    },
  );

  const [rates, setRates] = useState<DeliveryRateItem[]>([]);
  const [selectedRateId, setSelectedRateId] = useState<string>(
    initialDraft?.selectedRateId ?? '',
  );

  const [notes, setNotes] = useState<string>(initialDraft?.notes ?? '');

  const [loadingMeta, setLoadingMeta] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [checkingStatus, setCheckingStatus] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [paymentState, setPaymentState] = useState<CheckoutPaymentState | null>(null);

  const autoResumeTriggeredRef = useRef(false);
  const redirectedToGatewayRef = useRef(false);
  const paymentStateRef = useRef<CheckoutPaymentState | null>(null);
  useEffect(() => {
    paymentStateRef.current = paymentState;
  }, [paymentState]);

  const activeZone: DeliveryZoneType = useMemo(() => {
    if (showNewAddress) return newAddress.zoneType;
    const found = addresses.find((a) => a.id === selectedAddressId);
    return found?.zoneType ?? 'ABIDJAN';
  }, [showNewAddress, newAddress.zoneType, addresses, selectedAddressId]);

  useEffect(() => {
    let active = true;
    setLoadingMeta(true);

    const addressesPromise = isAuthenticated
      ? addressService.list().catch(() => [])
      : Promise.resolve([]);

    Promise.all([addressesPromise, deliveryService.listRates().catch(() => [])])
      .then(([addrList, rateList]) => {
        if (!active) return;
        const normalizedAddr = Array.isArray(addrList) ? (addrList as AddressItem[]) : [];
        setAddresses(normalizedAddr);

        const draft = readDraft();
        const defaultAddr =
          normalizedAddr.find((a) => a.id === draft?.selectedAddressId) ??
          normalizedAddr.find((a) => a.isDefault) ??
          normalizedAddr[0];

        if (defaultAddr) {
          setSelectedAddressId(defaultAddr.id);
        } else if (!isAuthenticated && !draft) {
          setShowNewAddress(true);
        }

        const normalizedRates = Array.isArray(rateList) ? (rateList as DeliveryRateItem[]) : [];
        setRates(normalizedRates);
        if (draft?.selectedRateId) {
          setSelectedRateId(draft.selectedRateId);
        } else if (normalizedRates[0]?.id) {
          setSelectedRateId(normalizedRates[0].id);
        }
      })
      .finally(() => {
        if (active) setLoadingMeta(false);
      });

    return () => {
      active = false;
    };
  }, [isAuthenticated]);

  const filteredRates = useMemo(() => {
    const matching = rates.filter((r) => !r.zoneType || r.zoneType === activeZone);
    return matching.length > 0 ? matching : rates;
  }, [rates, activeZone]);

  useEffect(() => {
    if (filteredRates.length === 0) return;
    if (!filteredRates.some((r) => r.id === selectedRateId)) {
      setSelectedRateId(filteredRates[0].id);
    }
  }, [filteredRates, selectedRateId]);

  const selectedRate = filteredRates.find((r) => r.id === selectedRateId) ?? filteredRates[0];
  const shippingFee = 0;

  const subtotal = cart.reduce(
    (sum, item) => sum + (item.product?.price || 0) * item.quantity,
    0,
  );
  const grandTotal = subtotal + shippingFee;
  const currency = cart[0]?.product?.currency || 'XOF';
  const freeShippingLabel =
    language === 'ar' ? 'مجاني' : language === 'en' ? 'Free' : 'Gratuit';

  const redirectToGeniusPay = (url: string) => {
    window.location.assign(url);
  };

  const refreshOrderPaymentStatus = async (orderId: string) => {
    setCheckingStatus(true);
    setErrorMsg(null);
    try {
      const [orderDetail, paymentStatusRes] = await Promise.all([
        orderService.get(orderId).catch(() => null),
        paymentService.getStatus(orderId).catch(() => null),
      ]);

      const orderObj = (orderDetail ?? {}) as Record<string, unknown>;
      const payObj = (paymentStatusRes ?? {}) as Record<string, unknown>;

      const nextOrderStatus =
        typeof payObj.orderStatus === 'string'
          ? payObj.orderStatus
          : typeof orderObj.status === 'string'
            ? orderObj.status
            : paymentStateRef.current?.orderStatus ?? 'PENDING_PAYMENT';

      const nextPaymentStatus =
        typeof payObj.paymentStatus === 'string'
          ? payObj.paymentStatus
          : typeof payObj.status === 'string'
            ? payObj.status
            : paymentStateRef.current?.paymentStatus;

      const nextUrl =
        extractPaymentUrl(payObj) ?? paymentStateRef.current?.paymentUrl ?? null;
      const nextProvider =
        typeof payObj.provider === 'string'
          ? payObj.provider
          : paymentStateRef.current?.provider;
      const nextFallbackUsed =
        typeof nextProvider === 'string' && nextProvider.startsWith('FALLBACK')
          ? true
          : paymentStateRef.current?.fallbackUsed;

      setPaymentState((prev) => ({
        orderId,
        orderNumber:
          typeof orderObj.orderNumber === 'string'
            ? orderObj.orderNumber
            : typeof payObj.orderNumber === 'string'
              ? payObj.orderNumber
              : prev?.orderNumber,
        reference:
          typeof payObj.externalReference === 'string'
            ? payObj.externalReference
            : prev?.reference,
        provider: nextProvider,
        fallbackUsed: nextFallbackUsed,
        paymentUrl: nextUrl,
        orderStatus: nextOrderStatus,
        paymentStatus: nextPaymentStatus,
        totalXof:
          typeof orderObj.totalXof === 'number'
            ? orderObj.totalXof
            : typeof payObj.amountXof === 'number'
              ? payObj.amountXof
              : prev?.totalXof ?? grandTotal,
        currency:
          typeof orderObj.currency === 'string'
            ? orderObj.currency
            : typeof payObj.currency === 'string'
              ? payObj.currency
              : prev?.currency ?? currency,
      }));

      if (nextOrderStatus === 'PAID' || nextPaymentStatus === 'SUCCEEDED') {
        await notifyPaymentEvent(
          'Paiement confirmé',
          `Commande ${orderId} payée avec succès.`,
        );
      }
    } catch {
      setErrorMsg('Impossible de vérifier le statut du paiement pour le moment.');
    } finally {
      setCheckingStatus(false);
    }
  };

  useEffect(() => {
    if (!isAuthenticated || !queryOrderId) return;
    void refreshOrderPaymentStatus(queryOrderId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAuthenticated, queryOrderId]);

  useEffect(() => {
    if (!paymentState) return;
    const isPaid =
      paymentState.orderStatus === 'PAID' || paymentState.paymentStatus === 'SUCCEEDED';
    if (isPaid) return;

    const timer = window.setInterval(() => {
      void refreshOrderPaymentStatus(paymentState.orderId);
    }, 8000);

    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paymentState?.orderId, paymentState?.orderStatus, paymentState?.paymentStatus]);

  const executeOrderAndPayment = async (overrideDraft?: PendingCheckoutDraft) => {
    const activeAddressId = overrideDraft?.selectedAddressId ?? selectedAddressId;
    const activeShowNew = overrideDraft?.showNewAddress ?? showNewAddress;
    const activeNewAddress = overrideDraft?.newAddress ?? newAddress;
    const activeRateId = overrideDraft?.selectedRateId ?? selectedRate?.id;
    const activeNotes = (overrideDraft?.notes ?? notes).trim();

    setErrorMsg(null);
    redirectedToGatewayRef.current = false;

    let itemsPayload: CreateOrderItemInput[] = cart
      .map((item) => {
        const variantId = resolveProductVariantId(item.product);
        return variantId && item.quantity > 0 ? { variantId, quantity: item.quantity } : null;
      })
      .filter((x): x is CreateOrderItemInput => Boolean(x));

    if (itemsPayload.length === 0 && isAuthenticated) {
      try {
        const serverCart = await cartService.get();
        itemsPayload = extractServerOrderItems(serverCart?.data);
      } catch {
        // ignore fallback error
      }
    }

    if (itemsPayload.length === 0) {
      if (cart.length === 0) {
        clearDraft();
        setErrorMsg(t('emptyCart'));
      } else {
        setErrorMsg(
          'Impossible de valider la commande : variante produit manquante dans le panier.',
        );
      }
      return;
    }

    setSubmitting(true);
    try {
      let addressIdToUse = activeAddressId;
      if (activeShowNew || !addressIdToUse) {
        if (
          !activeNewAddress.recipientName.trim() ||
          !activeNewAddress.phone.trim() ||
          !activeNewAddress.streetDetail.trim()
        ) {
          setErrorMsg('Veuillez compléter votre adresse de livraison.');
          return;
        }
        const created = (await addressService.create(activeNewAddress)) as AddressItem;
        addressIdToUse = created.id;
        setAddresses((prev) => [created, ...prev]);
        setSelectedAddressId(created.id);
      }

      const order = await orderService.create({
        addressId: addressIdToUse || undefined,
        deliveryRateId: activeRateId || undefined,
        notes: activeNotes || null,
        items: itemsPayload,
      });

      const orderId = String(order?.id ?? order?.orderId ?? '');
      if (!orderId) {
        throw new Error('Order ID missing');
      }

      const returnUrl = `${window.location.origin}/checkout?order=${encodeURIComponent(orderId)}`;

      const paymentInit = (await paymentService.initiateGeniusPay({
        orderId,
        returnUrl,
        successUrl: returnUrl,
        errorUrl: returnUrl,
      })) as Record<string, unknown>;

      clearDraft();
      await clearCart();
      await cartService.clear().catch(() => {
        // Ignore si le panier serveur est déjà vidé par la commande
      });

      await syncWebPushTokenIfAvailable();

      const paymentUrl = extractPaymentUrl(paymentInit);
      const reference =
        typeof paymentInit?.reference === 'string'
          ? paymentInit.reference
          : typeof paymentInit?.externalReference === 'string'
            ? paymentInit.externalReference
            : typeof paymentInit?.paymentReference === 'string'
              ? paymentInit.paymentReference
              : undefined;

      const provider =
        typeof paymentInit?.provider === 'string' ? paymentInit.provider : undefined;
      const fallbackUsed = Boolean(paymentInit?.fallbackUsed);
      const orderStatus =
        typeof paymentInit?.orderStatus === 'string'
          ? paymentInit.orderStatus
          : 'PENDING_PAYMENT';
      const paymentStatus =
        typeof paymentInit?.paymentStatus === 'string'
          ? paymentInit.paymentStatus
          : 'PENDING';

      await notifyPaymentEvent(
        'Paiement initié',
        `Commande ${orderId} prête pour paiement Genius Pay.`,
      );

      setPaymentState({
        orderId,
        orderNumber: typeof order?.orderNumber === 'string' ? order.orderNumber : undefined,
        reference,
        provider,
        fallbackUsed,
        paymentUrl,
        orderStatus,
        paymentStatus,
        totalXof: typeof order?.totalXof === 'number' ? order.totalXof : grandTotal,
        currency,
      });

      const isPaid = orderStatus === 'PAID' || paymentStatus === 'SUCCEEDED';
      const isExternalCheckout =
        Boolean(paymentUrl) && !paymentUrl!.startsWith(window.location.origin);

      if (!isPaid && isExternalCheckout && !fallbackUsed) {
        redirectedToGatewayRef.current = true;
        redirectToGeniusPay(paymentUrl!);
        return;
      }

      navigate(`/checkout?order=${encodeURIComponent(orderId)}`, { replace: true });
    } catch (err: unknown) {
      const apiErr = err as {
        response?: { data?: { message?: string; error?: { message?: string } } };
      };
      setErrorMsg(
        apiErr?.response?.data?.message ||
          apiErr?.response?.data?.error?.message ||
          'Échec de la création de commande ou de l’initiation Genius Pay.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  useEffect(() => {
    if (!isAuthenticated || loadingMeta || autoResumeTriggeredRef.current) return;
    const draft = readDraft();
    const state = location.state as { resumeCheckout?: boolean } | null;
    if (!draft?.autoResume && !state?.resumeCheckout) return;

    autoResumeTriggeredRef.current = true;
    void executeOrderAndPayment(draft ?? undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAuthenticated, loadingMeta, location.state]);

  const handleCreateAddress = async () => {
    setErrorMsg(null);
    if (
      !newAddress.recipientName.trim() ||
      !newAddress.phone.trim() ||
      !newAddress.streetDetail.trim()
    ) {
      setErrorMsg('Veuillez renseigner le destinataire, le téléphone et l’adresse.');
      return;
    }
    if (!isAuthenticated) {
      setShowNewAddress(false);
      return;
    }
    try {
      const created = (await addressService.create(newAddress)) as AddressItem;
      if (created?.id) {
        setAddresses((prev) => [created, ...prev]);
        setSelectedAddressId(created.id);
        setShowNewAddress(false);
      }
    } catch {
      setErrorMsg('Impossible d’enregistrer l’adresse pour le moment.');
    }
  };

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (cart.length === 0) {
      setErrorMsg(t('emptyCart'));
      return;
    }

    if (!isAuthenticated) {
      writeDraft({
        selectedAddressId,
        showNewAddress,
        newAddress,
        selectedRateId: selectedRate?.id ?? selectedRateId,
        notes,
        autoResume: true,
      });
      navigate('/login', {
        state: { from: '/checkout', resumeCheckout: true },
      });
      return;
    }

    await executeOrderAndPayment();
  };

  if (paymentState) {
    const isPaid =
      paymentState.orderStatus === 'PAID' || paymentState.paymentStatus === 'SUCCEEDED';
    const hasExternalUrl =
      Boolean(paymentState.paymentUrl) &&
      !paymentState.paymentUrl!.startsWith(window.location.origin);
    const missingPaymentInterface =
      !isPaid && !paymentState.paymentUrl && !paymentState.fallbackUsed;

    return (
      <div className="bg-cream min-h-screen py-12 px-4">
        <div className="max-w-3xl mx-auto bg-white rounded-3xl p-8 border border-gray-100 shadow-sm">
          <div className="text-center mb-6">
            <div
              className={`w-12 h-12 rounded-full flex items-center justify-center mx-auto mb-4 ${
                isPaid ? 'bg-emerald-50 text-emerald-600' : 'bg-orange-50 text-orange-600'
              }`}
            >
              {isPaid ? <CheckCircle2 className="w-6 h-6" /> : <Bell className="w-6 h-6" />}
            </div>
            <h1 className="text-2xl font-black text-gray-900 mb-2">
              {isPaid ? 'Paiement confirmé' : 'Redirection vers Genius Pay'}
            </h1>
            <p className="text-sm text-gray-600">
              Référence commande :{' '}
              <span className="font-bold text-gray-900">
                {paymentState.orderNumber || paymentState.orderId}
              </span>{' '}
              · Montant :{' '}
              <span className="font-bold text-orange-600">
                {formatCurrency(paymentState.totalXof, paymentState.currency, language)}
              </span>
              {paymentState.reference && (
                <>
                  <br />
                  Référence paiement :{' '}
                  <span className="font-mono text-gray-800">{paymentState.reference}</span>
                </>
              )}
            </p>
            <p className="text-xs font-semibold mt-2 text-gray-500">
              Statut : {paymentState.orderStatus}
              {paymentState.paymentStatus ? ` (${paymentState.paymentStatus})` : ''}
              {paymentState.provider ? ` · Provider : ${paymentState.provider}` : ''}
            </p>
          </div>

          {!isPaid && paymentState.fallbackUsed && (
            <div className="mb-5 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
              Mode secours activé : GeniusPay n&apos;a pas retourné d&apos;URL de checkout directe.
              La commande reste en attente de confirmation.
            </div>
          )}

          {missingPaymentInterface && (
            <div className="mb-5 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              Genius Pay n&apos;a pas retourné d&apos;URL de paiement. Vérifiez la configuration
              backend ou réessayez.
            </div>
          )}

          {errorMsg && (
            <div className="mb-5 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {errorMsg}
            </div>
          )}

          <div className="flex flex-col sm:flex-row flex-wrap gap-3 justify-center">
            {!isPaid && hasExternalUrl && (
              <button
                type="button"
                onClick={() => redirectToGeniusPay(paymentState.paymentUrl!)}
                className="inline-flex items-center justify-center gap-2 bg-gray-900 text-white px-6 py-3 rounded-xl font-bold text-sm hover:bg-gray-800 transition"
              >
                Continuer vers Genius Pay
                <ExternalLink className="w-4 h-4" />
              </button>
            )}
            {!isPaid && (
              <button
                type="button"
                disabled={checkingStatus}
                onClick={() => void refreshOrderPaymentStatus(paymentState.orderId)}
                className="inline-flex items-center justify-center gap-2 bg-orange-600 text-white px-6 py-3 rounded-xl font-bold text-sm hover:bg-orange-700 disabled:opacity-60 transition"
              >
                <RefreshCw className={`w-4 h-4 ${checkingStatus ? 'animate-spin' : ''}`} />
                {checkingStatus ? 'Vérification...' : 'Vérifier le paiement'}
              </button>
            )}
            <Link
              to={`/profile?tab=orders&order=${encodeURIComponent(paymentState.orderId)}`}
              state={{ activeTab: 'orders', highlightOrderId: paymentState.orderId }}
              className="inline-flex items-center justify-center bg-orange-50 border border-orange-200 text-orange-700 px-6 py-3 rounded-xl font-bold text-sm hover:bg-orange-100 transition text-center"
            >
              Voir ma commande
            </Link>
            <Link
              to="/products"
              className="border border-gray-200 text-gray-700 px-6 py-3 rounded-xl font-bold text-sm hover:bg-gray-50 transition text-center"
            >
              Continuer mes achats
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (cart.length === 0) {
    return (
      <div className="bg-cream min-h-screen py-24 px-4 text-center">
        <h1 className="text-2xl font-black text-gray-900 mb-3">{t('emptyCart')}</h1>
        <Link
          to="/products"
          className="inline-flex items-center gap-2 bg-orange-600 text-white px-6 py-3 rounded-full font-bold text-sm"
        >
          {t('startShopping')}
        </Link>
      </div>
    );
  }

  return (
    <div className="bg-cream min-h-screen py-10">
      <div className="container mx-auto px-4 max-w-6xl">
        <button
          type="button"
          onClick={() => navigate('/cart')}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-gray-600 hover:text-orange-600 mb-6"
        >
          <ArrowLeft className="w-4 h-4 rtl:rotate-180" />
          {t('shoppingCart')}
        </button>

        <h1 className="text-2xl md:text-3xl font-black text-gray-900 mb-8">{t('checkout')}</h1>

        {errorMsg && (
          <div className="mb-6 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {errorMsg}
          </div>
        )}

        <form onSubmit={handleSubmitOrder} className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          <div className="lg:col-span-2 space-y-6">
            <section className="bg-white rounded-3xl p-6 border border-gray-100 shadow-sm">
              <div className="flex items-center justify-between gap-3 mb-4">
                <h2 className="text-lg font-black text-gray-900 flex items-center gap-2">
                  <MapPin className="w-5 h-5 text-orange-600" />
                  Adresse de livraison
                </h2>
                {isAuthenticated && (
                  <button
                    type="button"
                    onClick={() => setShowNewAddress((prev) => !prev)}
                    className="inline-flex items-center gap-1 text-xs font-bold text-orange-600 hover:underline"
                  >
                    <Plus className="w-4 h-4" />
                    {showNewAddress ? 'Choisir une adresse' : 'Nouvelle adresse'}
                  </button>
                )}
              </div>

              {loadingMeta ? (
                <div className="h-24 bg-gray-100 animate-pulse rounded-2xl" />
              ) : !showNewAddress && addresses.length > 0 ? (
                <div className="space-y-2.5">
                  {addresses.map((addr) => (
                    <label
                      key={addr.id}
                      className={`flex items-start gap-3 p-4 rounded-2xl border cursor-pointer transition ${
                        selectedAddressId === addr.id
                          ? 'border-orange-500 bg-orange-50/40'
                          : 'border-gray-200 hover:border-gray-300'
                      }`}
                    >
                      <input
                        type="radio"
                        name="addressId"
                        checked={selectedAddressId === addr.id}
                        onChange={() => setSelectedAddressId(addr.id)}
                        className="mt-1 accent-orange-600"
                      />
                      <div className="text-sm">
                        <p className="font-bold text-gray-900">
                          {addr.recipientName} ·{' '}
                          <span className="font-medium text-gray-600">{addr.phone}</span>
                        </p>
                        <p className="text-gray-600">
                          {addr.streetDetail}
                          {addr.commune ? `, ${addr.commune}` : ''} — {addr.city}
                        </p>
                        <span className="inline-block mt-1 text-[11px] font-semibold px-2 py-0.5 rounded bg-gray-100 text-gray-700">
                          {addr.zoneType}
                        </span>
                      </div>
                    </label>
                  ))}
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <input
                    type="text"
                    required
                    placeholder="Nom du destinataire"
                    value={newAddress.recipientName}
                    onChange={(e) =>
                      setNewAddress({ ...newAddress, recipientName: e.target.value })
                    }
                    className="px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm"
                  />
                  <input
                    type="tel"
                    required
                    placeholder="Téléphone (+225...)"
                    value={newAddress.phone}
                    onChange={(e) => setNewAddress({ ...newAddress, phone: e.target.value })}
                    className="px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm"
                  />
                  <input
                    type="text"
                    required
                    placeholder="Ville (ex. Abidjan)"
                    value={newAddress.city}
                    onChange={(e) => setNewAddress({ ...newAddress, city: e.target.value })}
                    className="px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm"
                  />
                  <input
                    type="text"
                    placeholder="Commune (ex. Cocody, Treichville)"
                    value={newAddress.commune ?? ''}
                    onChange={(e) => setNewAddress({ ...newAddress, commune: e.target.value })}
                    className="px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm"
                  />
                  <input
                    type="text"
                    required
                    placeholder="Rue / quartier / immeuble"
                    value={newAddress.streetDetail}
                    onChange={(e) =>
                      setNewAddress({ ...newAddress, streetDetail: e.target.value })
                    }
                    className="sm:col-span-2 px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm"
                  />
                  <select
                    value={newAddress.zoneType}
                    onChange={(e) =>
                      setNewAddress({
                        ...newAddress,
                        zoneType: e.target.value as DeliveryZoneType,
                      })
                    }
                    className="px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm"
                  >
                    <option value="ABIDJAN">Abidjan</option>
                    <option value="INTERIOR">Intérieur du pays</option>
                    <option value="PICKUP">Retrait sur place</option>
                  </select>
                  {isAuthenticated && (
                    <button
                      type="button"
                      onClick={() => void handleCreateAddress()}
                      className="px-4 py-2.5 rounded-xl border border-orange-200 text-orange-700 font-bold text-sm hover:bg-orange-50 transition"
                    >
                      Enregistrer cette adresse
                    </button>
                  )}
                </div>
              )}
            </section>

            <section className="bg-white rounded-3xl p-6 border border-gray-100 shadow-sm">
              <h2 className="text-lg font-black text-gray-900 mb-4 flex items-center gap-2">
                <Lock className="w-5 h-5 text-orange-600" />
                Paiement sécurisé Genius Pay
              </h2>

              <div className="rounded-2xl border border-orange-100 bg-orange-50/40 p-4 flex items-start gap-3">
                <ShieldCheck className="w-5 h-5 text-orange-600 shrink-0 mt-0.5" />
                <div className="text-sm text-gray-700">
                  <p className="font-bold text-gray-900 mb-1">
                    Redirection automatique vers Genius Pay
                  </p>
                  <p className="text-gray-600">
                    En cliquant sur payer, vous serez redirigé directement vers Genius Pay pour
                    choisir votre moyen de paiement (Wave, Orange Money, MTN Money, Moov Money ou
                    carte bancaire).
                  </p>
                </div>
              </div>

              <div className="mt-4">
                <label className="block text-xs font-semibold text-gray-600 mb-1.5">
                  Notes de livraison (optionnel)
                </label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Point de repère, créneau souhaité..."
                  className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm"
                />
              </div>
            </section>
          </div>

          <div className="lg:col-span-1">
            <div className="bg-white rounded-3xl p-6 border border-gray-100 shadow-sm sticky top-28">
              <h2 className="text-lg font-black text-gray-900 mb-4">{t('orderSummary')}</h2>

              <div className="space-y-3 mb-5 max-h-60 overflow-auto pe-1">
                {cart.map((item) => {
                  const name = item.product
                    ? pickLocalized(
                        language,
                        item.product.name,
                        (item.product as Product & { nameAr?: string }).nameAr,
                      )
                    : item.id;
                  return (
                    <div key={item.id} className="flex justify-between text-sm gap-2">
                      <span className="text-gray-700 line-clamp-1">
                        {item.quantity} × {name}
                      </span>
                      <span className="font-semibold text-gray-900 shrink-0">
                        {formatCurrency(
                          (item.product?.price || 0) * item.quantity,
                          currency,
                          language,
                        )}
                      </span>
                    </div>
                  );
                })}
              </div>

              {filteredRates.length > 0 && (
                <div className="mb-4">
                  <label className="block text-xs font-semibold text-gray-500 mb-1.5">
                    {t('delivery')}
                  </label>
                  <select
                    value={selectedRate?.id ?? ''}
                    onChange={(e) => setSelectedRateId(e.target.value)}
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-sm"
                  >
                    {filteredRates.map((r) => {
                      const loc = [r.city, r.commune].filter(Boolean).join(' - ');
                      return (
                        <option key={r.id} value={r.id}>
                          {(loc || r.label || r.name || r.zoneType) + ` — ${freeShippingLabel}`}
                        </option>
                      );
                    })}
                  </select>
                </div>
              )}

              <div className="space-y-2 text-sm border-t border-gray-100 pt-4 mb-6">
                <div className="flex justify-between text-gray-600">
                  <span>{t('subtotal')}</span>
                  <span className="font-semibold text-gray-900">
                    {formatCurrency(subtotal, currency, language)}
                  </span>
                </div>
                <div className="flex justify-between text-gray-600">
                  <span>{t('shipping')}</span>
                  <span className="font-semibold text-orange-600">{freeShippingLabel}</span>
                </div>
                <div className="flex justify-between text-xl font-black text-gray-900 border-t border-gray-100 pt-3">
                  <span>{t('total')}</span>
                  <span className="text-orange-600">
                    {formatCurrency(grandTotal, currency, language)}
                  </span>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full bg-orange-600 text-white py-3.5 rounded-xl font-bold hover:bg-orange-700 disabled:opacity-60 transition flex items-center justify-center gap-2"
              >
                {submitting ? 'Redirection vers Genius Pay...' : 'Payer avec Genius Pay'}
                <ExternalLink className="w-4 h-4" />
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}