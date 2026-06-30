import React, { useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ImageBackground,
  TouchableOpacity,
  Dimensions,
  Alert,
  ScrollView,
  Switch,
  Platform,
  ActivityIndicator,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Button } from '../../src/components/ui/Button';
import { ProfileAvatarPicker } from '../../src/components/profile/ProfileAvatarPicker';
import { useAuth } from '../../src/context/AuthContext';
import { useTheme, ThemeMode } from '../../src/context/ThemeContext';
import { getAuthErrorMessage } from '../../src/lib/authErrors';
import { uploadProfileAvatar } from '../../src/lib/profileAvatarUpload';
import { getOnboardingSteps } from '../../src/i18n';
import { fetchOnboardingImages } from '../../src/services/supabase/onboarding';
import { prefetchContent } from '../../src/lib/contentStore';
import { prefetchHomeSessionCache } from '../../src/lib/homeSessionCache';
import { api } from '../../src/services/api/client';
import { healthService, isExpoGo, hasAppleHealthNativeModule } from '../../src/services/health';
import { notificationService } from '../../src/services/notifications';
import { syncPushTokenRegistration } from '../../src/lib/pushToken';
import { ExperienceLevel, NotificationPreferences } from '../../src/types';
import { spacing, typography, radius } from '../../src/theme';
import { useTranslation } from '../../src/context/LocaleContext';

const { height: SCREEN_HEIGHT } = Dimensions.get('window');
const INTRO_COUNT = 3;

const LEVELS: ExperienceLevel[] = ['beginner', 'intermediate', 'expert'];

const DEFAULT_NOTIF_PREFS: NotificationPreferences = {
  sessionReminders: true,
  weeklyRecap: true,
  communityUpdates: true,
  programUpdates: true,
  methodReminders: true,
  premiumPrompts: true,
  reminderTime: '18:00',
};

