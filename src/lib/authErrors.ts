import type { TranslateFn } from '../i18n';
import { ACCOUNT_ALREADY_EXISTS, isAccountAlreadyExistsError } from './authAccountExists';

export function getAuthErrorMessage(error: unknown, t: TranslateFn): string {
  const err = error as { message?: string; name?: string; code?: string };

  if (err.message === ACCOUNT_ALREADY_EXISTS || isAccountAlreadyExistsError(error)) {
    return t('auth.alreadyRegistered');
  }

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

  if (err.message === 'Password already set') {
    return t('auth.passwordAlreadySet');
  }

  if (err.message === 'No active subscription') {
    return t('auth.noActiveSubscription');
  }

  if (err.message === 'Account not found') {
    return t('auth.accountNotFound');
  }

  if (err.message?.toLowerCase().includes('invalid login credentials')) {
    return t('auth.invalidCredentials');
  }

  if (err.message?.toLowerCase().includes('valid email')) {
    return t('auth.invalidEmail');
  }

  if (err.message === 'SESSION_REVOKED') {
    return t('auth.sessionRevokedBody');
  }

  if (err.message === 'AUTH_TIMEOUT') {
    return t('auth.requestTimeout');
  }

  if (err.message === 'Password too short') {
    return t('auth.passwordMin', { count: 6 });
  }

  if (err.message === 'Could not set password' || err.message === 'Could not reset password') {
    return t('auth.genericError');
  }

  const lower = err.message?.toLowerCase() ?? '';
  if (
    lower.includes('expired') ||
    lower.includes('invalid') ||
    lower.includes('already been used') ||
    lower.includes('code verifier')
  ) {
    return t('auth.resetLinkExpiredDetail');
  }

  if (err.message === 'DEVICE_CLAIM_FAILED' || err.message?.includes('Failed to claim device')) {
    return t('auth.deviceClaimFailed');
  }

  if (err.message?.includes('Failed to send a request to the Edge Function')) {
    return t('auth.edgeFunctionUnavailable');
  }

  if (err.message?.includes('Edge Function returned a non-2xx status code')) {
    return t('auth.edgeFunctionUnavailable');
  }

  return err.message ?? t('auth.genericError');
}
