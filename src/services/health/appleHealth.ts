import { NativeModules } from 'react-native';
import RNHealth from 'react-native-health';
import { hasAppleHealthNativeModule } from './platform';
import type { HealthWorkout } from './types';

type HealthKitModule = typeof RNHealth;

function getNativeHealthKit(): HealthKitModule | null {
  if (!hasAppleHealthNativeModule()) return null;
  const native = NativeModules.AppleHealthKit as HealthKitModule | undefined;
  if (!native?.initHealthKit) return null;
  return Object.assign(native, { Constants: RNHealth.Constants });
}

function getHealthPermissions(kit: HealthKitModule) {
  return {
    permissions: {
      read: [kit.Constants.Permissions.Workout],
      write: [kit.Constants.Permissions.Workout],
    },
  };
}

function normalizeHealthError(error: unknown): string {
  if (typeof error === 'string') return error;
  if (typeof error === 'object' && error !== null) {
    const candidate = error as { message?: string; userInfo?: { NSLocalizedDescription?: string } };
    if (candidate.message) return candidate.message;
    if (candidate.userInfo?.NSLocalizedDescription) return candidate.userInfo.NSLocalizedDescription;
  }
  return 'HEALTHKIT_INIT_FAILED';
}

let initialized = false;

function promisify<T>(
  fn: (cb: (error: string | object | null | undefined, result: T) => void) => void
): Promise<T> {
  return new Promise((resolve, reject) => {
    fn((error, result) => {
      if (error != null && error !== '') {
        reject(new Error(normalizeHealthError(error)));
        return;
      }
      resolve(result);
    });
  });
}

async function ensureInitialized(): Promise<{ ok: true } | { ok: false; error: string }> {
  if (initialized) return { ok: true };

  const kit = getNativeHealthKit();
  if (!kit) {
    return { ok: false, error: 'NATIVE_MODULE_MISSING' };
  }

  try {
    const available = await promisify<boolean>((cb) => kit.isAvailable(cb));
    if (!available) {
      return { ok: false, error: 'HEALTHKIT_UNAVAILABLE' };
    }

    await promisify((cb) => kit.initHealthKit(getHealthPermissions(kit), cb));
    initialized = true;
    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : 'HEALTHKIT_INIT_FAILED',
    };
  }
}

export async function isAppleHealthAvailable(): Promise<boolean> {
  const kit = getNativeHealthKit();
  if (!kit) return false;

  try {
    return await promisify<boolean>((cb) => kit.isAvailable(cb));
  } catch {
    return false;
  }
}

export async function requestAppleHealthPermissions(): Promise<{
  granted: boolean;
  error?: string;
}> {
  const result = await ensureInitialized();
  if (result.ok) return { granted: true };
  return { granted: false, error: result.error };
}

export async function saveAppleHealthWorkout(workout: HealthWorkout): Promise<void> {
  const kit = getNativeHealthKit();
  const ready = await ensureInitialized();
  if (!ready.ok || !kit) return;

  const options = {
    type: kit.Constants.Activities.Flexibility,
    startDate: workout.startDate.toISOString(),
    endDate: workout.endDate.toISOString(),
    ...(workout.calories != null && workout.calories > 0
      ? {
          energyBurned: workout.calories,
          energyBurnedUnit: kit.Constants.Units.calorie,
        }
      : {}),
  };

  await promisify((cb) => kit.saveWorkout(options, cb));
}