export default function OnboardingScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { colors, isDark, setMode } = useTheme();
  const { t, locale } = useTranslation();
  const { updateUser, user } = useAuth();

  const [step, setStep] = useState(0);
  const [finishing, setFinishing] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [slideImages, setSlideImages] = useState<string[]>([]);

  useEffect(() => {
    let cancelled = false;
    void fetchOnboardingImages().then((images) => {
      if (!cancelled) setSlideImages(images);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const [experienceLevel, setExperienceLevel] = useState<ExperienceLevel>('beginner');
  const [avatarUri, setAvatarUri] = useState<string | null>(null);
  const [themeMode, setThemeMode] = useState<ThemeMode>(isDark ? 'dark' : 'light');
  const [shareStats, setShareStats] = useState(false);
  const [notificationsEnabled, setNotificationsEnabled] = useState(true);
  const [healthEnabled, setHealthEnabled] = useState(false);

  const introSteps = useMemo(() => getOnboardingSteps(locale), [locale]);
  const totalSteps = INTRO_COUNT + 4;
  const isIntro = step < INTRO_COUNT;
  const isLast = step === totalSteps - 1;
  const introImage = isIntro ? slideImages[step] : null;
  const introCurrent =
    isIntro && introImage
      ? { ...introSteps[step], image: introImage }
      : null;

  const levelLabels: Record<ExperienceLevel, string> = {
    beginner: t('onboarding.levelBeginner'),
    intermediate: t('onboarding.levelIntermediate'),
    expert: t('onboarding.levelExpert'),
  };

  const finishOnboarding = async () => {
    if (!user) {
      router.replace('/(auth)/login');
      return;
    }

    setFinishing(true);
    try {
      setMode(themeMode);

      let avatarUrl: string | undefined;
      if (avatarUri && !avatarUri.startsWith('http')) {
        setUploadingAvatar(true);
        avatarUrl = await uploadProfileAvatar(user.id, avatarUri);
        setUploadingAvatar(false);
      } else if (avatarUri) {
        avatarUrl = avatarUri;
      }

      const notifPrefs: NotificationPreferences = notificationsEnabled
        ? DEFAULT_NOTIF_PREFS
        : {
            ...DEFAULT_NOTIF_PREFS,
            sessionReminders: false,
            weeklyRecap: false,
            communityUpdates: false,
            programUpdates: false,
            methodReminders: false,
            premiumPrompts: false,
          };

      // 1. Core DB writes in parallel — required before leaving this screen.
      //    Pass user.id directly to savePreferences to avoid an extra profile fetch.
      await Promise.all([
        updateUser({
          onboardingCompleted: true,
          shareStatsCommunity: shareStats,
          experienceLevel,
          ...(avatarUrl ? { avatarUrl } : {}),
        }),
        api.notifications.savePreferences(notifPrefs, user.id),
      ]);

      // 2. Native permission dialogs — show before navigation for proper UX.
      let notifGranted = false;
      if (notificationsEnabled) {
        notifGranted = await notificationService.requestPermissions();
      }
      if (healthEnabled && Platform.OS === 'ios' && !isExpoGo() && hasAppleHealthNativeModule()) {
        await healthService.requestPermissions();
      }

      // 3. Navigate immediately — don't wait for push token or content.
      router.replace('/(tabs)');

      // 4. Background work after navigation (non-blocking).
      //    syncPushTokenRegistration makes 2 network calls (Expo servers + Edge Function)
      //    — keeping them off the critical path shaves 1–4s from the freeze.
      if (notifGranted) {
        void syncPushTokenRegistration();
      }
      void prefetchContent(user.activeProgramIds, user.currentProgramId).then(() =>
        prefetchHomeSessionCache(user.id)
      );
    } catch (e) {
      Alert.alert(t('common.error'), getAuthErrorMessage(e, t));
    } finally {
      setFinishing(false);
      setUploadingAvatar(false);
    }
  };

  const handleSkip = () => {
    if (isIntro) {
      setStep(INTRO_COUNT);
      return;
    }
    if (isLast) {
      finishOnboarding();
      return;
    }
    setStep((s) => s + 1);
  };

  const handleNext = () => {
    if (isLast) {
      finishOnboarding();
      return;
    }
    setStep((s) => s + 1);
  };

  const setupTitle = (() => {
    switch (step) {
      case INTRO_COUNT:
        return t('onboarding.setupLevelTitle');
      case INTRO_COUNT + 1:
        return t('onboarding.setupPhotoTitle');
      case INTRO_COUNT + 2:
        return t('onboarding.setupPrefsTitle');
      case INTRO_COUNT + 3:
        return t('onboarding.setupHealthTitle');
      default:
        return '';
    }
  })();

  const setupDescription = (() => {
    switch (step) {
      case INTRO_COUNT:
        return t('onboarding.setupLevelDesc');
      case INTRO_COUNT + 1:
        return t('onboarding.setupPhotoDesc');
      case INTRO_COUNT + 2:
        return t('onboarding.setupPrefsDesc');
      case INTRO_COUNT + 3:
        return t('onboarding.setupHealthDesc');
      default:
        return '';
    }
  })();

  const renderSetupContent = () => {
    switch (step) {
      case INTRO_COUNT:
        return (
          <View style={styles.levelGrid}>
            {LEVELS.map((level) => {
              const selected = experienceLevel === level;
              return (
                <TouchableOpacity
                  key={level}
                  style={[styles.levelCard, selected && styles.levelCardSelected]}
                  onPress={() => setExperienceLevel(level)}
                  activeOpacity={0.85}
                >
                  <Text style={[styles.levelTitle, selected && styles.levelTitleSelected]}>
                    {levelLabels[level]}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        );
      case INTRO_COUNT + 1:
        return (
          <View style={styles.photoStep}>
            <ProfileAvatarPicker
              firstName={user?.firstName}
              avatarUri={avatarUri}
              onChange={setAvatarUri}
              loading={uploadingAvatar}
            />
            <TouchableOpacity
              onPress={() => setStep(INTRO_COUNT + 2)}
              style={styles.skipPhotoBtn}
              accessibilityRole="button"
            >
              <Text style={styles.skipPhotoText}>{t('onboarding.skipPhoto')}</Text>
            </TouchableOpacity>
          </View>
        );
      case INTRO_COUNT + 2:
        return (
          <View style={styles.prefsList}>
            <View style={styles.prefRow}>
              <View style={styles.prefText}>
                <Text style={styles.prefTitle}>{t('settings.darkMode')}</Text>
                <Text style={styles.prefSub}>
                  {themeMode === 'dark' ? t('settings.darkOn') : t('settings.darkOff')}
                </Text>
              </View>
              <Switch
                value={themeMode === 'dark'}
                onValueChange={(value) => setThemeMode(value ? 'dark' : 'light')}
                trackColor={{ false: 'rgba(255,255,255,0.2)', true: colors.accentSubtle }}
                thumbColor={themeMode === 'dark' ? colors.accent : '#888'}
              />
            </View>
            <View style={styles.prefRow}>
              <View style={styles.prefText}>
                <Text style={styles.prefTitle}>{t('settings.shareStats')}</Text>
                <Text style={styles.prefSub}>{t('settings.shareStatsSub')}</Text>
              </View>
              <Switch
                value={shareStats}
                onValueChange={setShareStats}
                trackColor={{ false: 'rgba(255,255,255,0.2)', true: colors.accentSubtle }}
                thumbColor={shareStats ? colors.accent : '#888'}
              />
            </View>
            <View style={styles.prefRow}>
              <View style={styles.prefText}>
                <Text style={styles.prefTitle}>{t('onboarding.enableNotifications')}</Text>
                <Text style={styles.prefSub}>{t('onboarding.notificationsDesc')}</Text>
              </View>
              <Switch
                value={notificationsEnabled}
                onValueChange={setNotificationsEnabled}
                trackColor={{ false: 'rgba(255,255,255,0.2)', true: colors.accentSubtle }}
                thumbColor={notificationsEnabled ? colors.accent : '#888'}
              />
            </View>
          </View>
        );
      case INTRO_COUNT + 3:
        return (
          <View style={styles.healthCard}>
            <View style={styles.healthIcon}>
              <Ionicons
                name={Platform.OS === 'ios' ? 'heart' : 'fitness-outline'}
                size={28}
                color={colors.accent}
              />
            </View>
            <Text style={styles.healthTitle}>
              {Platform.OS === 'ios' ? t('settings.healthAppleTitle') : t('settings.healthGoogleTitle')}
            </Text>
            <Text style={styles.healthSub}>
              {Platform.OS === 'android'
                ? t('onboarding.healthAndroidSoon')
                : t('settings.healthSyncSub')}
            </Text>
            <Switch
              value={healthEnabled}
              onValueChange={setHealthEnabled}
              disabled={Platform.OS === 'android' || (Platform.OS === 'ios' && isExpoGo())}
              trackColor={{ false: 'rgba(255,255,255,0.2)', true: colors.accentSubtle }}
              thumbColor={healthEnabled ? colors.accent : '#888'}
            />
          </View>
        );
      default:
        return null;
    }
  };

  return (
    <View style={styles.root}>
      {isIntro && introCurrent ? (
        <ImageBackground
          source={{ uri: introCurrent.image }}
          style={styles.background}
          accessibilityIgnoresInvertColors
        />
      ) : (
        <View style={styles.setupBackground} />
      )}

      {/* Spinner while intro images are being fetched/downloaded */}
      {isIntro && slideImages.length === 0 ? (
        <View style={styles.imageLoadingOverlay}>
          <ActivityIndicator size="large" color="rgba(255,255,255,0.45)" />
        </View>
      ) : null}

      {isIntro && introCurrent ? (
        <View
          style={[
            styles.introTextWrap,
            { paddingBottom: insets.bottom + spacing.lg + 80 },
          ]}
        >
          <View style={styles.introTextPanel}>
            <Text style={styles.title}>{introCurrent.title}</Text>
            <Text style={styles.description}>{introCurrent.description}</Text>
          </View>
        </View>
      ) : null}

      <View style={[styles.topBar, { paddingTop: insets.top + spacing.sm }]}>
        <View style={styles.dots}>
          {Array.from({ length: totalSteps }).map((_, i) => (
            <View
              key={i}
              style={[
                styles.dot,
                i === step && styles.dotActive,
                {
                  backgroundColor:
                    i <= step ? colors.accent : isIntro ? 'rgba(255,255,255,0.35)' : 'rgba(255,255,255,0.2)',
                },
              ]}
            />
          ))}
        </View>
        <TouchableOpacity onPress={handleSkip} hitSlop={12} accessibilityRole="button">
          <Text style={styles.skip}>{t('onboarding.skip')}</Text>
        </TouchableOpacity>
      </View>

      {!isIntro ? (
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={[
            styles.scrollContent,
            { paddingTop: insets.top + 72, paddingBottom: insets.bottom + spacing.lg + 88 },
          ]}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.setupContent}>
            <Text style={styles.setupTitle}>{setupTitle}</Text>
            <Text style={styles.setupDescription}>{setupDescription}</Text>
            {renderSetupContent()}
          </View>
        </ScrollView>
      ) : null}

      <View
        style={[
          styles.footer,
          isIntro && styles.footerIntro,
          { paddingBottom: insets.bottom + spacing.lg },
        ]}
      >
        <Button
          title={isLast ? t('onboarding.finish') : t('onboarding.next')}
          onPress={handleNext}
          loading={finishing}
          fullWidth
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#0B0B0B' },
  background: {
    ...StyleSheet.absoluteFillObject,
    width: '100%',
    height: SCREEN_HEIGHT,
  },
  setupBackground: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#0B0B0B',
  },
  topBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    zIndex: 2,
  },
  dots: { flexDirection: 'row', gap: spacing.xs, flex: 1, flexWrap: 'wrap' },
  dot: { width: 20, height: 4, borderRadius: 2 },
  dotActive: { width: 32 },
  skip: { ...typography.label, color: '#FFFFFF', fontSize: 15, opacity: 0.9 },
  introTextWrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: spacing.lg,
    zIndex: 1,
    alignItems: 'flex-start',
  },
  introTextPanel: {
    alignSelf: 'stretch',
    backgroundColor: 'rgba(0,0,0,0.72)',
    paddingVertical: spacing.lg,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.lg,
  },
  scroll: { flex: 1 },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: spacing.lg,
    justifyContent: 'flex-start',
  },
  title: {
    ...typography.display,
    color: '#FFFFFF',
    fontSize: 32,
    marginBottom: spacing.sm,
    textAlign: 'left',
  },
  description: {
    ...typography.body,
    color: 'rgba(255,255,255,0.92)',
    lineHeight: 26,
    textAlign: 'left',
  },
  setupContent: { gap: spacing.lg },
  setupTitle: { ...typography.display, color: '#FFFFFF', fontSize: 30 },
  setupDescription: { ...typography.body, color: 'rgba(255,255,255,0.75)', lineHeight: 24 },
  levelGrid: { gap: spacing.sm },
  levelCard: {
    borderRadius: radius.lg,
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.15)',
    paddingVertical: spacing.lg,
    paddingHorizontal: spacing.md,
    backgroundColor: 'rgba(255,255,255,0.04)',
  },
  levelCardSelected: {
    borderColor: '#EEDC9A',
    backgroundColor: 'rgba(238,220,154,0.12)',
  },
  levelTitle: { ...typography.label, color: '#FFFFFF', fontSize: 17, textAlign: 'center' },
  levelTitleSelected: { color: '#EEDC9A', fontFamily: 'Satoshi-Bold' },
  photoStep: { alignItems: 'center', gap: spacing.lg },
  skipPhotoBtn: { paddingVertical: spacing.sm, paddingHorizontal: spacing.md },
  skipPhotoText: {
    ...typography.label,
    color: 'rgba(255,255,255,0.65)',
    textDecorationLine: 'underline',
  },
  prefsList: { gap: spacing.md },
  prefRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.08)',
  },
  prefText: { flex: 1 },
  prefTitle: { ...typography.label, color: '#FFFFFF' },
  prefSub: { ...typography.bodySmall, color: 'rgba(255,255,255,0.6)', marginTop: 4, lineHeight: 20 },
  healthCard: {
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radius.lg,
    backgroundColor: 'rgba(255,255,255,0.05)',
  },
  healthIcon: {
    width: 56,
    height: 56,
    borderRadius: radius.full,
    backgroundColor: 'rgba(238,220,154,0.15)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  healthTitle: { ...typography.label, color: '#FFFFFF', textAlign: 'center' },
  healthSub: { ...typography.bodySmall, color: 'rgba(255,255,255,0.65)', textAlign: 'center', lineHeight: 22 },
  footer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    backgroundColor: '#0B0B0B',
    zIndex: 3,
  },
  footerIntro: {
    backgroundColor: 'transparent',
  },
  imageLoadingOverlay: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 0,
  },
});
