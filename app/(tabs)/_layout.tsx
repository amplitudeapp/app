import { Tabs } from 'expo-router';
import { FloatingTabBar } from '../../src/components/ui/FloatingTabBar';
import { useTheme } from '../../src/context/ThemeContext';
import { useTranslation } from '../../src/context/LocaleContext';

export default function TabsLayout() {
  const { colors } = useTheme();
  const { t } = useTranslation();

  return (
    <Tabs
      tabBar={(props) => <FloatingTabBar {...props} />}
      screenOptions={{
        headerShown: false,
        tabBarShowLabel: false,
        sceneStyle: { backgroundColor: colors.background },
      }}
    >
      <Tabs.Screen name="index" options={{ title: t('tabs.home') }} />
      <Tabs.Screen name="programs" options={{ title: t('tabs.programs') }} />
      <Tabs.Screen name="calendar" options={{ title: t('tabs.calendar'), href: null }} />
      <Tabs.Screen name="progress" options={{ title: t('tabs.progress') }} />
      <Tabs.Screen name="community" options={{ title: t('tabs.community') }} />
    </Tabs>
  );
}
