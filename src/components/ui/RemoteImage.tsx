import React from 'react';
import { View, StyleSheet, ViewStyle, StyleProp } from 'react-native';
import { Image, ImageContentFit } from 'expo-image';
import { useTheme } from '../../context/ThemeContext';

type RemoteImageProps = {
  uri?: string | null;
  style?: StyleProp<ViewStyle>;
  contentFit?: ImageContentFit;
};

export function RemoteImage({ uri, style, contentFit = 'cover' }: RemoteImageProps) {
  const { colors } = useTheme();

  if (!uri) {
    return <View style={[style, styles.placeholder, { backgroundColor: colors.surfaceMuted }]} />;
  }

  return (
    <Image
      source={{ uri }}
      style={style}
      contentFit={contentFit}
      cachePolicy="memory-disk"
      transition={200}
    />
  );
}

const styles = StyleSheet.create({
  placeholder: {
    overflow: 'hidden',
  },
});
