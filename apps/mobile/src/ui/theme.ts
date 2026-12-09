import { StyleSheet } from 'react-native';
/**
 * Shared design tokens. Screens import these instead of repeating hex
 * values, so a colour change is one edit and the app stays consistent.
 *
 * Deliberately small: only values that more than one screen uses. Light
 * theme only for launch (app.json userInterfaceStyle: light).
 */
export const colors = {
  background: '#FFFFFF',
  surface: '#F9FAFB', // cards, list rows
  border: '#E5E7EB',
  inputBorder: '#D1D5DB',
  ink: '#111827', // primary text
  label: '#374151',
  muted: '#4B5563', // secondary text
  faint: '#6B7280', // timestamps, captions
  primary: '#1D4ED8',
  onPrimary: '#FFFFFF',
  error: '#B91C1C',
  credit: '#047857', // money in
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
} as const;

export const radius = {
  sm: 10,
  md: 12,
} as const;

/** Feedback on a pressed or disabled control: every button and tappable card. */
export const opacity = {
  dimmed: 0.6,
} as const;

// StyleSheet.create (not `as const`): it checks each entry against RN's
// TextStyle and keeps fontVariant a mutable array, which TextStyle requires.
export const type = StyleSheet.create({
  title: { fontSize: 24, fontWeight: '600', color: colors.ink },
  body: { fontSize: 16, lineHeight: 22, color: colors.muted },
  caption: { fontSize: 13, color: colors.faint },
  // Money: tabular digits so amounts line up in a column, whatever the digits.
  amount: { fontSize: 16, fontWeight: '600', color: colors.ink, fontVariant: ['tabular-nums'] },
  amountLarge: { fontSize: 32, fontWeight: '700', color: colors.ink, fontVariant: ['tabular-nums'] },
  // Button and link labels. No colour: it depends on what the label sits on
  // (onPrimary on a filled button, primary for a text link, ink on an outline).
  button: { fontSize: 16, fontWeight: '600' },
  error: { fontSize: 14, color: colors.error },
});
