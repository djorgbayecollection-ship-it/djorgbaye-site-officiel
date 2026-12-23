import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useAppStore } from '../store/useAppStore';
import { authService } from '../services/api';
import { apiErrorMessage } from '../lib/apiErrors';
import { Lock, Mail, User as UserIcon, Eye, EyeOff } from 'lucide-react';

interface AuthLocationState {
  from?: string;
  resumeCheckout?: boolean;
}

const registerSchema = z
  .object({
    fullName: z.string().trim().min(2, { message: 'fieldRequired' }),
    email: z.string().trim().email({ message: 'invalidEmail' }),
    password: z.string().min(8, { message: 'passwordTooShort' }),
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'passwordsNoMatch',
    path: ['confirmPassword'],
  });

type RegisterForm = z.infer<typeof registerSchema>;

export function Register() {
  const navigate = useNavigate();
  const location = useLocation();
  const setUser = useAppStore((state) => state.setUser);
  const language = useAppStore((state) => state.language);
  const t = useAppStore((state) => state.t);

  const [serverError, setServerError] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const routeState = location.state as AuthLocationState | null;

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegisterForm>({
    resolver: zodResolver(registerSchema),
    defaultValues: { fullName: '', email: '', password: '', confirmPassword: '' },
  });

  const onSubmit = async (data: RegisterForm) => {
    setServerError('');
    try {
      const response = await authService.register({
        fullName: data.fullName.trim(),
        email: data.email.trim(),
        password: data.password,
        preferredLang: language,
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
        throw new Error('Invalid response shape');
      }
      await setUser(user);

      if (routeState?.from) {
        navigate(routeState.from, {
          replace: true,
          state: { resumeCheckout: routeState.resumeCheckout },
        });
      } else {
        navigate('/');
      }
    } catch (error: unknown) {
      setServerError(apiErrorMessage(error, t, 'register'));
    }
  };

  const inputClass = (hasError: boolean, hasTrailingIcon = false) =>
    `w-full ps-11 ${hasTrailingIcon ? 'pe-11' : 'pe-4'} py-3 border rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 transition ${
      hasError ? 'border-red-300' : 'border-gray-200'
    }`;

  return (
    <div className="min-h-[80vh] flex items-center justify-center py-12 px-4 sm:px-6 lg:px-8 bg-cream">
      <div className="max-w-md w-full space-y-8 bg-white p-8 sm:p-10 rounded-2xl shadow-sm border border-gray-100">
        <div className="text-center">
          <p className="text-xs font-black uppercase tracking-widest text-orange-600 mb-2">
            DJOR-GBAYE
          </p>
          <h1 className="text-3xl font-extrabold text-gray-900">{t('registerTitle')}</h1>
          <p className="mt-2 text-sm text-gray-500">{t('registerSubtitle')}</p>
        </div>

        <form className="mt-8 space-y-5" onSubmit={handleSubmit(onSubmit)} noValidate>
          {serverError && (
            <div
              className="bg-red-50 text-red-600 p-3 rounded-lg text-sm text-center"
              role="alert"
            >
              {serverError}
            </div>
          )}

          <div className="space-y-4">
            <div>
              <div className="relative">
                <UserIcon className="w-5 h-5 text-gray-400 absolute start-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  autoComplete="name"
                  placeholder={t('fullName')}
                  aria-label={t('fullName')}
                  aria-invalid={Boolean(errors.fullName)}
                  className={inputClass(Boolean(errors.fullName))}
                  {...register('fullName')}
                />
              </div>
              {errors.fullName && (
                <p className="text-red-500 text-xs mt-1">
                  {t(errors.fullName.message as never)}
                </p>
              )}
            </div>

            <div>
              <div className="relative">
                <Mail className="w-5 h-5 text-gray-400 absolute start-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="email"
                  autoComplete="email"
                  placeholder={t('email')}
                  aria-label={t('email')}
                  aria-invalid={Boolean(errors.email)}
                  className={inputClass(Boolean(errors.email))}
                  {...register('email')}
                />
              </div>
              {errors.email && (
                <p className="text-red-500 text-xs mt-1">
                  {t(errors.email.message as never)}
                </p>
              )}
            </div>

            <div>
              <div className="relative">
                <Lock className="w-5 h-5 text-gray-400 absolute start-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  placeholder={t('password')}
                  aria-label={t('password')}
                  aria-invalid={Boolean(errors.password)}
                  className={inputClass(Boolean(errors.password), true)}
                  {...register('password')}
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
              {errors.password && (
                <p className="text-red-500 text-xs mt-1">
                  {t(errors.password.message as never)}
                </p>
              )}
            </div>

            <div>
              <div className="relative">
                <Lock className="w-5 h-5 text-gray-400 absolute start-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type={showConfirmPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  placeholder={t('confirmPassword')}
                  aria-label={t('confirmPassword')}
                  aria-invalid={Boolean(errors.confirmPassword)}
                  className={inputClass(Boolean(errors.confirmPassword), true)}
                  {...register('confirmPassword')}
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword((prev) => !prev)}
                  aria-label={
                    showConfirmPassword
                      ? 'Masquer la confirmation du mot de passe'
                      : 'Afficher la confirmation du mot de passe'
                  }
                  aria-pressed={showConfirmPassword}
                  className="absolute end-3 top-1/2 -translate-y-1/2 p-1 text-gray-400 hover:text-orange-600 transition"
                >
                  {showConfirmPassword ? (
                    <EyeOff className="w-5 h-5" />
                  ) : (
                    <Eye className="w-5 h-5" />
                  )}
                </button>
              </div>
              {errors.confirmPassword && (
                <p className="text-red-500 text-xs mt-1">
                  {t(errors.confirmPassword.message as never)}
                </p>
              )}
            </div>
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full flex justify-center py-3 px-4 border border-transparent text-sm font-bold rounded-xl text-white bg-orange-600 hover:bg-orange-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-orange-500 disabled:opacity-50 transition"
          >
            {isSubmitting ? t('creatingAccount') : t('register')}
          </button>
        </form>

        <div className="text-center text-sm text-gray-500">
          {t('alreadyHaveAccount')}{' '}
          <Link
            to="/login"
            state={
              routeState?.from
                ? { from: routeState.from, resumeCheckout: routeState.resumeCheckout }
                : undefined
            }
            className="text-orange-600 font-bold hover:underline"
          >
            {t('login')}
          </Link>
        </div>
      </div>
    </div>
  );
}