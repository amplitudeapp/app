import React from 'react';
import { View, Text, Image, StyleSheet } from 'react-native';
import { format } from 'date-fns';
import type { Locale } from 'date-fns';
import { formatAngle } from '../../lib/angleMeasure';
import { spacing, radius, typography } from '../../theme';
import { AppColors } from '../../theme/colors';
import { useThemedStyles } from '../../hooks/useThemedStyles';
import type { ProgressMeasurement } from '../../types';

/** Largeur fixe : l'image produite ne doit pas dépendre de la taille de l'écran. */
export const SHAREABLE_WIDTH = 1080;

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
};

/**
 * Mise en page de l'image exportée — volontairement distincte de l'écran.
 *
 * Ce qui est lisible dans l'app ne l'est plus une fois l'image sortie de son
 * contexte : hors de l'app, il faut la marque, les deux dates et les deux
 * angles pour que le comparatif se comprenne seul. On ne capture donc pas
 * l'écran, on compose un rendu fait pour être partagé.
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
}: Props) {
  const styles = useThemedStyles(createStyles);
  const day = (iso: string) => format(new Date(iso), 'd MMMM yyyy', { locale: dateLocale });

  return (
    <View style={styles.card}>
      <Text style={styles.brand}>AMPLITUDE</Text>

      <View style={styles.photos}>
        <Panel url={beforeUrl} label={beforeLabel} date={day(before.recordedAt)} value={before.value} />
        <Panel url={afterUrl} label={afterLabel} date={day(after.recordedAt)} value={after.value} />
      </View>

      {delta !== null ? (
        <View style={styles.deltaRow}>
          <Text style={styles.deltaValue}>
            {delta > 0 ? `+${formatAngle(delta)}` : formatAngle(delta)}
          </Text>
          <Text style={styles.deltaLabel}>{deltaLabel}</Text>
        </View>
      ) : null}
    </View>
  );
}

function Panel({
  url,
  label,
  date,
  value,
}: {
  url?: string;
  label: string;
  date: string;
  value: number;
}) {
  const styles = useThemedStyles(createStyles);

  return (
    <View style={styles.panel}>
      {url ? <Image source={{ uri: url }} style={styles.photo} resizeMode="cover" /> : null}
      <View style={styles.caption}>
        <Text style={styles.captionLabel}>{label}</Text>
        <Text style={styles.captionDate}>{date}</Text>
        <Text style={styles.captionAngle}>{formatAngle(value)}</Text>
      </View>
    </View>
  );
}

function createStyles(colors: AppColors) {
  return StyleSheet.create({
    card: {
      width: SHAREABLE_WIDTH,
      backgroundColor: colors.background,
      padding: spacing.xl * 2,
    },
    brand: {
      ...typography.h2,
      color: colors.accentText,
      fontSize: 44,
      letterSpacing: 4,
      textAlign: 'center',
      marginBottom: spacing.xl,
    },
    photos: { gap: spacing.lg },
    panel: {
      borderRadius: radius.lg,
      overflow: 'hidden',
      backgroundColor: colors.surface,
    },
    photo: { width: '100%', aspectRatio: 3 / 4 },
    caption: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      padding: spacing.lg,
    },
    captionLabel: { ...typography.label, color: colors.accentText, fontSize: 28 },
    captionDate: { ...typography.body, color: colors.textMuted, fontSize: 26, flex: 1 },
    captionAngle: { ...typography.h2, color: colors.text, fontSize: 40 },
    deltaRow: {
      alignItems: 'center',
      marginTop: spacing.xl,
    },
    deltaValue: {
      ...typography.h1,
      color: colors.accentText,
      fontSize: 72,
    },
    deltaLabel: {
      ...typography.body,
      color: colors.textMuted,
      fontSize: 28,
      marginTop: spacing.xs,
    },
  });
}
