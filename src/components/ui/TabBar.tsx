import React, { useState } from 'react';
import { View, Text, StyleSheet, LayoutChangeEvent } from 'react-native';
import { spacing, radius, typography } from '../../theme';
import { AppColors } from '../../theme/colors';
import type { AppShadows } from '../../theme/shadows';
import { useThemedStyles } from '../../hooks/useThemedStyles';
import { useTheme } from '../../context/ThemeContext';
import { AnimatedSelect, LiquidIndicator } from './AnimatedSelect';

type TabBarProps<T extends string> = {
  tabs: { key: T; label: string }[];
  active: T;
  onChange: (key: T) => void;
};

const TAB_INSET = spacing.xs;
const TAB_HEIGHT = 40;

export function TabBar<T extends string>({ tabs, active, onChange }: TabBarProps<T>) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useTheme();
  const [barWidth, setBarWidth] = useState(0);
  const activeIndex = Math.max(0, tabs.findIndex((t) => t.key === active));
  const tabWidth = barWidth > 0 ? barWidth / tabs.length : 0;

  return (
    <View
      style={styles.container}
      onLayout={(e: LayoutChangeEvent) => setBarWidth(e.nativeEvent.layout.width)}
    >
      {tabWidth > 0 && (
        <LiquidIndicator
          activeIndex={activeIndex}
          itemWidth={tabWidth}
          height={TAB_HEIGHT}
          color={colors.tabBarActivePillBg}
          radius={radius.full}
          horizontalPadding={TAB_INSET}
          top={TAB_INSET}
        />
      )}
      {tabs.map((tab, index) => {
        const isActive = tab.key === active;
        return (
          <AnimatedSelect
            key={tab.key}
            selected={isActive}
            selectionHaptic={index !== activeIndex}
            onPress={() => onChange(tab.key)}
            style={[styles.tab, { height: TAB_HEIGHT }]}
            accessibilityRole="tab"
            accessibilityState={{ selected: isActive }}
          >
            <Text style={[styles.label, isActive && styles.labelActive]}>{tab.label}</Text>
          </AnimatedSelect>
        );
      })}
    </View>
  );
}

function createStyles(colors: AppColors, _shadows: AppShadows) {
  return StyleSheet.create({
    container: {
      flexDirection: 'row',
      backgroundColor: colors.tabBarContainerBg,
      borderRadius: radius.full,
      padding: TAB_INSET,
      marginBottom: spacing.lg,
      position: 'relative',
      overflow: 'hidden',
    },
    tab: {
      flex: 1,
      borderRadius: radius.full,
      alignItems: 'center',
      justifyContent: 'center',
      zIndex: 1,
    },
    label: {
      ...typography.label,
      color: colors.textMuted,
      fontSize: 13,
    },
    labelActive: {
      color: colors.textInverse,
      fontFamily: 'Satoshi-Bold',
    },
  });
}
