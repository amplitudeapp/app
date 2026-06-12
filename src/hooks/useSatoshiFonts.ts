import { useFonts } from 'expo-font';

export function useSatoshiFonts() {
  return useFonts({
    'Satoshi-Light': require('../../assets/fonts/satoshi/Satoshi-Light.otf'),
    'Satoshi-Regular': require('../../assets/fonts/satoshi/Satoshi-Regular.otf'),
    'Satoshi-Medium': require('../../assets/fonts/satoshi/Satoshi-Medium.otf'),
    'Satoshi-Bold': require('../../assets/fonts/satoshi/Satoshi-Bold.otf'),
    'Satoshi-Black': require('../../assets/fonts/satoshi/Satoshi-Black.otf'),
  });
}
