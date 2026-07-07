import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, StyleSheet, LayoutChangeEvent, LayoutRectangle } from 'react-native';
import { BlurView } from 'expo-blur';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { radius, spacing, typography } from '../../theme';
import { AppColors } from '../../theme/colors';
import type { AppShadows } from '../../theme/shadows';
import { useThemedStyles } from '../../hooks/useThemedStyles';
import { useTheme } from '../../context/ThemeContext';
import { useResponsive, SIDEBAR_WIDTH } from '../../hooks/useResponsive';
import { AnimatedSelect, FlexLiquidIndicator } from './AnimatedSelect';

interface TabRoute {
  key: string;
  name: string;
}

type TabLayout = { x: number; width: number };

/** Onglets masqués (route conservée, ex. réactivation plus tard) */
const HIDDEN_TAB_NAMES = new Set<string>([]);

const TAB_ICONS: Record<string, keyof typeof Ionicons.glyphMap> = {
  index: 'home',
  programs: 'grid',
  calendar: 'calendar',
  progress: 'bar-chart',
  community: 'people',
};

const TAB_INSET = spacing.xs;
const TAB_HEIGHT = 48;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function FloatingTabBar({ state, descriptors, navigation }: any) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { isTablet } = useResponsive();
  const layoutsRef = useRef<Record<string, TabLayout>>({});
  const [activeLayout, setActiveLayout] = useState<TabLayout>({ x: 0, width: 0 });

  const visibleRoutes = state.routes.filter(
    (route: TabRoute) => !HIDDEN_TAB_NAMES.has(route.name)
  );
  const focusedKey = state.routes[state.index]?.key;

  const syncActiveLayout = useCallback((key?: string) => {
    if (!key) return;
    const layout = layoutsRef.current[key];
    if (layout) setActiveLayout(layout);
  }, []);

  useEffect(() => {
    syncActiveLayout(focusedKey);
  }, [focusedKey, syncActiveLayout]);

  const handleTabLayout = useCallback(
    (key: string, layout: LayoutRectangle) => {
      layoutsRef.current[key] = { x: layout.x, width: layout.width };
      if (key === focusedKey) {
        setActiveLayout({ x: layout.x, width: layout.width });
      }
    },
    [focusedKey]
  );

  if (isTablet) {
    return (
      <View
        style={[
          styles.sidebarWrapper,
          { paddingTop: insets.top + spacing.lg, paddingBottom: Math.max(insets.bottom, spacing.lg) },
        ]}
      >
        {visibleRoutes.map((route: TabRoute) => {
          const { options } = descriptors[route.key];
          const isFocused = focusedKey === route.key;
          const iconName = TAB_ICONS[route.name] ?? 'ellipse';

          const onPress = () => {
            const event = navigation.emit({
              type: 'tabPress',
              target: route.key,
              canPreventDefault: true,
            });
            if (!isFocused && !event.defaultPrevented) {
              navigation.navigate(route.name);
            }
          };

          return (
            <AnimatedSelect
              key={route.key}
              selected={isFocused}
              selectionHaptic={!isFocused}
              selectionPop={false}
              onPress={onPress}
              style={[styles.sidebarTab, isFocused ? styles.sidebarTabActive : styles.sidebarTabInactive]}
              accessibilityRole="button"
              accessibilityState={{ selected: isFocused }}
              accessibilityLabel={options.title}
            >
              <Ionicons
                name={iconName}
                size={22}
                color={isFocused ? colors.navActiveContent : colors.textMuted}
              />
            </AnimatedSelect>
          );
        })}
      </View>
    );
  }

  return (
    <View style={[styles.wrapper, { paddingBottom: Math.max(insets.bottom, spacing.sm) }]}>
      <View style={styles.barShadow}>
      <BlurView intensity={24} tint="dark" style={styles.bar}>
        <FlexLiquidIndicator
          x={activeLayout.x}
          width={activeLayout.width}
          height={TAB_HEIGHT}
          color={colors.navActiveBg}
          radius={radius.full}
          top={TAB_INSET}
        />
        {visibleRoutes.map((route: TabRoute) => {
          const { options } = descriptors[route.key];
          const isFocused = focusedKey === route.key;
          const iconName = TAB_ICONS[route.name] ?? 'ellipse';

          const onPress = () => {
            const event = navigation.emit({
              type: 'tabPress',
              target: route.key,
              canPreventDefault: true,
            });
            if (!isFocused && !event.defaultPrevented) {
              navigation.navigate(route.name);
            }
          };

          return (
            <View
              key={route.key}
              collapsable={false}
              onLayout={(e: LayoutChangeEvent) =>
                handleTabLayout(route.key, e.nativeEvent.layout)
              }
            >
              <AnimatedSelect
                selected={isFocused}
                selectionHaptic={!isFocused}
                selectionPop={false}
                onPress={onPress}
                style={[styles.tab, isFocused ? styles.tabActive : styles.tabInactive]}
                accessibilityRole="button"
                accessibilityState={{ selected: isFocused }}
                accessibilityLabel={options.title}
              >
                <Ionicons
                  name={iconName}
                  size={20}
                  color={isFocused ? colors.navActiveContent : colors.textMuted}
                />
                {isFocused ? (
                  <Animated.Text
                    entering={FadeIn.duration(220)}
                    exiting={FadeOut.duration(160)}
                    style={styles.tabLabel}
                    numberOfLines={1}
                  >
                    {options.title}
                  </Animated.Text>
                ) : null}
              </AnimatedSelect>
            </View>
          );
        })}
      </BlurView>
      </View>
    </View>
  );
}

function createStyles(colors: AppColors, shadows: AppShadows) {
  return StyleSheet.create({
    wrapper: {
      position: 'absolute',
      bottom: 0,
      left: 0,
      right: 0,
      alignItems: 'center',
      paddingHorizontal: spacing.lg,
    },
    barShadow: {
      borderRadius: radius.xxl,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 8 },
      shadowOpacity: 0.18,
      shadowRadius: 20,
      elevation: 6,
    },
    bar: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: 'rgba(22, 22, 22, 0.55)',
      borderRadius: radius.xxl,
      paddingVertical: TAB_INSET,
      paddingHorizontal: TAB_INSET,
      gap: spacing.xs,
      position: 'relative',
      overflow: 'hidden',
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: 'rgba(255, 255, 255, 0.08)',
    },
    tab: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      height: TAB_HEIGHT,
      borderRadius: radius.full,
      gap: spacing.sm,
      zIndex: 1,
    },
    tabInactive: {
      width: 48,
    },
    tabActive: {
      paddingHorizontal: spacing.lg,
    },
    tabLabel: {
      ...typography.label,
      fontFamily: 'Satoshi-Bold',
      fontSize: 14,
      color: colors.navActiveContent,
    },
    sidebarWrapper: {
      position: 'absolute',
      left: 0,
      top: 0,
      bottom: 0,
      width: SIDEBAR_WIDTH,
      backgroundColor: colors.tabBar,
      alignItems: 'center',
      gap: spacing.xs,
      borderRightWidth: 1,
      borderRightColor: colors.borderSubtle,
      ...shadows.lg,
    },
    sidebarTab: {
      width: 48,
      height: 48,
      borderRadius: radius.full,
      alignItems: 'center',
      justifyContent: 'center',
    },
    sidebarTabActive: {
      backgroundColor: colors.navActiveBg,
    },
    sidebarTabInactive: {},
  });
}
