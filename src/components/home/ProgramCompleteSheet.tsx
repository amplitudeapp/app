import React, { useEffect, useRef } from 'react';
import {
  Modal,
  View,
  Text,
  StyleSheet,
  Pressable,
  Animated,
  Dimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Button } from '../ui/Button';
import { spacing, radius, typography } from '../../theme';
import { AppColors } from '../../theme/colors';
import type { AppShadows } from '../../theme/shadows';
import { useThemedStyles } from '../../hooks/useThemedStyles';
import { useTheme } from '../../context/ThemeContext';
import { useTranslation } from '../../context/LocaleContext';

const { height: SCREEN_HEIGHT } = Dimensions.get('window');

interface ProgramCompleteSheetProps {
  visible: boolean;
  firstName?: string;
  programTitle?: string;
  onClose: () => void;
  onRedo?: () => void;
}

export function ProgramCompleteSheet({
  visible,
  firstName,
  programTitle,
  onClose,
  onRedo,
}: ProgramCompleteSheetProps) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const translateY = useRef(new Animated.Value(SCREEN_HEIGHT)).current;
  const backdropOpacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (visible) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      Animated.parallel([
        Animated.spring(translateY, {
          toValue: 0,
          damping: 22,
          stiffness: 220,
          useNativeDriver: true,
        }),
        Animated.timing(backdropOpacity, {
          toValue: 1,
          duration: 220,
          useNativeDriver: true,
        }),
      ]).start();
    } else {
      Animated.parallel([
        Animated.timing(translateY, {
          toValue: SCREEN_HEIGHT,
          duration: 240,
          useNativeDriver: true,
        }),
        Animated.timing(backdropOpacity, {
          toValue: 0,
          duration: 200,
          useNativeDriver: true,
        }),
      ]).start();
    }
  }, [visible, translateY, backdropOpacity]);

  return (
    <Modal visible={visible} transparent animationType="none" onRequestClose={onClose}>
      <View style={styles.root}>
        <Animated.View style={[styles.backdrop, { opacity: backdropOpacity }]}>
          <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel={t('common.close')} />
        </Animated.View>

        <Animated.View
          style={[
            styles.sheet,
            {
              paddingBottom: insets.bottom + spacing.lg,
              transform: [{ translateY }],
            },
          ]}
        >
          <View style={styles.handle} />
          <View style={styles.iconWrap}>
            <Ionicons name="trophy" size={36} color={colors.accentText} />
          </View>
          <Text style={styles.title}>
            {t('home.programCompleteTitle', { name: firstName ? `, ${firstName}` : '' })}
          </Text>
          <Text style={styles.subtitle}>
            {programTitle
              ? t('home.programCompleteSubtitleNamed', { title: programTitle })
              : t('home.programCompleteSubtitle')}
          </Text>
          {onRedo ? (
            <Button
              title={t('home.programCompleteRedo')}
              onPress={onRedo}
              fullWidth
              style={styles.primaryBtn}
            />
          ) : null}
          <Button
            title={t('home.programCompleteThanks')}
            onPress={onClose}
            variant={onRedo ? 'outline' : 'primary'}
            fullWidth
          />
        </Animated.View>
      </View>
    </Modal>
  );
}

function createStyles(colors: AppColors, shadows: AppShadows) {
  return StyleSheet.create({
    root: {
      flex: 1,
      justifyContent: 'flex-end',
    },
    backdrop: {
      ...StyleSheet.absoluteFillObject,
      backgroundColor: colors.overlay,
    },
    sheet: {
      backgroundColor: colors.surfaceElevated,
      borderTopLeftRadius: radius.xl,
      borderTopRightRadius: radius.xl,
      paddingHorizontal: spacing.lg,
      paddingTop: spacing.md,
      ...shadows.lg,
    },
    handle: {
      alignSelf: 'center',
      width: 40,
      height: 4,
      borderRadius: radius.full,
      backgroundColor: colors.surfaceMuted,
      marginBottom: spacing.lg,
    },
    iconWrap: {
      width: 72,
      height: 72,
      borderRadius: radius.full,
      backgroundColor: colors.accentSubtle,
      alignItems: 'center',
      justifyContent: 'center',
      alignSelf: 'center',
      marginBottom: spacing.md,
    },
    title: {
      ...typography.h2,
      color: colors.text,
      textAlign: 'center',
      marginBottom: spacing.sm,
    },
    subtitle: {
      ...typography.body,
      color: colors.textSecondary,
      textAlign: 'center',
      lineHeight: 24,
      marginBottom: spacing.lg,
    },
    primaryBtn: {
      marginBottom: spacing.sm,
    },
  });
}
