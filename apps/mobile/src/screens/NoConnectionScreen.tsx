import { useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../auth/AuthProvider';
import { colors, opacity, radius, spacing, type } from '../ui/theme';

/**
 * Launch only: there is a stored session, but the server could not be
 * reached to confirm it, so we cannot yet tell Unlock from Login.
 * Nothing was cleared. Retry runs the same restore as launch; on success
 * the provider's status changes and the router moves on by itself.
 */
export default function NoConnectionScreen() {
  const { retry } = useAuth();
  const [retrying, setRetrying] = useState(false);

  async function onRetry() {
    setRetrying(true);
    try {
      await retry();
    } finally {
      setRetrying(false);
    }
  }

  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.body}>
        <Text style={styles.title} accessibilityRole="header">
          Can't reach NeoBank
        </Text>
        <Text style={styles.message}>
          Check your internet connection and try again. You’re still signed in.
        </Text>
      </View>

      <Pressable
        onPress={onRetry}
        disabled={retrying}
        accessibilityRole="button"
        accessibilityState={{ disabled: retrying, busy: retrying }}
        style={({ pressed }) => [
          styles.button,
          (pressed || retrying) && styles.buttonDimmed,
        ]}
      >
        {retrying ? (
          <ActivityIndicator
            color={colors.onPrimary}
            accessibilityLabel="Retrying"
          />
        ) : (
          <Text style={styles.buttonText}>Try again</Text>
        )}
      </Pressable>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
    paddingHorizontal: spacing.xl,
    paddingBottom: spacing.xl,
  },
  body: { flex: 1, justifyContent: 'center', gap: spacing.md },
  title: type.title,
  message: type.body,
  button: {
    height: 52,
    borderRadius: radius.md,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonDimmed: { opacity: opacity.dimmed },
  buttonText: { ...type.button, color: colors.onPrimary },
});
