import { useWindowDimensions } from 'react-native';

export const TABLET_BREAKPOINT = 768;
export const SIDEBAR_WIDTH = 72;

export function useResponsive() {
  const { width, height } = useWindowDimensions();
  const isTablet = width >= TABLET_BREAKPOINT;
  const isLandscape = width > height;
  return { isTablet, isLandscape, screenWidth: width, screenHeight: height };
}
