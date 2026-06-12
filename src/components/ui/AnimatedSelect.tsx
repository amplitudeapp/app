import React, { useEffect, useRef } from 'react';
import {
  Pressable,
  StyleSheet,
  ViewStyle,
  StyleProp,
  PressableProps,
} from 'react-native';
import Animated, {
  Easing,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import {
  liquidIndicatorSpring,
  liquidPressSpring,
  liquidSpringBouncy,
  liquidSpringSoft,
} from '../../lib/motion';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

type AnimatedSelectProps = PressableProps & {
  selected?: boolean;
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  selectedStyle?: StyleProp<ViewStyle>;
  selectionHaptic?: boolean;
  pressScale?: number;
  /** Rebond à la sélection (désactivé pour pastilles avec halo) */
  selectionPop?: boolean;
};

export function AnimatedSelect({
  selected = false,
  children,
  style,
  selectedStyle,
  selectionHaptic = true,
  pressScale = 0.93,
  selectionPop = true,
  onPress,
  onPressIn,
  onPressOut,
  disabled,
  ...rest
}: AnimatedSelectProps) {
  const pressed = useSharedValue(0);
  const selectProgress = useSharedValue(selected ? 1 : 0);
  const pop = useSharedValue(1);
  const mounted = useRef(false);

  useEffect(() => {
    if (!mounted.current) {
      mounted.current = true;
      selectProgress.value = selected ? 1 : 0;
      pop.value = 1;
      return;
    }

    selectProgress.value = withSpring(selected ? 1 : 0, liquidSpringSoft);
    if (selected) {
      if (selectionPop) {
        pop.value = withSequence(
          withSpring(1.08, liquidSpringBouncy),
          withSpring(0.98, liquidSpringSoft),
          withSpring(1, liquidSpringSoft)
        );
      }
      if (selectionHaptic && !disabled) {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
      }
    } else {
      pop.value = withSpring(1, liquidSpringSoft);
    }
  }, [selected, selectProgress, pop, selectionHaptic, selectionPop, disabled]);

  const animatedStyle = useAnimatedStyle(() => {
    const pressShrink = interpolate(pressed.value, [0, 1], [1, pressScale]);
    const selectLift = selectionPop
      ? interpolate(selectProgress.value, [0, 1], [1, 1.035])
      : 1;
    const popScale = selectionPop ? pop.value : 1;
    return {
      transform: [{ scale: pressShrink * selectLift * popScale }],
    };
  });

  return (
    <AnimatedPressable
      disabled={disabled}
      onPress={onPress}
      onPressIn={(e) => {
        pressed.value = withSpring(1, liquidPressSpring);
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        pressed.value = withSpring(0, liquidPressSpring);
        onPressOut?.(e);
      }}
      style={[style, selected && selectedStyle, animatedStyle]}
      {...rest}
    >
      {children}
    </AnimatedPressable>
  );
}

type LiquidIndicatorProps = {
  activeIndex: number;
  itemWidth: number;
  height: number;
  color: string;
  radius: number;
  horizontalPadding?: number;
  top?: number;
};

/** Pastille qui glisse sous l’élément actif */
export function LiquidIndicator({
  activeIndex,
  itemWidth,
  height,
  color,
  radius,
  horizontalPadding = 0,
  top = 0,
}: LiquidIndicatorProps) {
  const index = useSharedValue(activeIndex);
  const stretch = useSharedValue(1);

  useEffect(() => {
    stretch.value = withSequence(
      withSpring(1.12, liquidSpringBouncy),
      withSpring(1, liquidIndicatorSpring)
    );
    index.value = withSpring(activeIndex, liquidIndicatorSpring);
  }, [activeIndex, index, stretch]);

  const indicatorStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: index.value * itemWidth + horizontalPadding },
      { scaleX: stretch.value },
    ],
  }));

  if (itemWidth <= 0) return null;

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.indicator,
        {
          width: itemWidth - horizontalPadding * 2,
          height,
          top,
          borderRadius: radius,
          backgroundColor: color,
        },
        indicatorStyle,
      ]}
    />
  );
}

type FlexLiquidIndicatorProps = {
  x: number;
  width: number;
  height: number;
  color: string;
  radius: number;
  top?: number;
};

/** Pastille liquide qui suit la position mesurée d’un élément (largeurs variables) */
export function FlexLiquidIndicator({
  x,
  width,
  height,
  color,
  radius,
  top = 0,
}: FlexLiquidIndicatorProps) {
  const xVal = useSharedValue(x);
  const wVal = useSharedValue(width);
  const squash = useSharedValue(1);

  useEffect(() => {
    xVal.value = withSpring(x, liquidIndicatorSpring);
    wVal.value = withSpring(width, liquidIndicatorSpring);
    // Squash court en parallèle du glissement (pas de ressort lent bloquant)
    squash.value = withSequence(
      withTiming(0.9, { duration: 45, easing: Easing.out(Easing.quad) }),
      withTiming(1, { duration: 85, easing: Easing.out(Easing.cubic) })
    );
  }, [x, width, xVal, wVal, squash]);

  const indicatorStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: xVal.value }, { scaleY: squash.value }],
    width: wVal.value,
  }));

  if (width <= 0) return null;

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.indicator,
        {
          height,
          top,
          borderRadius: radius,
          backgroundColor: color,
        },
        indicatorStyle,
      ]}
    />
  );
}

const styles = StyleSheet.create({
  indicator: {
    position: 'absolute',
    left: 0,
    top: 0,
  },
});
