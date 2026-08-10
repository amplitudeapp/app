import React, { useState } from 'react';
import { View, Text, StyleSheet, ScrollView } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { FloatingTabBar } from '../src/components/ui/FloatingTabBar';
import { SessionCard } from '../src/components/session/SessionCard';
import { ProgramCard } from '../src/components/program/ProgramCard';
import { Card, Badge } from '../src/components/ui/Card';
import { ScreenHeader } from '../src/components/ui/ScreenHeader';
import { spacing, radius, typography } from '../src/theme';
import { AppColors } from '../src/theme/colors';
import type { AppShadows } from '../src/theme/shadows';
import { useThemedStyles } from '../src/hooks/useThemedStyles';
import { useTheme } from '../src/context/ThemeContext';
import type { Video, Program } from '../src/types';

/**
 * Écran public de démo pour la landing page (aperçu app dans un iframe).
 * Utilise les vrais composants de l'app (FloatingTabBar, SessionCard, ProgramCard)
 * avec des données statiques — aucun contenu n'est cliquable à part la tab bar.
 * Exporté via `expo export -p web` puis copié dans la landing page.
 */

const BUCKET = 'https://wiauetxhzdfjurlpiwkv.supabase.co/storage/v1/object/public/content-images';

const ROUTES = [
  { key: 'index', name: 'index', title: 'Accueil' },
  { key: 'programs', name: 'programs', title: 'Méthodes' },
  { key: 'calendar', name: 'calendar', title: 'Calendrier' },
  { key: 'progress', name: 'progress', title: 'Progrès' },
  { key: 'community', name: 'community', title: 'Communauté' },
];

const demoVideos: Video[] = [
  {
    id: 'demo-1',
    title: 'Échauffement',
    description: '',
    durationSeconds: 420,
    requiresEquipment: false,
    thumbnailUrl: `${BUCKET}/videos-vid-echauffement/1781442748776-f3cc91df.png`,
    vimeoVideoId: '',
    type: 'mobility',
    programId: '',
    weekNumber: 1,
    orderInWeek: 1,
  },
  {
    id: 'demo-2',
    title: 'Cours signature',
    description: '',
    durationSeconds: 2100,
    requiresEquipment: false,
    thumbnailUrl: `${BUCKET}/videos-vid-ge-signature/1781442271781-009cbb9a.jpg`,
    vimeoVideoId: '',
    type: 'signature',
    programId: '',
    weekNumber: 1,
    orderInWeek: 2,
  },
  {
    id: 'demo-3',
    title: 'Mobilité de hanches',
    description: '',
    durationSeconds: 1080,
    requiresEquipment: true,
    thumbnailUrl: `${BUCKET}/videos-vid-mobilite-de-hanches/1781550778676-50d0ecd5.png`,
    vimeoVideoId: '',
    type: 'complementary',
    programId: '',
    weekNumber: 1,
    orderInWeek: 3,
  },
];

const demoPrograms: Program[] = [
  {
    id: 'demo-p1',
    methodId: '',
    title: 'Programme signature',
    subtitle: 'Débutants / intermédiaires',
    goal: 'grand-ecart',
    description: '',
    durationWeeks: 12,
    tracksProgress: true,
    coverImageUrl: `${BUCKET}/methods-meth-grand-ecart/1781515661877-59d11dd7.jpg`,
    tagline: 'La répétition crée la progression.',
    signatureSessionId: '',
    signatureSessionIds: [],
    complementarySessionIds: [],
    mobilitySessionIds: [],
    sessionSectionOrder: [],
    sortOrder: 0,
  },
  {
    id: 'demo-p2',
    methodId: '',
    title: 'Mobilité de hanches',
    subtitle: 'Débutants confirmés et +',
    goal: 'hip-mobility',
    description: '',
    durationWeeks: 6,
    tracksProgress: false,
    coverImageUrl: `${BUCKET}/methods-meth-hip-mobility/1781549550569-e3ad2fff.png`,
    tagline: 'La mobilité au service du mouvement',
    signatureSessionId: '',
    signatureSessionIds: [],
    complementarySessionIds: [],
    mobilitySessionIds: [],
    sessionSectionOrder: [],
    sortOrder: 1,
  },
  {
    id: 'demo-p3',
    methodId: '',
    title: 'Mobilité active pré training',
    subtitle: 'Tous niveaux',
    goal: 'active-flexibility',
    description: '',
    durationWeeks: 8,
    tracksProgress: false,
    coverImageUrl: `${BUCKET}/methods-meth-backbend/1782218955226-0f3477e9.jpg`,
    tagline: 'La performance commence ici.',
    signatureSessionId: '',
    signatureSessionIds: [],
    complementarySessionIds: [],
    mobilitySessionIds: [],
    sessionSectionOrder: [],
    sortOrder: 2,
  },
];

