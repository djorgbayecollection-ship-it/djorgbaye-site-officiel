import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { authService } from '../services/api';
import { apiErrorMessage } from '../lib/apiErrors';
import { useAppStore } from '../store/useAppStore';
import { CheckCircle2, KeyRound, Lock, Eye, EyeOff } from 'lucide-react';

const resetSchema = z
  .object({
    password: z.string().min(8, { message: 'passwordTooShort' }),
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'passwordsNoMatch',
    path: ['confirmPassword'],
  });

type ResetForm = z.infer<typeof resetSchema>;

export function ResetPassword() {
  const t = useAppStore((state) => state.t);
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const [token, setToken] = useState(searchParams.get('token') ?? '');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [success, setSuccess] = useState(false);
  const [serverError, setServerError] = useState('');

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ResetForm>({
    resolver: zodResolver(resetSchema),
    defaultValues: { password: '', confirmPassword: '' },
  });

  const onSubmit = async (data: ResetForm) => {
    setServerError('');
    const trimmedToken = token.trim();
    if (!trimmedToken) {
      setServerError(t('resetTokenMissing'));
      return;
    }
    try {
      await authService.resetPassword({
        token: trimmedToken,
        newPassword: data.password,
      });
      setSuccess(true);
      setTimeout(() => navigate('/login'), 2000);
    } catch (error: unknown) {
      setServerError(apiErrorMessage(error, t, 'reset'));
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
          <h1 className="text-3xl font-extrabold text-gray-900">
            {t('resetPasswordTitle')}
          </h1>
          <p className="mt-2 text-sm text-gray-500">{t('resetPasswordSubtitle')}</p>
        </div>

        {success ? (
          <div className="text-center py-4">
            <CheckCircle2 className="w-14 h-14 text-orange-600 mx-auto mb-4" />
            <p className="text-gray-700 font-medium" role="status">
              {t('resetPasswordSuccess')}
            </p>
            <Link
              to="/login"
              className="inline-block mt-6 text-orange-600 font-bold hover:underline"
            >
              {t('backToLogin')}
            </Link>
          </div>
        ) : (
          <form className="mt-8 space-y-5" onSubmit={handleSubmit(onSubmit)} noValidate>
            {serverError && (
              <div
                className="bg-red-50 text-red-600 p-3 rounded-lg text-sm text-center"
                role="alert"
              >
                {serverError}
              </div>
            )}

            <div>
              <label
                htmlFor="resetToken"
                className="block text-sm font-medium text-gray-700 mb-1"
              >
                {t('resetTokenLabel')}
              </label>
              <div className="relative">
                <KeyRound className="w-5 h-5 text-gray-400 absolute start-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="resetToken"
                  type="text"
                  dir="ltr"
                  autoComplete="one-time-code"
                  spellCheck={false}
                  value={token}
                  onChange={(event) => setToken(event.target.value)}
                  placeholder={t('resetTokenPlaceholder')}
                  aria-describedby="resetTokenHint"
                  className={`${inputClass(false)} text-start`}
                />
              </div>
              <p id="resetTokenHint" className="text-xs text-gray-500 mt-1">
                {t('resetTokenHint')}
              </p>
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

            <button
              type="submit"
              disabled={isSubmitting || !token.trim()}
              className="w-full flex justify-center py-3 px-4 text-sm font-bold rounded-xl text-white bg-orange-600 hover:bg-orange-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-orange-500 disabled:opacity-50 transition"
            >
              {isSubmitting ? t('resetting') : t('resetPassword')}
            </button>
          </form>
        )}

        <div className="text-center text-sm">
          <Link to="/login" className="text-orange-600 font-bold hover:underline">
            {t('backToLogin')}
          </Link>
        </div>
      </div>
    </div>
  );
}