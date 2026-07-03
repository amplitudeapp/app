import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  StyleSheet,
  TextInputProps,
  TouchableOpacity,
  ViewStyle,
  StyleProp,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { spacing, radius, typography } from '../../theme';
import { useThemedStyles } from '../../hooks/useThemedStyles';
import { useTheme } from '../../context/ThemeContext';
import { AppColors } from '../../theme/colors';
import type { AppShadows } from '../../theme/shadows';
import { KEYBOARD_DISMISS_ACCESSORY_ID } from './KeyboardDismissToolbar';

type TextFieldProps = TextInputProps & {
  label?: string;
  error?: string;
  hint?: string;
  icon?: keyof typeof Ionicons.glyphMap;
  containerStyle?: StyleProp<ViewStyle>;
};

export function TextField({
  label,
  error,
  hint,
  icon,
  containerStyle,
  style,
  secureTextEntry,
  onFocus,
  onBlur,
  editable = true,
  inputAccessoryViewID,
  ...rest
}: TextFieldProps) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useTheme();
  const [focused, setFocused] = useState(false);
  const [hidden, setHidden] = useState(secureTextEntry);

  const isPassword = secureTextEntry;
  const hasError = !!error;

  return (
    <View style={[styles.wrap, containerStyle]}>
      {label ? <Text style={styles.label}>{label}</Text> : null}
      <View
        style={[
          styles.field,
          rest.multiline && styles.fieldMultiline,
          focused && styles.fieldFocused,
          hasError && styles.fieldError,
          !editable && styles.fieldDisabled,
        ]}
      >
        {icon ? (
          <Ionicons
            name={icon}
            size={20}
            color={focused ? colors.accentText : colors.textMuted}
            style={styles.leadingIcon}
          />
        ) : null}
        <TextInput
          {...rest}
          style={[
            styles.input,
            rest.multiline && styles.inputMultiline,
            icon ? styles.inputWithIcon : null,
            isPassword ? styles.inputWithTrailing : null,
            style,
          ]}
          placeholderTextColor={colors.textMuted}
          secureTextEntry={isPassword && hidden}
          editable={editable}
          returnKeyType={rest.returnKeyType ?? (rest.multiline ? 'default' : 'done')}
          blurOnSubmit={rest.blurOnSubmit ?? !rest.multiline}
          inputAccessoryViewID={
            Platform.OS === 'ios'
              ? inputAccessoryViewID ?? KEYBOARD_DISMISS_ACCESSORY_ID
              : inputAccessoryViewID
          }
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
        />
        {isPassword ? (
          <TouchableOpacity
            onPress={() => setHidden((v) => !v)}
            style={styles.trailingBtn}
            accessibilityRole="button"
            accessibilityLabel={hidden ? 'Afficher le mot de passe' : 'Masquer le mot de passe'}
          >
            <Ionicons
              name={hidden ? 'eye-outline' : 'eye-off-outline'}
              size={22}
              color={colors.textMuted}
            />
          </TouchableOpacity>
        ) : null}
      </View>
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {!error && hint ? <Text style={styles.hint}>{hint}</Text> : null}
    </View>
  );
}

function createStyles(colors: AppColors, _shadows: AppShadows) {
  return StyleSheet.create({
    wrap: {
      width: '100%',
      marginBottom: spacing.md,
    },
    label: {
      ...typography.label,
      fontSize: 13,
      color: colors.textSecondary,
      marginBottom: spacing.sm,
      marginLeft: spacing.xs,
    },
    field: {
      flexDirection: 'row',
      alignItems: 'center',
      minHeight: 52,
      backgroundColor: colors.surface,
      borderRadius: radius.lg,
      borderWidth: 1.5,
      borderColor: colors.borderSubtle,
      paddingHorizontal: spacing.md,
    },
    fieldMultiline: {
      alignItems: 'flex-start',
      minHeight: 112,
      paddingVertical: spacing.md,
    },
    fieldFocused: {
      borderColor: colors.accentText,
      backgroundColor: colors.surfaceElevated,
    },
    fieldError: {
      borderColor: colors.error,
    },
    fieldDisabled: {
      opacity: 0.55,
    },
    leadingIcon: {
      marginRight: spacing.sm,
    },
    input: {
      flex: 1,
      color: colors.text,
      fontSize: 16,
      fontFamily: 'Satoshi-Regular',
      paddingVertical: spacing.sm + 4,
    },
    inputMultiline: {
      minHeight: 80,
      textAlignVertical: 'top',
      paddingTop: 0,
    },
    inputWithIcon: {
      paddingLeft: 0,
    },
    inputWithTrailing: {
      paddingRight: spacing.xs,
    },
    trailingBtn: {
      padding: spacing.xs,
      marginLeft: spacing.xs,
    },
    error: {
      ...typography.caption,
      color: colors.error,
      marginTop: spacing.xs,
      marginLeft: spacing.xs,
      fontSize: 12,
    },
    hint: {
      ...typography.caption,
      color: colors.textMuted,
      marginTop: spacing.xs,
      marginLeft: spacing.xs,
      fontSize: 12,
    },
  });
}
