export const PAYMENT_SUCCESS_WEB_REDIRECT = 'https://www.amplitudeapp.fr/payment-success';
export const PAYMENT_SUCCESS_DEEP_LINK = 'amplitude://payment-success';
export const APP_STORE_URL = 'https://apps.apple.com/app/id6781705229';
/** À renseigner quand l’app Android sera publiée */
export const PLAY_STORE_URL: string | null = null;

export function isPaymentSuccessUrl(url: string): boolean {
  if (!url) return false;
  return url.includes('payment-success');
}

export function parsePaymentSuccessParams(url: string): { email?: string } {
  try {
    const queryIndex = url.indexOf('?');
    if (queryIndex < 0) return {};
    const params = new URLSearchParams(url.slice(queryIndex + 1));
    const email = params.get('email')?.trim();
    return email ? { email } : {};
  } catch {
    return {};
  }
}
