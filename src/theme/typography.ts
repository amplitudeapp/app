import { TextStyle } from 'react-native';
import { fonts } from './fonts';

export const typography = {
  display: {
    fontFamily: fonts.black,
    fontSize: 34,
    letterSpacing: -0.8,
    lineHeight: 40,
  } satisfies TextStyle,
  h1: {
    fontFamily: fonts.bold,
    fontSize: 28,
    letterSpacing: -0.5,
    lineHeight: 34,
  } satisfies TextStyle,
  h2: {
    fontFamily: fonts.bold,
    fontSize: 22,
    letterSpacing: -0.3,
    lineHeight: 28,
  } satisfies TextStyle,
  h3: {
    fontFamily: fonts.medium,
    fontSize: 18,
    letterSpacing: -0.2,
    lineHeight: 24,
  } satisfies TextStyle,
  body: {
    fontFamily: fonts.regular,
    fontSize: 16,
    lineHeight: 24,
  } satisfies TextStyle,
  bodySmall: {
    fontFamily: fonts.regular,
    fontSize: 14,
    lineHeight: 20,
  } satisfies TextStyle,
  caption: {
    fontFamily: fonts.medium,
    fontSize: 11,
    letterSpacing: 1,
    lineHeight: 14,
    textTransform: 'uppercase' as TextStyle['textTransform'],
  } satisfies TextStyle,
  label: {
    fontFamily: fonts.medium,
    fontSize: 15,
    letterSpacing: 0,
    lineHeight: 20,
  } satisfies TextStyle,
} as const;
