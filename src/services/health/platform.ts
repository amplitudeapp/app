import Constants, { ExecutionEnvironment } from 'expo-constants';
import { NativeModules, Platform } from 'react-native';

export function isExpoGo(): boolean {
  return Constants.executionEnvironment === ExecutionEnvironment.StoreClient;
}

export function isNativeIosBuild(): boolean {
  return Platform.OS === 'ios' && !isExpoGo();
}

export function hasAppleHealthNativeModule(): boolean {
  return Boolean(NativeModules.AppleHealthKit);
}
