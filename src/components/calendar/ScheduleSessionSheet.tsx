import React, { useEffect, useMemo, useState } from 'react';
import {
  Modal,
  View,
  Text,
  StyleSheet,
  Pressable,
  ScrollView,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { format } from 'date-fns';
import { ProgramCard } from '../program/ProgramCard';
import { SessionCard } from '../session/SessionCard';
import { useMethods, useProgramsByMethod, useProgram } from '../../hooks/useContent';
import { useAuth } from '../../context/AuthContext';
import { getProgramsByMethodSnapshot, loadProgramsByMethod } from '../../lib/contentStore';
import { methodToCardProgram } from '../../lib/mappers';
import { getDirectProgramId } from '../../navigation/methodNavigation';
import {
  schedulePlannedSessionReminder,
} from '../../lib/scheduledSessionReminders';
import { getOrderedProgramSessionSections } from '../../lib/programSessions';
import { notificationService } from '../../services/notifications';
import { api } from '../../services/api/client';
import { Method, Program, ScheduledSession, Video } from '../../types';
import { spacing, radius, typography } from '../../theme';
import { AppColors } from '../../theme/colors';
import type { AppShadows } from '../../theme/shadows';
import { useThemedStyles } from '../../hooks/useThemedStyles';
import { useTheme } from '../../context/ThemeContext';
import { useTranslation } from '../../context/LocaleContext';

interface ScheduleSessionSheetProps {
  visible: boolean;
  selectedDate: Date;
  onClose: () => void;
  onScheduled: (session?: ScheduledSession) => void;
}

type Step = 'method' | 'program' | 'session';

export function ScheduleSessionSheet({
  visible,
  selectedDate,
  onClose,
  onScheduled,
}: ScheduleSessionSheetProps) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useTheme();
  const { t, dateLocale } = useTranslation();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();

  const [step, setStep] = useState<Step>('method');
  const [selectedMethodId, setSelectedMethodId] = useState<string | null>(null);
  const [selectedProgramId, setSelectedProgramId] = useState<string | null>(null);
  const [submittingId, setSubmittingId] = useState<string | null>(null);

  const { methods, loading: methodsLoading } = useMethods();
  const { programs, loading: programsLoading } = useProgramsByMethod(selectedMethodId ?? '');
  const { program, videos, loading: sessionsLoading } = useProgram(
    step === 'session' ? (selectedProgramId ?? '') : ''
  );

  useEffect(() => {
    if (!visible) {
      setStep('method');
      setSelectedMethodId(null);
      setSelectedProgramId(null);
      setSubmittingId(null);
    }
  }, [visible]);

  const selectedMethod = methods.find((method) => method.id === selectedMethodId);
  const selectedProgram = programs.find((program) => program.id === selectedProgramId);

  const sessionSections = useMemo(() => {
    if (!program) return [];

    return getOrderedProgramSessionSections(program, videos).map((section) => ({
      type: section.type,
      title: t(`calendar.sessionTypes.${section.type}`),
      videos: section.videos,
    }));
  }, [program, videos, t]);

  const stepTitle = useMemo(() => {
    switch (step) {
      case 'method':
        return t('calendar.chooseMethod');
      case 'program':
        return t('calendar.chooseProgram');
      case 'session':
        return t('calendar.chooseSession');
    }
  }, [step, t]);

  const loading =
    step === 'method'
      ? methodsLoading && methods.length === 0
      : step === 'program'
        ? programsLoading && programs.length === 0
        : sessionsLoading && sessionSections.length === 0;

  const handleBack = () => {
    if (step === 'session') {
      if (getDirectProgramId(programs)) {
        setSelectedMethodId(null);
        setSelectedProgramId(null);
        setStep('method');
        return;
      }
      setSelectedProgramId(null);
      setStep('program');
      return;
    }
    if (step === 'program') {
      setSelectedMethodId(null);
      setStep('method');
      return;
    }
    onClose();
  };

  const selectMethod = (method: Method) => {
    setSelectedMethodId(method.id);

    const cachedPrograms = getProgramsByMethodSnapshot(method.id).data;
    if (cachedPrograms.length > 0) {
      const directProgramId = getDirectProgramId(cachedPrograms);
      if (directProgramId) {
        setSelectedProgramId(directProgramId);
        setStep('session');
        return;
      }
      setStep('program');
      return;
    }

    setStep('program');
    void loadProgramsByMethod(method.id).then((methodPrograms) => {
      const directProgramId = getDirectProgramId(methodPrograms);
      if (directProgramId) {
        setSelectedProgramId(directProgramId);
        setStep('session');
      }
    });
  };

  const selectProgram = (target: Program) => {
    setSelectedProgramId(target.id);
    setStep('session');
  };

  const handleSelectSession = async (video: Video) => {
    if (!user || !selectedProgramId || submittingId) return;

    setSubmittingId(video.id);
    try {
      const session = await api.sessions.schedule(user.id, {
        videoId: video.id,
        programId: selectedProgramId,
        scheduledDate: format(selectedDate, 'yyyy-MM-dd'),
      });

      const prefs = await api.notifications.getPreferences().catch(() => null);
      if (!prefs || prefs.sessionReminders) {
        await notificationService.requestPermissions();
        await schedulePlannedSessionReminder(session, {
          title: t('calendar.plannedSessionNotifTitle'),
          body: session.videoTitle
            ? t('calendar.plannedSessionNotifBody', { title: session.videoTitle })
            : t('calendar.plannedSessionNotifBodyFallback'),
        });
      }

      onScheduled(session);
      onClose();
    } catch (error) {
      console.warn('[ScheduleSessionSheet]', error);
      Alert.alert(t('common.error'), t('calendar.scheduleError'));
    } finally {
      setSubmittingId(null);
    }
  };

  const renderEmpty = (message: string) => (
    <Text style={styles.empty}>{message}</Text>
  );

  const renderContent = () => {
    if (loading) {
      return <ActivityIndicator color={colors.accentText} style={styles.loader} />;
    }

    if (step === 'method') {
      if (methods.length === 0) {
        return renderEmpty(t('calendar.noMethodsAvailable'));
      }

      return (
        <ScrollView
          style={styles.list}
          contentContainerStyle={styles.cardList}
          showsVerticalScrollIndicator={false}
        >
          {methods.map((method) => (
            <ProgramCard
              key={method.id}
              program={methodToCardProgram(method)}
              hideDuration
              onPress={() => selectMethod(method)}
            />
          ))}
        </ScrollView>
      );
    }

    if (step === 'program') {
      if (programs.length === 0) {
        return renderEmpty(t('calendar.noProgramsAvailable'));
      }

      return (
        <ScrollView
          style={styles.list}
          contentContainerStyle={styles.cardList}
          showsVerticalScrollIndicator={false}
        >
          {programs.map((target) => (
            <ProgramCard
              key={target.id}
              program={target}
              onPress={() => selectProgram(target)}
            />
          ))}
        </ScrollView>
      );
    }

    if (sessionSections.length === 0) {
      return renderEmpty(t('calendar.noSessionsAvailable'));
    }

    return (
      <ScrollView
        style={styles.list}
        contentContainerStyle={styles.sessionList}
        showsVerticalScrollIndicator={false}
      >
        {sessionSections.map((section) => (
          <View key={section.type} style={styles.section}>
            <Text style={styles.sectionTitle}>{section.title}</Text>
            {section.videos.map((video, index) => {
              const busy = submittingId === video.id;

              return (
                <SessionCard
                  key={video.id}
                  video={video}
                  index={
                    section.type === 'complementary'
                      ? String.fromCharCode(65 + index)
                      : undefined
                  }
                  busy={busy}
                  actionIcon="add-circle"
                  onPress={() => handleSelectSession(video)}
                />
              );
            })}
          </View>
        ))}
      </ScrollView>
    );
  };

  const breadcrumb = useMemo(() => {
    const parts: string[] = [];
    if (selectedMethod) parts.push(selectedMethod.title);
    if (selectedProgram && step === 'session') parts.push(selectedProgram.title);
    return parts.join(' · ');
  }, [selectedMethod, selectedProgram, step]);

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.root}>
        <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel={t('common.close')} />

        <View style={[styles.sheet, { paddingBottom: insets.bottom + spacing.md }]}>
          <View style={styles.handle} />
          <View style={styles.header}>
            <View style={styles.headerMain}>
              <View style={styles.headerTop}>
                {step !== 'method' ? (
                  <Pressable onPress={handleBack} hitSlop={12} style={styles.backBtn}>
                    <Ionicons name="chevron-back" size={20} color={colors.text} />
                  </Pressable>
                ) : null}
                <Text style={styles.title}>{stepTitle}</Text>
              </View>
              <Text style={styles.subtitle}>
                {format(selectedDate, 'EEEE d MMMM', { locale: dateLocale })}
              </Text>
              {breadcrumb ? <Text style={styles.breadcrumb}>{breadcrumb}</Text> : null}
            </View>
            <Pressable onPress={onClose} hitSlop={12}>
              <Ionicons name="close" size={22} color={colors.textSecondary} />
            </Pressable>
          </View>

          {renderContent()}
        </View>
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
      backgroundColor: colors.background,
      borderTopLeftRadius: radius.xl,
      borderTopRightRadius: radius.xl,
      paddingTop: spacing.sm,
      paddingHorizontal: spacing.lg,
      maxHeight: '92%',
      ...shadows.lg,
    },
    handle: {
      alignSelf: 'center',
      width: 40,
      height: 4,
      borderRadius: radius.full,
      backgroundColor: colors.borderSubtle,
      marginBottom: spacing.md,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      justifyContent: 'space-between',
      marginBottom: spacing.md,
      gap: spacing.md,
    },
    headerMain: {
      flex: 1,
      gap: spacing.xs,
    },
    headerTop: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
    },
    backBtn: {
      marginLeft: -spacing.xs,
      padding: spacing.xs,
    },
    title: {
      ...typography.h3,
      color: colors.text,
      flex: 1,
    },
    subtitle: {
      ...typography.bodySmall,
      color: colors.textMuted,
      textTransform: 'capitalize',
    },
    breadcrumb: {
      ...typography.caption,
      color: colors.textSecondary,
    },
    loader: {
      marginVertical: spacing.xl,
    },
    empty: {
      ...typography.body,
      color: colors.textMuted,
      textAlign: 'center',
      paddingVertical: spacing.xl,
    },
    list: {
      maxHeight: 560,
    },
    cardList: {
      paddingBottom: spacing.md,
    },
    sessionList: {
      paddingBottom: spacing.md,
      gap: spacing.sm,
    },
    section: {
      gap: spacing.xs,
      marginBottom: spacing.sm,
    },
    sectionTitle: {
      ...typography.label,
      color: colors.textMuted,
      marginBottom: spacing.xs,
    },
  });
}