function noop() {}

function HomeTab() {
  const styles = useThemedStyles(createStyles);
  const { colors } = useTheme();
  return (
    <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
      <View style={styles.topBar}>
        <View style={styles.avatarRow}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>A</Text>
          </View>
          <View>
            <Text style={styles.greetingMuted}>Bonjour,</Text>
            <Text style={styles.greeting}>Anna</Text>
          </View>
        </View>
        <View style={styles.profileBtn}>
          <Ionicons name="person-outline" size={20} color={colors.text} />
        </View>
      </View>

      <Text style={styles.sectionTitle}>Méthode en cours</Text>
      <Card elevated style={styles.methodCard}>
        <Text style={styles.methodLabel}>PROGRAMME SIGNATURE</Text>
        <View style={styles.methodRow}>
          <View>
            <Text style={styles.methodTitle}>Grand écart latéral</Text>
            <Text style={styles.methodProgress}>25 % de progression</Text>
          </View>
          <View style={styles.ring}>
            <Text style={styles.ringText}>25%</Text>
          </View>
        </View>
        <View style={styles.resumeBtn}>
          <Text style={styles.resumeBtnText}>Reprendre</Text>
        </View>
      </Card>

      <Text style={[styles.sectionTitle, { marginTop: spacing.lg }]}>Cette semaine</Text>
      {demoVideos.map((video, i) => (
        <SessionCard
          key={video.id}
          video={video}
          completed={i === 0}
          onPress={noop}
        />
      ))}
    </ScrollView>
  );
}

function ProgramsTab() {
  const styles = useThemedStyles(createStyles);
  return (
    <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
      <ScreenHeader title="Méthodes" large />
      {demoPrograms.map((program) => (
        <ProgramCard key={program.id} program={program} showDescription={false} onPress={noop} />
      ))}
    </ScrollView>
  );
}

function CalendarTab() {
  const styles = useThemedStyles(createStyles);
  const { colors } = useTheme();
  const days = Array.from({ length: 30 }, (_, i) => i + 1);
  const trained = new Set([2, 3, 6, 9, 10, 13, 17, 18]);
  const today = 14;
  return (
    <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
      <ScreenHeader title="Calendrier" large />
      <Card elevated style={styles.methodCard}>
        <View style={styles.calendarHeader}>
          <Ionicons name="chevron-back" size={18} color={colors.text} />
          <Text style={styles.methodTitle}>Juillet 2026</Text>
          <Ionicons name="chevron-forward" size={18} color={colors.text} />
        </View>
        <View style={styles.calendarGrid}>
          {days.map((d) => (
            <View key={d} style={styles.dayCell}>
              <Text
                style={[
                  styles.dayText,
                  d === today && styles.dayTextToday,
                  trained.has(d) && styles.dayTextTrained,
                ]}
              >
                {d}
              </Text>
            </View>
          ))}
        </View>
      </Card>
      <Text style={styles.sectionTitle}>Aujourd&apos;hui</Text>
      <SessionCard video={demoVideos[2]} onPress={noop} actionIcon="add-circle" />
    </ScrollView>
  );
}

