export const ACCOUNT_ALREADY_EXISTS = 'ACCOUNT_ALREADY_EXISTS';

export function isAccountAlreadyExistsError(error: unknown): boolean {
  const err = error as { message?: string; code?: string };
  if (err.message === ACCOUNT_ALREADY_EXISTS) return true;

  const msg = err.message?.toLowerCase() ?? '';
  const code = err.code?.toLowerCase() ?? '';

  return (
    code === 'user_already_exists' ||
    msg.includes('already registered') ||
    msg.includes('already been registered') ||
    msg.includes('user already registered') ||
    msg.includes('email address is already registered') ||
    msg.includes('invalid login credentials')
  );
}
