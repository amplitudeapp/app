import React from 'react';
import { View, Image, StyleSheet, ActivityIndicator } from 'react-native';
import { spacing } from '../../theme';
import { BRAND_ACCENT } from '../../theme/brand';

export function AppLaunchScreen() {
  return (
    <View style={styles.container}>
      <Image
        source={require('../../../assets/amplitude-logo.png')}
        style={styles.logo}
        resizeMode="contain"
        accessibilityLabel="Amplitude"
      />
      <ActivityIndicator size="small" color={BRAND_ACCENT} style={styles.loader} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000000',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.xl,
  },
  logo: {
    width: 200,
    height: 40,
  },
  loader: {
    marginTop: spacing.xl,
  },
});
