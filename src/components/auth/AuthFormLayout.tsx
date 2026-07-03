import React from 'react';
import { View, ScrollView, StyleSheet, StyleProp, ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { KeyboardDismissAccessory } from '../ui/KeyboardDismissToolbar';
import { spacing } from '../../theme';
import { colorsDark } from '../../theme/colors';
import type { AppShadows } from '../../theme/shadows';
import { shadowsDark } from '../../theme/shadows';

/** Hauteur réservée pour le footer fixe (bouton + erreur + marges) */
const FOOTER_RESERVED = 128;

const authColors = colorsDark;
const authShadows = shadowsDark;

type AuthFormLayoutProps = {
  children: React.ReactNode;
  footer: React.ReactNode;
  contentStyle?: StyleProp<ViewStyle>;
};

export function AuthFormLayout({ children, footer, contentStyle }: AuthFormLayoutProps) {
  const styles = createStyles(authColors, authShadows);
  const insets = useSafeAreaInsets();

  return (
    <View style={styles.root}>
      <KeyboardDismissAccessory />
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[
          styles.scrollContent,
          {
            paddingTop: insets.top + spacing.lg,
            paddingBottom: FOOTER_RESERVED + insets.bottom + spacing.md,
          },
          contentStyle,
        ]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        automaticallyAdjustKeyboardInsets
      >
        {children}
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: insets.bottom + spacing.lg }]}>
        {footer}
      </View>
    </View>
  );
}

function createStyles(colors: typeof authColors, _shadows: AppShadows) {
  return StyleSheet.create({
    root: {
      flex: 1,
      backgroundColor: colors.background,
    },
    scroll: {
      flex: 1,
    },
    scrollContent: {
      flexGrow: 1,
      paddingHorizontal: spacing.lg,
    },
    footer: {
      position: 'absolute',
      left: 0,
      right: 0,
      bottom: 0,
      paddingHorizontal: spacing.lg,
      paddingTop: spacing.md,
      gap: spacing.sm,
      borderTopWidth: 1,
      borderTopColor: colors.borderSubtle,
      backgroundColor: colors.background,
    },
  });
}
