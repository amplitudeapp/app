import React from 'react';
import { View, Text, StyleSheet, ScrollView } from 'react-native';
import { getSupabaseSetupMessage, isSupabaseConfigured } from '../../lib/config';
import { spacing, radius, typography } from '../../theme';
import { AppColors } from '../../theme/colors';
import type { AppShadows } from '../../theme/shadows';

import { useThemedStyles } from '../../hooks/useThemedStyles';

export function SupabaseSetupScreen() {
  const styles = useThemedStyles(createStyles);

  if (isSupabaseConfigured()) return null;

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title}>Supabase requis</Text>
        <Text style={styles.body}>
          L'app Amplitude utilise Supabase comme source de données unique (plus de données mock).
        </Text>
        <Text style={styles.body}>{getSupabaseSetupMessage()}</Text>
        <View style={styles.code}>
          <Text style={styles.codeText}>cp .env.example .env</Text>
          <Text style={styles.codeText}># Puis éditer .env avec vos clés</Text>
          <Text style={styles.codeText}>npx expo start -c</Text>
        </View>
        <Text style={styles.hint}>
          Dashboard Supabase → Settings → API → Project URL + anon public key
        </Text>
      </ScrollView>
    </View>
  );
}

function createStyles(colors: AppColors, shadows: AppShadows) {
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    content: {
      flexGrow: 1,
      justifyContent: 'center',
      padding: spacing.xl,
      gap: spacing.md,
    },
    title: { ...typography.h1, color: colors.text },
    body: { ...typography.body, color: colors.textSecondary, lineHeight: 24 },
    code: {
      backgroundColor: colors.surface,
      borderRadius: radius.lg,
      padding: spacing.lg,
      gap: spacing.xs,
    },
    codeText: {
      fontFamily: 'Satoshi-Regular',
      fontSize: 14,
      color: colors.accentText,
    },
    hint: { ...typography.bodySmall, color: colors.textMuted },
  });
}
