import React, { useCallback, useMemo, useState } from 'react';
import { View, Text, Image, StyleSheet, LayoutChangeEvent } from 'react-native';
import Svg, { Line, Circle } from 'react-native-svg';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { useSharedValue, runOnJS } from 'react-native-reanimated';
import {
  angleAtVertex,
  formatAngle,
  type AnglePreset,
  type Point2,
} from '../../lib/angleMeasure';
import { spacing, radius, typography } from '../../theme';
import { AppColors } from '../../theme/colors';
import { useThemedStyles } from '../../hooks/useThemedStyles';
import { useTheme } from '../../context/ThemeContext';
import { useTranslation } from '../../context/LocaleContext';

type LayoutSize = { width: number; height: number };

type Props = {
  imageUri: string;
  preset: AnglePreset;
  onAngleChange?: (angle: number) => void;
  onPointsChange?: (points: [Point2, Point2, Point2]) => void;
};

const POINT_LABELS = ['A', 'B', 'C'] as const;

function clamp01(v: number) {
  return Math.min(1, Math.max(0, v));
}

function DraggablePoint({
  index,
  label,
  hint,
  color,
  layout,
  point,
  onMove,
}: {
  index: number;
  label: string;
  hint: string;
  color: string;
  layout: LayoutSize;
  point: Point2;
  onMove: (index: number, next: Point2) => void;
}) {
  const styles = useThemedStyles(createStyles);
  const startX = useSharedValue(point.x);
  const startY = useSharedValue(point.y);

  const applyMove = useCallback(
    (nx: number, ny: number) => {
      onMove(index, { x: clamp01(nx), y: clamp01(ny) });
    },
    [index, onMove]
  );

  const pan = Gesture.Pan()
    .onStart(() => {
      startX.value = point.x;
      startY.value = point.y;
    })
    .onUpdate((e) => {
      if (layout.width <= 0 || layout.height <= 0) return;
      const nx = startX.value + e.translationX / layout.width;
      const ny = startY.value + e.translationY / layout.height;
      runOnJS(applyMove)(nx, ny);
    });

  const left = point.x * layout.width - 18;
  const top = point.y * layout.height - 18;

  return (
    <GestureDetector gesture={pan}>
      <Animated.View style={[styles.pointHit, { left, top }]}>
        <View style={[styles.point, { borderColor: color }]}>
          <Text style={[styles.pointLetter, { color }]}>{label}</Text>
        </View>
        <Text style={styles.pointHint} numberOfLines={2}>
          {hint}
        </Text>
      </Animated.View>
    </GestureDetector>
  );
}

export function AngleMeasureEditor({ imageUri, preset, onAngleChange, onPointsChange }: Props) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useTheme();
  const { t } = useTranslation();
  const [layout, setLayout] = useState<LayoutSize>({ width: 0, height: 0 });
  const [points, setPoints] = useState<[Point2, Point2, Point2]>(() => [...preset.defaultPoints]);

  const angle = useMemo(
    () => angleAtVertex(points[0], points[1], points[2]),
    [points]
  );

  React.useEffect(() => {
    onAngleChange?.(angle);
    onPointsChange?.(points);
  }, [angle, points, onAngleChange, onPointsChange]);

  const handleMove = useCallback((index: number, next: Point2) => {
    setPoints((prev) => {
      const copy: [Point2, Point2, Point2] = [...prev];
      copy[index] = next;
      return copy;
    });
  }, []);

  const onLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    setLayout({ width, height });
  };

  const toPx = (p: Point2) => ({
    x: p.x * layout.width,
    y: p.y * layout.height,
  });

  const [a, b, c] = points.map(toPx);
  const pointColors = [colors.coral, colors.accent, colors.success];

  return (
    <View>
      <View style={styles.canvas} onLayout={onLayout}>
        <Image source={{ uri: imageUri }} style={styles.image} resizeMode="contain" />
        {layout.width > 0 ? (
          <Svg
            width={layout.width}
            height={layout.height}
            style={StyleSheet.absoluteFill}
            pointerEvents="none"
          >
            <Line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={colors.accent} strokeWidth={2} />
            <Line x1={b.x} y1={b.y} x2={c.x} y2={c.y} stroke={colors.accent} strokeWidth={2} />
            <Circle cx={b.x} cy={b.y} r={28} stroke={colors.accent} strokeWidth={1.5} fill="none" opacity={0.35} />
          </Svg>
        ) : null}
        {layout.width > 0
          ? points.map((pt, i) => (
              <DraggablePoint
                key={POINT_LABELS[i]}
                index={i}
                label={POINT_LABELS[i]}
                hint={preset.pointLabels[i]}
                color={pointColors[i]}
                layout={layout}
                point={pt}
                onMove={handleMove}
              />
            ))
          : null}
      </View>
      <View style={styles.angleBadge}>
        <Text style={styles.angleLabel}>{t('progress.measureAngle.measuredAngle')}</Text>
        <Text style={styles.angleValue}>{formatAngle(angle)}</Text>
        <Text style={styles.angleHint}>
          {t('progress.measureAngle.vertex', { label: preset.pointLabels[1] })}
        </Text>
      </View>
    </View>
  );
}

function createStyles(colors: AppColors) {
  return StyleSheet.create({
    canvas: {
      width: '100%',
      aspectRatio: 3 / 4,
      borderRadius: radius.lg,
      overflow: 'hidden',
      backgroundColor: colors.surfaceMuted,
      position: 'relative',
    },
    image: {
      width: '100%',
      height: '100%',
    },
    pointHit: {
      position: 'absolute',
      width: 36,
      height: 36,
      alignItems: 'center',
      zIndex: 2,
    },
    point: {
      width: 36,
      height: 36,
      borderRadius: radius.full,
      borderWidth: 2,
      backgroundColor: colors.surface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    pointLetter: {
      fontFamily: 'Satoshi-Bold',
      fontSize: 13,
    },
    pointHint: {
      position: 'absolute',
      top: 38,
      // Anatomical labels ("Cheville gauche") are longer than the generic ones
      // they replaced, so they need the room — they were being truncated.
      width: 120,
      left: -42,
      textAlign: 'center',
      ...typography.caption,
      color: colors.textSecondary,
      fontSize: 9,
    },
    angleBadge: {
      marginTop: spacing.md,
      alignItems: 'center',
      padding: spacing.md,
      borderRadius: radius.lg,
      backgroundColor: colors.accentSubtle,
    },
    angleLabel: {
      ...typography.caption,
      color: colors.textMuted,
    },
    angleValue: {
      ...typography.display,
      fontSize: 40,
      color: colors.text,
      fontFamily: 'Satoshi-Bold',
      marginVertical: spacing.xs,
    },
    angleHint: {
      ...typography.bodySmall,
      color: colors.textSecondary,
    },
  });
}
