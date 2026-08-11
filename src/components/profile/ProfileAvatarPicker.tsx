import React, { useCallback } from 'react';
import {
  View,
  Text,
  Pressable,
  StyleSheet,
  ActivityIndicator,
  Alert,
  Linking,
  Platform,
  ActionSheetIOS,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { Ionicons } from '@expo/vector-icons';
import { RemoteImage } from '../ui/RemoteImage';
import { spacing, radius, typography } from '../../theme';
import { AppColors } from '../../theme/colors';
import { useThemedStyles } from '../../hooks/useThemedStyles';
import { useTheme } from '../../context/ThemeContext';
import { useTranslation } from '../../context/LocaleContext';

type ProfileAvatarPickerProps = {
  firstName?: string;
  avatarUri?: string | null;
  onChange: (uri: string | null) => void;
  loading?: boolean;
  size?: number;
};

export function ProfileAvatarPicker({
  firstName,
  avatarUri,
  onChange,
  loading = false,
  size = 112,
}: ProfileAvatarPickerProps) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useTheme();
  const { t } = useTranslation();

  const showPermissionAlert = useCallback(() => {
    Alert.alert(
      t('onboarding.photoPermissionTitle'),
      t('onboarding.photoPermissionBody'),
      [
        { text: t('common.cancel'), style: 'cancel' },
        { text: t('settings.openAppSettings'), onPress: () => Linking.openSettings() },
      ]
    );
  }, [t]);

  const openLibrary = useCallback(async () => {
    // Voir ProgressMeasureSheet : le sélecteur système Android ne demande rien.
    if (Platform.OS !== 'android') {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        showPermissionAlert();
        return;
      }
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.85,
      ...(Platform.OS === 'ios'
        ? { presentationStyle: ImagePicker.UIImagePickerPresentationStyle.FULL_SCREEN }
        : {}),
    });

    if (!result.canceled && result.assets[0]?.uri) {
      onChange(result.assets[0].uri);
    }
  }, [onChange, showPermissionAlert]);

  const openCamera = useCallback(async () => {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) {
      showPermissionAlert();
      return;
    }

    const result = await ImagePicker.launchCameraAsync({
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.85,
      ...(Platform.OS === 'ios'
        ? { presentationStyle: ImagePicker.UIImagePickerPresentationStyle.FULL_SCREEN }
        : {}),
    });

    if (!result.canceled && result.assets[0]?.uri) {
      onChange(result.assets[0].uri);
    }
  }, [onChange, showPermissionAlert]);

  const pickPhoto = useCallback(() => {
    if (loading) return;

    if (Platform.OS === 'ios') {
      ActionSheetIOS.showActionSheetWithOptions(
        {
          options: [
            t('common.cancel'),
            t('onboarding.pickFromLibrary'),
            t('onboarding.takePhoto'),
          ],
          cancelButtonIndex: 0,
        },
        (buttonIndex) => {
          if (buttonIndex === 1) void openLibrary();
          if (buttonIndex === 2) void openCamera();
        }
      );
      return;
    }

    void openLibrary();
  }, [loading, openCamera, openLibrary, t]);

  return (
    <View style={styles.wrap}>
      <Pressable
        onPress={pickPhoto}
        disabled={loading}
        accessibilityRole="button"
        accessibilityLabel={avatarUri ? t('onboarding.changePhoto') : t('onboarding.addPhoto')}
        style={({ pressed }) => [styles.pressable, pressed && !loading && styles.pressablePressed]}
      >
        <View style={[styles.avatarShell, { width: size, height: size }]}>
          <View style={[styles.avatar, { width: size, height: size, borderRadius: size / 2 }]}>
            {avatarUri ? (
              <RemoteImage
                uri={avatarUri}
                style={{ width: size, height: size, borderRadius: size / 2 }}
              />
            ) : (
              <Text style={[styles.initial, { fontSize: size * 0.36 }]}>
                {firstName?.charAt(0)?.toUpperCase() ?? 'A'}
              </Text>
            )}
            {loading ? (
              <View style={[styles.overlay, { borderRadius: size / 2 }]}>
                <ActivityIndicator color={colors.textInverse} />
              </View>
            ) : null}
          </View>
          <View style={styles.editBadge} pointerEvents="none">
            <Ionicons name="camera" size={16} color={colors.textInverse} />
          </View>
        </View>
      </Pressable>
      <Pressable onPress={pickPhoto} disabled={loading} hitSlop={8}>
        <Text style={styles.hint}>
          {avatarUri ? t('onboarding.changePhoto') : t('onboarding.addPhoto')}
        </Text>
      </Pressable>
    </View>
  );
}

function createStyles(colors: AppColors) {
  return StyleSheet.create({
    wrap: {
      alignItems: 'center',
      gap: spacing.sm,
    },
    pressable: {
      borderRadius: radius.full,
    },
    pressablePressed: {
      opacity: 0.88,
    },
    avatarShell: {
      position: 'relative',
    },
    avatar: {
      backgroundColor: colors.accent,
      alignItems: 'center',
      justifyContent: 'center',
      overflow: 'hidden',
    },
    initial: {
      ...typography.h1,
      color: colors.textInverse,
      fontFamily: 'Satoshi-Bold',
    },
    overlay: {
      ...StyleSheet.absoluteFillObject,
      backgroundColor: 'rgba(0,0,0,0.45)',
      alignItems: 'center',
      justifyContent: 'center',
    },
    editBadge: {
      position: 'absolute',
      right: 4,
      bottom: 4,
      width: 32,
      height: 32,
      borderRadius: radius.full,
      backgroundColor: colors.accent,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 2,
      borderColor: colors.background,
    },
    hint: {
      ...typography.bodySmall,
      color: colors.accentText,
      textAlign: 'center',
    },
  });
}