function ProgressTab() {
  const styles = useThemedStyles(createStyles);
  const bars = [40, 55, 48, 62, 58, 70, 66, 78];
  return (
    <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
      <ScreenHeader title="Progrès" large />
      <View style={styles.statsRow}>
        <Card elevated style={styles.statCard}>
          <Text style={styles.statValue}>24</Text>
          <Text style={styles.statLabel}>Séances</Text>
        </Card>
        <Card elevated style={styles.statCard}>
          <Text style={styles.statValue}>9h20</Text>
          <Text style={styles.statLabel}>Temps total</Text>
        </Card>
      </View>
      <Card elevated style={styles.chartCard}>
        <Text style={styles.methodLabel}>GRAND ÉCART — ÉVOLUTION</Text>
        <View style={styles.chartRow}>
          {bars.map((h, i) => (
            <View
              key={i}
              style={[
                styles.chartBar,
                { height: h, backgroundColor: i === bars.length - 1 ? undefined : undefined },
              ]}
            />
          ))}
        </View>
      </Card>
    </ScrollView>
  );
}

const demoPosts = [
  { name: 'Marie L.', time: '2h', text: '3 semaines de programme signature et déjà -8° sur mon grand écart 🙌', likes: 14, comments: 3 },
  { name: 'Karim B.', time: '5h', text: 'Quelqu’un a des conseils pour tenir la respiration pendant le stretching profond ?', likes: 6, comments: 8 },
];

function CommunityTab() {
  const styles = useThemedStyles(createStyles);
  const { colors } = useTheme();
  return (
    <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
      <ScreenHeader title="Communauté" large />
      <Card elevated style={styles.composer}>
        <View style={styles.composerAvatar} />
        <Text style={styles.composerText}>Partager ma progression…</Text>
      </Card>
      {demoPosts.map((post) => (
        <Card key={post.name} elevated style={styles.postCard}>
          <View style={styles.postHeader}>
            <View style={styles.postAvatar} />
            <View>
              <Text style={styles.postName}>{post.name}</Text>
              <Text style={styles.postTime}>Il y a {post.time}</Text>
            </View>
          </View>
          <Text style={styles.postText}>{post.text}</Text>
          <View style={styles.postFooter}>
            <View style={styles.postAction}>
              <Ionicons name="heart-outline" size={16} color={colors.textMuted} />
              <Text style={styles.postActionText}>{post.likes}</Text>
            </View>
            <View style={styles.postAction}>
              <Ionicons name="chatbubble-outline" size={15} color={colors.textMuted} />
              <Text style={styles.postActionText}>{post.comments}</Text>
            </View>
          </View>
        </Card>
      ))}
    </ScrollView>
  );
}

const TAB_SCREENS: Record<string, React.ComponentType> = {
  index: HomeTab,
  programs: ProgramsTab,
  calendar: CalendarTab,
  progress: ProgressTab,
  community: CommunityTab,
};

export default function AppPreviewScreen() {
  const styles = useThemedStyles(createStyles);
  const { colors } = useTheme();
  const [activeIndex, setActiveIndex] = useState(0);

  const state = { routes: ROUTES, index: activeIndex };
  const descriptors = Object.fromEntries(
    ROUTES.map((r) => [r.key, { options: { title: r.title } }])
  );
  const navigation = {
    emit: () => ({ defaultPrevented: false }),
    navigate: (name: string) => {
      const idx = ROUTES.findIndex((r) => r.name === name);
      if (idx >= 0) setActiveIndex(idx);
    },
  };

  const ActiveTab = TAB_SCREENS[ROUTES[activeIndex].name];

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <ActiveTab />
      <FloatingTabBar state={state} descriptors={descriptors} navigation={navigation} />
    </View>
  );
}

