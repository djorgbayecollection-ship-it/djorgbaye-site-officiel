import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { api, authService } from '../services/api';
import { apiErrorMessage } from '../lib/apiErrors';
import { useAppStore } from '../store/useAppStore';
import { CheckCircle2, Mail } from 'lucide-react';

const forgotSchema = z.object({
  email: z.string().trim().email({ message: 'invalidEmail' }),
});

type ForgotForm = z.infer<typeof forgotSchema>;

async function requestPasswordReset(email: string): Promise<void> {
  if (typeof authService.forgotPassword === 'function') {
    await authService.forgotPassword(email);
    return;
  }

  const baseUrl = String(api.defaults.baseURL ?? '').replace(/\/+$/, '');
  const endpoint = baseUrl.endsWith('/api/v1')
    ? '/auth/forgot-password'
    : '/api/v1/auth/forgot-password';
  await api.post(endpoint, { email });
}

export function ForgotPassword() {
  const t = useAppStore((state) => state.t);
  const [sentEmail, setSentEmail] = useState<string | null>(null);
  const [serverError, setServerError] = useState('');

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ForgotForm>({
    resolver: zodResolver(forgotSchema),
    defaultValues: { email: '' },
  });

  const onSubmit = async (data: ForgotForm) => {
    setServerError('');
    const normalizedEmail = data.email.trim().toLowerCase();
    try {
      await requestPasswordReset(normalizedEmail);
      setSentEmail(normalizedEmail);
    } catch (error: unknown) {
      setServerError(apiErrorMessage(error, t, 'forgot'));
    }
  };

  return (
    <div className="min-h-[80vh] flex items-center justify-center py-12 px-4 sm:px-6 lg:px-8 bg-cream">
      <div className="max-w-md w-full space-y-8 bg-white p-8 sm:p-10 rounded-2xl shadow-sm border border-gray-100">
        <div className="text-center">
          <p className="text-xs font-black uppercase tracking-widest text-orange-600 mb-2">
            DJOR-GBAYE
          </p>
          <h1 className="text-3xl font-extrabold text-gray-900">
            {t('forgotPasswordTitle')}
          </h1>
          <p className="mt-2 text-sm text-gray-500">{t('forgotPasswordSubtitle')}</p>
        </div>

        {sentEmail ? (
          <div className="text-center py-4 space-y-4">
            <CheckCircle2 className="w-14 h-14 text-orange-600 mx-auto" />
            <p className="text-gray-700 font-medium" role="status">
              {t('forgotPasswordSent')}
            </p>
            <p className="text-xs text-gray-500 break-all">{sentEmail}</p>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => setSentEmail(null)}
                className="px-4 py-2.5 text-sm font-semibold rounded-xl border border-gray-200 text-gray-700 hover:bg-gray-50 transition"
              >
                {t('sendResetLink')}
              </button>
              <Link
                to="/login"
                className="px-5 py-2.5 text-sm font-bold rounded-xl bg-orange-600 text-white hover:bg-orange-700 transition"
              >
                {t('backToLogin')}
              </Link>
            </div>
          </div>
        ) : (
          <>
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
                <div className="relative">
                  <Mail className="w-5 h-5 text-gray-400 absolute start-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="email"
                    autoComplete="email"
                    placeholder={t('email')}
                    aria-label={t('email')}
                    aria-invalid={Boolean(errors.email)}
                    className={`w-full ps-11 pe-4 py-3 border rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 transition ${
                      errors.email ? 'border-red-300' : 'border-gray-200'
                    }`}
                    {...register('email')}
                  />
                </div>
                {errors.email && (
                  <p className="text-red-500 text-xs mt-1">
                    {t(errors.email.message as never)}
                  </p>
                )}
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full flex justify-center py-3 px-4 text-sm font-bold rounded-xl text-white bg-orange-600 hover:bg-orange-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-orange-500 disabled:opacity-50 transition"
              >
                {isSubmitting ? t('sending') : t('sendResetLink')}
              </button>
            </form>

            <div className="text-center text-sm">
              <Link to="/login" className="text-orange-600 font-bold hover:underline">
                {t('backToLogin')}
              </Link>
            </div>
          </>
        )}
      </div>
    </div>
  );
}