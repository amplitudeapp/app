import { Tabs } from 'expo-router';
import { FloatingTabBar } from '../../src/components/ui/FloatingTabBar';
import { useTheme } from '../../src/context/ThemeContext';
import { useTranslation } from '../../src/context/LocaleContext';
import { useResponsive, SIDEBAR_WIDTH } from '../../src/hooks/useResponsive';

export default function TabsLayout() {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const { isTablet } = useResponsive();

  return (
    <Tabs
      tabBar={(props) => <FloatingTabBar {...props} />}
      screenOptions={{
        headerShown: false,
        tabBarShowLabel: false,
        sceneStyle: {
          backgroundColor: colors.background,
          paddingLeft: isTablet ? SIDEBAR_WIDTH : 0,
        },
      }}
    >
      <Tabs.Screen name="index" options={{ title: t('tabs.home') }} />
      <Tabs.Screen name="programs" options={{ title: t('tabs.programs') }} />
      <Tabs.Screen name="calendar" options={{ title: t('tabs.calendar') }} />
      <Tabs.Screen name="progress" options={{ title: t('tabs.progress') }} />
      <Tabs.Screen name="community" options={{ title: t('tabs.community') }} />
    </Tabs>
  );
}