function createStyles(colors: AppColors, shadows: AppShadows) {
  return StyleSheet.create({
    root: { flex: 1 },
    scroll: {
      paddingTop: spacing.md,
      paddingBottom: 120,
      paddingHorizontal: spacing.lg,
    },
    topBar: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: spacing.lg,
    },
    avatarRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
    avatar: {
      width: 48,
      height: 48,
      borderRadius: radius.full,
      backgroundColor: colors.accent,
      alignItems: 'center',
      justifyContent: 'center',
    },
    avatarText: { ...typography.h3, color: colors.textInverse, fontFamily: 'Satoshi-Bold' },
    greetingMuted: { ...typography.caption, color: colors.textMuted, textTransform: 'none' },
    greeting: { ...typography.h3, color: colors.text },
    profileBtn: {
      width: 48,
      height: 48,
      borderRadius: radius.full,
      backgroundColor: colors.surface,
      alignItems: 'center',
      justifyContent: 'center',
      ...shadows.sm,
    },
    sectionTitle: { ...typography.label, color: colors.text, marginBottom: spacing.sm },
    methodCard: { marginBottom: spacing.lg, padding: spacing.md },
    methodLabel: {
      ...typography.caption,
      color: colors.textMuted,
    },
    methodRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginTop: spacing.xs,
    },
    methodTitle: { ...typography.h3, color: colors.text },
    methodProgress: { ...typography.bodySmall, color: colors.textSecondary, marginTop: 2 },
    ring: {
      width: 48,
      height: 48,
      borderRadius: radius.full,
      borderWidth: 3,
      borderColor: colors.accent,
      alignItems: 'center',
      justifyContent: 'center',
    },
    ringText: { ...typography.caption, color: colors.accentText, fontFamily: 'Satoshi-Bold', textTransform: 'none' },
    resumeBtn: {
      alignSelf: 'flex-start',
      backgroundColor: colors.surfaceMuted,
      borderRadius: radius.full,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.xs,
      marginTop: spacing.md,
    },
    resumeBtnText: { ...typography.label, color: colors.text },
    calendarHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: spacing.md,
    },
    calendarGrid: { flexDirection: 'row', flexWrap: 'wrap' },
    dayCell: { width: `${100 / 7}%`, alignItems: 'center', paddingVertical: spacing.xs },
    dayText: { ...typography.bodySmall, color: colors.textSecondary },
    dayTextToday: {
      backgroundColor: colors.accent,
      color: colors.textInverse,
      fontFamily: 'Satoshi-Bold',
      width: 28,
      height: 28,
      borderRadius: radius.full,
      textAlign: 'center',
      lineHeight: 28,
      overflow: 'hidden',
    },
    dayTextTrained: { color: colors.accentText, fontFamily: 'Satoshi-Bold' },
    statsRow: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.lg },
    statCard: { flex: 1, padding: spacing.md, alignItems: 'center' },
    statValue: { ...typography.h2, color: colors.text },
    statLabel: { ...typography.bodySmall, color: colors.textMuted, marginTop: spacing.xs },
    chartCard: { padding: spacing.md },
    chartRow: {
      flexDirection: 'row',
      alignItems: 'flex-end',
      gap: spacing.xs,
      marginTop: spacing.md,
      height: 90,
    },
    chartBar: {
      flex: 1,
      borderRadius: radius.sm,
      backgroundColor: colors.accentSubtle,
    },
    composer: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      padding: spacing.md,
      marginBottom: spacing.lg,
    },
    composerAvatar: { width: 32, height: 32, borderRadius: radius.full, backgroundColor: colors.accent },
    composerText: { ...typography.bodySmall, color: colors.textMuted },
    postCard: { padding: spacing.md, marginBottom: spacing.md },
    postHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: spacing.sm },
    postAvatar: { width: 32, height: 32, borderRadius: radius.full, backgroundColor: colors.surfaceMuted },
    postName: { ...typography.label, color: colors.text },
    postTime: { ...typography.caption, color: colors.textMuted, textTransform: 'none' },
    postText: { ...typography.bodySmall, color: colors.textSecondary, lineHeight: 20 },
    postFooter: { flexDirection: 'row', gap: spacing.lg, marginTop: spacing.sm },
    postAction: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
    postActionText: { ...typography.bodySmall, color: colors.textMuted },
  });
}
