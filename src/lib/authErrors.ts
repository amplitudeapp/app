import type { TranslateFn } from '../i18n';

export function getAuthErrorMessage(error: unknown, t: TranslateFn): string {
  const err = error as { message?: string; name?: string; code?: string };

  if (err.message === 'EMAIL_CONFIRMATION_REQUIRED') {
    return t('auth.emailConfirmRequired');
  }

  if (err.name === 'AuthWeakPasswordError' || err.message?.includes('at least 6 characters')) {
    return t('auth.weakPassword');
  }

  if (
    err.message?.toLowerCase().includes('already registered') ||
    err.message?.toLowerCase().includes('already been registered')
  ) {
    return t('auth.alreadyRegistered');
  }

  if (err.message?.toLowerCase().includes('invalid login credentials')) {
    return t('auth.invalidCredentials');
  }

  if (err.message?.toLowerCase().includes('valid email')) {
    return t('auth.invalidEmail');
  }

  return err.message ?? t('auth.genericError');
}
