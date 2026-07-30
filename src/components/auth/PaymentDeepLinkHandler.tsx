import { useEffect } from 'react';
import * as Linking from 'expo-linking';
import { useRouter } from 'expo-router';
import { isPaymentSuccessUrl, parsePaymentSuccessParams } from '../../lib/paymentDeepLink';

/** Ouvre login post-paiement si l'app est lancée via amplitude://payment-success ou amplitude://login?from_payment=1 */
export function PaymentDeepLinkHandler() {
  const router = useRouter();

  useEffect(() => {
    const handleUrl = (url: string | null) => {
      if (!url) return;

      if (isPaymentSuccessUrl(url)) {
        const { email } = parsePaymentSuccessParams(url);
        router.replace({
          pathname: '/payment-success',
          params: email ? { email } : undefined,
        });
        return;
      }

      if (!url.includes('login')) return;

      const { email } = parsePaymentSuccessParams(url);
      const params = new URLSearchParams(url.slice(url.indexOf('?') + 1));
      if (params.get('from_payment') !== '1') return;

      router.replace({
        pathname: '/(auth)/login',
        params: {
          from_payment: '1',
          ...(email ? { email } : {}),
        },
      });
    };

    void Linking.getInitialURL().then(handleUrl);
    const subscription = Linking.addEventListener('url', ({ url }) => handleUrl(url));
    return () => subscription.remove();
  }, [router]);

  return null;
}
