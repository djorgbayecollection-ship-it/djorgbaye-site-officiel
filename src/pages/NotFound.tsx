import { Link } from 'react-router-dom';
import { useAppStore } from '../store/useAppStore';
import { Home, Search } from 'lucide-react';

export function NotFound() {
  const { t } = useAppStore();

  return (
    <div className="min-h-[70vh] flex items-center justify-center px-4 bg-cream">
      <div className="text-center max-w-md bg-white p-8 sm:p-10 rounded-3xl border border-gray-100 shadow-sm">
        <p className="text-xs font-black uppercase tracking-widest text-orange-600 mb-2">
          DJOR-GBAYE
        </p>
        <div className="text-8xl font-black text-orange-600 mb-4">404</div>
        <h1 className="text-2xl md:text-3xl font-black text-gray-900 mb-2">
          {t('pageNotFound')}
        </h1>
        <p className="text-gray-500 mb-8 text-sm md:text-base">{t('pageNotFoundDesc')}</p>
        <div className="flex flex-col sm:flex-row gap-3 justify-center">
          <Link
            to="/"
            className="inline-flex items-center justify-center gap-2 bg-orange-600 text-white px-6 py-3 rounded-full font-bold hover:bg-orange-700 transition shadow-sm"
          >
            <Home className="w-5 h-5" />
            {t('backToHome')}
          </Link>
          <Link
            to="/products"
            className="inline-flex items-center justify-center gap-2 bg-white border border-gray-200 text-orange-600 px-6 py-3 rounded-full font-bold hover:bg-orange-50 transition"
          >
            <Search className="w-5 h-5" />
            {t('exploreProducts')}
          </Link>
        </div>
      </div>
    </div>
  );
}