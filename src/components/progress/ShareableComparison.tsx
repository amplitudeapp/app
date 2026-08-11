import React from 'react';
import { View, Text, Image, StyleSheet } from 'react-native';
import { format } from 'date-fns';
import type { Locale } from 'date-fns';
import { formatAngle } from '../../lib/angleMeasure';
import { computeCropWindow } from '../../lib/photoCrop';
import { spacing, radius, typography } from '../../theme';
import { AppColors } from '../../theme/colors';
import { useThemedStyles } from '../../hooks/useThemedStyles';
import type { ProgressMeasurement } from '../../types';

/** Format de sortie : 9:16, celui des stories et des Reels. */
export const SHAREABLE_RATIO = 9 / 16;
export const SHAREABLE_OUTPUT = { width: 1080, height: 1920 };

/**
 * Chaque photo occupe un bandeau paysage. En 4:3 les deux bandeaux, le titre,
 * les légendes et l'écart totalisaient 1922 px pour une carte de 1920 : le bloc
 * de progression sortait du cadre. En 3:2 il reste ~170 px de marge.
 */
const PHOTO_RATIO = 3 / 2;

type Props = {
  before: ProgressMeasurement;
  after: ProgressMeasurement;
  beforeUrl?: string;
  afterUrl?: string;
  delta: number | null;
  dateLocale: Locale;
  beforeLabel: string;
  afterLabel: string;
  deltaLabel: string;
  /** Largeur de rendu ; la hauteur en découle pour tenir le 9:16. */
  width: number;
};

/**
 * Mise en page de l'image exportée — volontairement distincte de l'écran.
 *
 * Hors de l'app, le comparatif doit se comprendre seul : d'où la marque, les
 * deux dates et les deux angles. Le cadre est fixé à 9:16 pour tomber juste sur
 * les formats où ces images circulent.
 */
export function ShareableComparison({
  before,
  after,
  beforeUrl,
  afterUrl,
  delta,
  dateLocale,
  beforeLabel,
  afterLabel,
  deltaLabel,
  width,
}: Props) {
  const styles = useThemedStyles(createStyles);
  const day = (iso: string) => format(new Date(iso), 'd MMMM yyyy', { locale: dateLocale });
  const scale = width / SHAREABLE_OUTPUT.width;

  return (
    <View style={[styles.card, { width, height: width / SHAREABLE_RATIO }]}>
      <Text style={[styles.brand, { fontSize: 52 * scale, letterSpacing: 6 * scale }]}>
        AMPLITUDE
      </Text>

      <View style={styles.photos}>
        <Panel
          url={beforeUrl}
          measurement={before}
          label={beforeLabel}
          date={day(before.recordedAt)}
          scale={scale}
        />
        <Panel
          url={afterUrl}
          measurement={after}
          label={afterLabel}
          date={day(after.recordedAt)}
          scale={scale}
        />
      </View>

      {delta !== null ? (
        <View style={styles.deltaRow}>
          <Text style={[styles.deltaValue, { fontSize: 96 * scale }]}>
            {delta > 0 ? `+${formatAngle(delta)}` : formatAngle(delta)}
          </Text>
          <Text style={[styles.deltaLabel, { fontSize: 30 * scale }]}>{deltaLabel}</Text>
        </View>
      ) : null}
    </View>
  );
}

function Panel({
  url,
  measurement,
  label,
  date,
  scale,
}: {
  url?: string;
  measurement: ProgressMeasurement;
  label: string;
  date: string;
  scale: number;
}) {
  const styles = useThemedStyles(createStyles);
  const [box, setBox] = React.useState({ width: 0, height: 0 });

  // Cadrage autour des points de mesure : la posture évaluée reste dans le
  // cadre quel que soit le recadrage imposé par le format.
  const crop = computeCropWindow(measurement.points, PHOTO_RATIO);

  return (
    <View style={styles.panel}>
      <View
        style={[styles.photoFrame, { aspectRatio: PHOTO_RATIO }]}
        onLayout={(event) => setBox(event.nativeEvent.layout)}
      >
        {url && box.width > 0 ? (
          <Image
            source={{ uri: url }}
            style={{
              position: 'absolute',
              width: box.width / crop.width,
              height: box.height / crop.height,
              left: -(crop.x / crop.width) * box.width,
              top: -(crop.y / crop.height) * box.height,
            }}
            resizeMode="cover"
          />
        ) : null}
      </View>
      <View style={styles.caption}>
        <Text style={[styles.captionLabel, { fontSize: 30 * scale }]}>{label}</Text>
        <Text style={[styles.captionDate, { fontSize: 28 * scale }]}>{date}</Text>
        <Text style={[styles.captionAngle, { fontSize: 44 * scale }]}>
          {formatAngle(measurement.value)}
        </Text>
      </View>
    </View>
  );
}

function createStyles(colors: AppColors) {
  return StyleSheet.create({
    card: {
      backgroundColor: colors.background,
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.xl,
      justifyContent: 'space-between',
    },
    brand: {
      ...typography.h2,
      color: colors.accentText,
      textAlign: 'center',
      flexShrink: 0,
    },
    photos: { gap: spacing.md, flexShrink: 1 },
    panel: {
      borderRadius: radius.lg,
      overflow: 'hidden',
      backgroundColor: colors.surface,
    },
    photoFrame: {
      width: '100%',
      overflow: 'hidden',
      backgroundColor: colors.surfaceMuted,
    },
    caption: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
    },
    captionLabel: { ...typography.label, color: colors.accentText },
    captionDate: { ...typography.body, color: colors.textMuted, flex: 1 },
    captionAngle: { ...typography.h2, color: colors.text },
    deltaRow: { alignItems: 'center', paddingBottom: spacing.sm, flexShrink: 0 },
    deltaValue: { ...typography.h1, color: colors.accentText },
    deltaLabel: { ...typography.body, color: colors.textMuted },
  });
}
