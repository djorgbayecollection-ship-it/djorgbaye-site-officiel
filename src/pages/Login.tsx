import { useState } from 'react';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import { useAppStore } from '../store/useAppStore';
import { authService } from '../services/api';
import { apiErrorMessage } from '../lib/apiErrors';
import { Lock, Mail, Eye, EyeOff } from 'lucide-react';

interface LoginLocationState {
  from?: string;
  resumeCheckout?: boolean;
}

export function Login() {
  const navigate = useNavigate();
  const location = useLocation();
  const setUser = useAppStore((state) => state.setUser);
  const { t } = useAppStore();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const response = await authService.login({
        email: email.trim(),
        password,
      });
      const payload = response as unknown as {
        data?: { user?: any; data?: any; id?: string };
        user?: any;
      };
      const user =
        payload?.data?.user ||
        payload?.data?.data ||
        payload?.user ||
        (payload?.data?.id ? payload.data : null);

      if (!user?.id) {
        throw new Error('Invalid response from server');
      }
      await setUser(user);

      const state = location.state as LoginLocationState | null;
      if (state?.from) {
        navigate(state.from, {
          replace: true,
          state: { resumeCheckout: state.resumeCheckout },
        });
      } else {
        navigate('/');
      }
    } catch (err: unknown) {
      setError(apiErrorMessage(err, t, 'login'));
    } finally {
      setLoading(false);
    }
  };

  const state = location.state as LoginLocationState | null;
  const registerTo = state?.from ? '/register' : '/register';

  return (
    <div className="min-h-[80vh] flex items-center justify-center py-12 px-4 sm:px-6 lg:px-8 bg-cream">
      <div className="max-w-md w-full space-y-8 bg-white p-8 sm:p-10 rounded-2xl shadow-sm border border-gray-100">
        <div className="text-center">
          <p className="text-xs font-black uppercase tracking-widest text-orange-600 mb-2">
            DJOR-GBAYE
          </p>
          <h1 className="text-3xl font-extrabold text-gray-900">{t('login')}</h1>
          <p className="mt-2 text-sm text-gray-500">{t('welcomeBack')}</p>
        </div>

        <form className="mt-8 space-y-6" onSubmit={handleLogin} noValidate>
          {error && (
            <div
              className="bg-red-50 text-red-600 p-3 rounded-lg text-sm text-center"
              role="alert"
            >
              {error}
            </div>
          )}

          <div className="space-y-4">
            <div className="relative">
              <Mail className="w-5 h-5 text-gray-400 absolute start-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="email"
                required
                autoComplete="email"
                aria-label={t('email')}
                className="w-full ps-11 pe-4 py-3 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 transition"
                placeholder={t('emailPlaceholder')}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>

            <div className="relative">
              <Lock className="w-5 h-5 text-gray-400 absolute start-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type={showPassword ? 'text' : 'password'}
                required
                autoComplete="current-password"
                aria-label={t('password')}
                className="w-full ps-11 pe-11 py-3 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 transition"
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={
                  showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'
                }
                aria-pressed={showPassword}
                className="absolute end-3 top-1/2 -translate-y-1/2 p-1 text-gray-400 hover:text-orange-600 transition"
              >
                {showPassword ? (
                  <EyeOff className="w-5 h-5" />
                ) : (
                  <Eye className="w-5 h-5" />
                )}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full flex justify-center py-3 px-4 border border-transparent text-sm font-bold rounded-xl text-white bg-orange-600 hover:bg-orange-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-orange-500 disabled:opacity-50 transition"
          >
            {loading ? t('signingIn') : t('login')}
          </button>
        </form>

        <div className="text-center text-sm space-y-3 mt-4">
          <div>
            {t('noAccount')}{' '}
            <Link
              to={registerTo}
              state={state?.from ? { from: state.from, resumeCheckout: state.resumeCheckout } : undefined}
              className="text-orange-600 font-bold hover:underline"
            >
              {t('createAccount')}
            </Link>
          </div>
          <div>
            <Link
              to="/forgot-password"
              className="text-gray-500 hover:text-orange-600 transition"
            >
              {t('forgotPassword')}
            </Link>
          </div>
          <div className="text-xs text-gray-400">{t('demoAccount')}</div>
        </div>
      </div>
    </div>
  );
}