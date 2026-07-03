import React, { useEffect, useState } from 'react';
import {
  InputAccessoryView,
  Keyboard,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { spacing, typography } from '../../theme';
import { useThemedStyles } from '../../hooks/useThemedStyles';
import { useTranslation } from '../../context/LocaleContext';
import { AppColors } from '../../theme/colors';
import type { AppShadows } from '../../theme/shadows';

export const KEYBOARD_DISMISS_ACCESSORY_ID = 'keyboard-dismiss-done';
/** @deprecated Utiliser KEYBOARD_DISMISS_ACCESSORY_ID */
export const WORKOUT_KEYBOARD_ACCESSORY_ID = KEYBOARD_DISMISS_ACCESSORY_ID;

export function getWorkoutFieldAccessoryId(
  exerciseId: string,
  setNumber: number,
  field: 'weight' | 'reps'
): string {
  return `kbd-${exerciseId}-${setNumber}-${field}`;
}

type KeyboardDismissAccessoryProps = {
  nativeID?: string;
};

export function KeyboardDismissAccessory({
  nativeID = KEYBOARD_DISMISS_ACCESSORY_ID,
}: KeyboardDismissAccessoryProps) {
  const styles = useThemedStyles(createStyles);
  const { t } = useTranslation();

  if (Platform.OS !== 'ios') return null;

  return (
    <InputAccessoryView nativeID={nativeID}>
      <View style={styles.accessoryBar}>
        <TouchableOpacity
          onPress={() => Keyboard.dismiss()}
          style={styles.doneBtn}
          accessibilityRole="button"
          accessibilityLabel={t('common.keyboardDone')}
        >
          <Text style={styles.doneText}>
            {Platform.OS === 'ios' ? 'OK' : t('common.keyboardDone')}
          </Text>
        </TouchableOpacity>
      </View>
    </InputAccessoryView>
  );
}

/** @deprecated Utiliser KeyboardDismissAccessory */
export const WorkoutKeyboardAccessory = KeyboardDismissAccessory;

type AndroidKeyboardToolbarProps = {
  bottomOffset?: number;
};

export function AndroidKeyboardToolbar({ bottomOffset = 0 }: AndroidKeyboardToolbarProps) {
  const styles = useThemedStyles(createStyles);
  const { t } = useTranslation();
  const [visible, setVisible] = useState(false);
  const [keyboardHeight, setKeyboardHeight] = useState(0);

  useEffect(() => {
    if (Platform.OS !== 'android') return;

    const showSub = Keyboard.addListener('keyboardDidShow', (event) => {
      setVisible(true);
      setKeyboardHeight(event.endCoordinates.height);
    });
    const hideSub = Keyboard.addListener('keyboardDidHide', () => {
      setVisible(false);
      setKeyboardHeight(0);
    });

    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  if (Platform.OS !== 'android' || !visible) return null;

  return (
    <View style={[styles.androidBar, { bottom: keyboardHeight + bottomOffset }]}>
      <TouchableOpacity
        onPress={() => Keyboard.dismiss()}
        style={styles.doneBtn}
        accessibilityRole="button"
        accessibilityLabel={t('common.keyboardDone')}
      >
        <Text style={styles.doneText}>{t('common.keyboardDone')}</Text>
      </TouchableOpacity>
    </View>
  );
}

function createStyles(colors: AppColors, _shadows: AppShadows) {
  return StyleSheet.create({
    accessoryBar: {
      flexDirection: 'row',
      justifyContent: 'flex-end',
      alignItems: 'center',
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
      backgroundColor: colors.surface,
      borderTopWidth: 1,
      borderTopColor: colors.borderSubtle,
    },
    androidBar: {
      position: 'absolute',
      left: 0,
      right: 0,
      flexDirection: 'row',
      justifyContent: 'flex-end',
      alignItems: 'center',
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
      backgroundColor: colors.surface,
      borderTopWidth: 1,
      borderTopColor: colors.borderSubtle,
      zIndex: 1000,
    },
    doneBtn: {
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.xs,
    },
    doneText: {
      ...typography.label,
      color: colors.accentText,
      fontFamily: 'Satoshi-Bold',
    },
  });
}
