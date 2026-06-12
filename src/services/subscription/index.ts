import { Platform } from 'react-native';
import Purchases, { LOG_LEVEL, PurchasesPackage } from 'react-native-purchases';
import { getSupabase } from '../../lib/supabase';
import { config, isRevenueCatConfigured, isSupabaseConfigured } from '../../lib/config';
import { PREMIUM_PLAN, PREMIUM_PRODUCT_ID, isPremiumActive } from '../../constants/subscription';
import { supabaseAuth } from '../supabase/auth';
import { SubscriptionPlan } from '../../types';

export type PurchaseResult = {
  success: boolean;
  planId?: string;
  error?: string;
};

let initialized = false;

async function initPurchases(userId?: string): Promise<boolean> {
  if (!isRevenueCatConfigured()) return false;
  if (initialized) {
    if (userId) await Purchases.logIn(userId);
    return true;
  }

  try {
    Purchases.setLogLevel(LOG_LEVEL.DEBUG);
    const apiKey = Platform.OS === 'ios'
      ? config.revenueCatIosKey
      : config.revenueCatAndroidKey;

    if (!apiKey) return false;

    Purchases.configure({ apiKey, appUserID: userId });
    initialized = true;
    return true;
  } catch {
    return false;
  }
}

async function syncSubscriptionToSupabase(userId: string): Promise<void> {
  if (!isSupabaseConfigured()) return;

  const sb = getSupabase();
  const customerInfo = await Purchases.getCustomerInfo();
  const entitlement = customerInfo.entitlements.active['premium'];
  const isActive = Boolean(entitlement);

  const expiresAt = entitlement?.expirationDate ?? null;

  await sb!.from('profiles').update({
    subscription_status: isActive ? 'active' : 'expired',
    subscription_expires_at: expiresAt,
  }).eq('id', userId);

  if (isActive) {
    await sb!.from('subscriptions').upsert({
      user_id: userId,
      product_id: PREMIUM_PRODUCT_ID,
      platform: Platform.OS === 'ios' ? 'ios' : 'android',
      status: 'active',
      price_monthly: PREMIUM_PLAN.priceMonthly,
      currency: PREMIUM_PLAN.currency,
      revenuecat_customer_id: customerInfo.originalAppUserId,
      expires_at: expiresAt,
    }, { onConflict: 'user_id,product_id' });
  }
}

export const subscriptionService = {
  plans: [PREMIUM_PLAN] as SubscriptionPlan[],

  async initialize(userId?: string): Promise<void> {
    await initPurchases(userId);
  },

  async getOfferings(): Promise<SubscriptionPlan[]> {
    return [PREMIUM_PLAN];
  },

  async getMonthlyPackage(): Promise<PurchasesPackage | null> {
    const ready = await initPurchases();
    if (!ready) return null;

    try {
      const offerings = await Purchases.getOfferings();
      const current = offerings.current;
      if (!current) return null;
      return (
        current.monthly ??
        current.availablePackages.find((p) => p.product.identifier === PREMIUM_PRODUCT_ID) ??
        current.availablePackages[0] ??
        null
      );
    } catch {
      return null;
    }
  },

  async purchase(userId: string): Promise<PurchaseResult> {
    const pkg = await this.getMonthlyPackage();

    if (pkg) {
      try {
        const { customerInfo } = await Purchases.purchasePackage(pkg);
        const active = Boolean(customerInfo.entitlements.active['premium']);
        if (active) {
          await syncSubscriptionToSupabase(userId);
          await supabaseAuth.updateProfile(userId, {
            subscriptionStatus: 'active',
            subscriptionExpiresAt: customerInfo.entitlements.active['premium']?.expirationDate ?? undefined,
          });
          return { success: true, planId: PREMIUM_PLAN.id };
        }
        return { success: false, error: 'Abonnement non activé' };
      } catch (e: unknown) {
        const err = e as { userCancelled?: boolean; message?: string };
        if (err.userCancelled) return { success: false, error: 'cancelled' };
        return { success: false, error: err.message ?? 'Erreur de paiement' };
      }
    }

    // Mode démo (Expo Go / dev sans RevenueCat)
    if (__DEV__) {
      const expires = new Date();
      expires.setMonth(expires.getMonth() + 1);
      await supabaseAuth.updateProfile(userId, {
        subscriptionStatus: 'active',
        subscriptionExpiresAt: expires.toISOString(),
      });
      if (isSupabaseConfigured()) {
        const sb = getSupabase();
        await sb!.from('subscriptions').upsert({
          user_id: userId,
          product_id: PREMIUM_PRODUCT_ID,
          platform: Platform.OS === 'ios' ? 'ios' : 'android',
          status: 'active',
          price_monthly: PREMIUM_PLAN.priceMonthly,
          currency: PREMIUM_PLAN.currency,
          expires_at: expires.toISOString(),
        }, { onConflict: 'user_id,product_id' });
      }
      return { success: true, planId: PREMIUM_PLAN.id };
    }

    return { success: false, error: 'Paiement indisponible. Utilisez un build natif.' };
  },

  async restorePurchases(userId: string): Promise<PurchaseResult> {
    const ready = await initPurchases(userId);
    if (!ready) {
      if (__DEV__) return this.purchase(userId);
      return { success: false, error: 'Restauration indisponible' };
    }

    try {
      const customerInfo = await Purchases.restorePurchases();
      const active = Boolean(customerInfo.entitlements.active['premium']);
      if (active) {
        await syncSubscriptionToSupabase(userId);
        return { success: true, planId: PREMIUM_PLAN.id };
      }
      return { success: false, error: 'Aucun abonnement trouvé' };
    } catch (e: unknown) {
      return { success: false, error: (e as Error).message };
    }
  },

  async checkSubscriptionStatus(
    status?: string,
    expiresAt?: string | null
  ): Promise<'active' | 'trial' | 'expired' | 'none'> {
    if (isPremiumActive(status, expiresAt)) {
      return status === 'trial' ? 'trial' : 'active';
    }
    return 'none';
  },
};
