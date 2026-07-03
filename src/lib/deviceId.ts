import { Platform } from 'react-native';
import Constants from 'expo-constants';
import * as SecureStore from 'expo-secure-store';

const DEVICE_ID_KEY = 'amplitude_device_id';

function generateUuid(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (char) => {
    const random = (Math.random() * 16) | 0;
    const value = char === 'x' ? random : (random & 0x3) | 0x8;
    return value.toString(16);
  });
}

export async function getDeviceId(): Promise<string> {
  const existing = await SecureStore.getItemAsync(DEVICE_ID_KEY);
  if (existing && existing.length >= 8) return existing;

  const next = generateUuid();
  await SecureStore.setItemAsync(DEVICE_ID_KEY, next);
  return next;
}

export function getDeviceLabel(): string {
  const model =
    Constants.deviceName ??
    Constants.platform?.ios?.model ??
    Constants.platform?.android?.model ??
    Platform.OS;
  return `${model} (${Platform.OS})`;
}
