import React, { Suspense, useRef, useState, Component, useEffect } from 'react';
import { ImageOff, RefreshCw } from 'lucide-react';
import { useAppStore } from '../../store/useAppStore';
import { useReducedMotion } from '../../lib/useReducedMotion';
import { resolveImageUrl } from '../../lib/images';

// Le bundle Three.js / React Three Fiber est isolé dans un chunk dédié
// et chargé uniquement lorsqu'une vue 3D doit être rendue.
const LazyViewer3D = React.lazy(() => import('./Viewer3D'));

const API_BASE_URL =
  import.meta.env?.VITE_API_BASE_URL ?? 'http://localhost:4000/api/v1';

class ModelErrorBoundary extends React.Component<
  { fallback: React.ReactNode; children: React.ReactNode },
  { hasError: boolean }
> {
  constructor(props: { fallback: React.ReactNode; children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    if (this.state.hasError) return this.props.fallback;
    return this.props.children;
  }
}

interface ViewerProps {
  modelUrl?: string;
  fallbackImage?: string;
  productName: string;
  /** Surcharge le style par défaut du conteneur (hauteur, fond, bordure). */
  className?: string;
  /** Affiche le bouton de réinitialisation de la vue (par défaut true). */
  showReset?: boolean;
  /** Autorise la rotation au glisser-déposer (par défaut true). */
  interactive?: boolean;
  /** Maintient la rotation même après interaction (par défaut false). */
  alwaysRotate?: boolean;
  /** 1 = cadrage par défaut ; les valeurs inférieures réduisent l'échelle du modèle. */
  zoom?: number;
}

/** Photo produit validée issue du back-office, ou conteneur neutre sans image. */
function FallbackMedia({
  image,
  productName,
  className,
}: {
  image?: string;
  productName: string;
  className: string;
}) {
  const safeImage = resolveImageUrl(image, API_BASE_URL);

  if (!safeImage) {
    return (
      <div
        className={`flex items-center justify-center bg-orange-50/40 text-orange-300 ${className}`}
      >
        <ImageOff className="w-12 h-12" aria-hidden="true" />
        <span className="sr-only">{productName}</span>
      </div>
    );
  }
  return (
    <img
      src={safeImage}
      alt={productName}
      className={className}
      loading="lazy"
    />
  );
}

/** Devient vrai dès que le conteneur approche du viewport. */
function useInViewOnce(
  rootMargin = '200px',
): [boolean, React.RefObject<HTMLDivElement>] {
  const ref = useRef<HTMLDivElement>(null) as React.MutableRefObject<HTMLDivElement>;
  const [inView, setInView] = useState(false);

  useEffect(() => {
    const node = ref.current;
    if (!node || inView) return;
    if (typeof IntersectionObserver === 'undefined') {
      setInView(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setInView(true);
          observer.disconnect();
        }
      },
      { rootMargin },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [inView, rootMargin]);

  return [inView, ref];
}

export function Product3DViewer({
  modelUrl,
  fallbackImage,
  productName,
  className,
  showReset = true,
  interactive = true,
  alwaysRotate = false,
  zoom = 1,
}: ViewerProps) {
  const { t } = useAppStore();
  const [forceReset, setForceReset] = useState(0);
  const [hasFailed, setHasFailed] = useState(false);
  const reducedMotion = useReducedMotion();
  const [inView, containerRef] = useInViewOnce();

  useEffect(() => {
    setHasFailed(false);
    setForceReset(0);
  }, [modelUrl]);

  const showViewer = Boolean(modelUrl) && inView && !hasFailed;

  return (
    <div
      ref={containerRef}
      aria-label={productName}
      className={
        className ??
        'w-full h-[400px] bg-gray-50 rounded-xl overflow-hidden relative border border-gray-200'
      }
    >
      {!showViewer ? (
        modelUrl && !hasFailed ? (
          <div className="w-full h-full relative overflow-hidden">
            <FallbackMedia
              image={fallbackImage}
              productName={productName}
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-black/35 flex flex-col items-center justify-center text-white p-4 text-center pointer-events-none">
              <div
                className="w-8 h-8 border-4 border-orange-500 border-t-transparent rounded-full animate-spin mb-2"
                aria-hidden="true"
              />
              <p className="font-semibold">{t('loading3d')}</p>
            </div>
          </div>
        ) : (
          <FallbackMedia
            image={fallbackImage}
            productName={productName}
            className="w-full h-full object-cover"
          />
        )
      ) : (
        <>
          {showReset && (
            <div className="absolute top-4 end-4 z-10">
              <button
                type="button"
                onClick={() => setForceReset((prev) => prev + 1)}
                className="p-2 bg-white/95 rounded-full shadow hover:bg-orange-50 hover:text-orange-600 transition"
                title={t('resetView')}
                aria-label={t('resetView')}
              >
                <RefreshCw className="w-5 h-5 text-gray-700" />
              </button>
            </div>
          )}
          <ModelErrorBoundary
            fallback={
              <FallbackMedia
                image={fallbackImage}
                productName={productName}
                className="w-full h-full object-cover"
              />
            }
          >
            <Suspense
              fallback={
                <FallbackImageOverlay
                  image={fallbackImage}
                  productName={productName}
                  loadingLabel={t('loading3d')}
                />
              }
            >
              <ViewportErrorBridge onError={() => setHasFailed(true)}>
                <LazyViewer3D
                  key={forceReset}
                  modelUrl={modelUrl!}
                  loadingLabel={t('loading3d')}
                  reducedMotion={reducedMotion}
                  interactive={interactive}
                  alwaysRotate={alwaysRotate}
                  zoom={zoom}
                  onFail={() => setHasFailed(true)}
                />
              </ViewportErrorBridge>
            </Suspense>
          </ModelErrorBoundary>
        </>
      )}
    </div>
  );
}

function FallbackImageOverlay({
  image,
  productName,
  loadingLabel,
}: {
  image?: string;
  productName: string;
  loadingLabel: string;
}) {
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center">
      <FallbackMedia
        image={image}
        productName={productName}
        className="absolute inset-0 w-full h-full object-cover opacity-60"
      />
      <div className="relative flex flex-col items-center">
        <div
          className="w-8 h-8 border-4 border-orange-500 border-t-transparent rounded-full animate-spin mb-2"
          aria-hidden="true"
        />
        <p className="text-sm font-medium text-white">{loadingLabel}</p>
      </div>
    </div>
  );
}

class ViewportErrorBridge extends Component<
  { children: React.ReactNode; onError: () => void },
  { hasError: boolean }
> {
  constructor(props: { children: React.ReactNode; onError: () => void }) {
    super(props);
    this.state = { hasError: false };
  }
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  componentDidCatch() {
    this.props.onError();
  }
  render() {
    if (this.state.hasError) return null;
    return this.props.children;
  }
}