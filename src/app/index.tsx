/**
 * Sign In Screen Route ('/')
 *
 * Authenticates directly against https://login.wajo.ai via OAuth2 PKCE (wajo://auth),
 * with an optional manual token entry fallback in case the official Wajo app owns
 * the wajo:// URL scheme on the device.
 */

import { Colors } from '@/constants/colors';
import { showToast } from '@/context/ToastContext';
import {
  extractAuthCodeFromUrl,
  getStoredSession,
  prepareWajoPkceLogin,
  redeemWajoAuthCode,
  saveManualTokenSession,
  WAJO_REDIRECT_URI,
} from '@/lib/foAuth';
import { AiSparklesIcon } from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react-native';
import { useRouter } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

WebBrowser.maybeCompleteAuthSession();

export default function SignInScreen() {
  const [loading, setLoading] = useState(false);
  const [showManual, setShowManual] = useState(false);
  const [manualToken, setManualToken] = useState('');
  const [manualRefresh, setManualRefresh] = useState('');
  const router = useRouter();

  useEffect(() => {
    getStoredSession().then((session) => {
      if (session?.token) {
        router.replace('/(tabs)/chat');
      }
    });
  }, [router]);

  const handleWajoSignIn = async () => {
    setLoading(true);
    try {
      const { loginUrl, codeVerifier } = await prepareWajoPkceLogin();
      const result = await WebBrowser.openAuthSessionAsync(loginUrl, WAJO_REDIRECT_URI);

      if (result.type !== 'success' || !result.url) {
        setLoading(false);
        return;
      }

      const code = extractAuthCodeFromUrl(result.url);
      if (!code) {
        throw new Error('No auth code returned from Wajo login.');
      }

      await redeemWajoAuthCode(code, codeVerifier);
      router.replace('/(tabs)/chat');
    } catch (err: any) {
      showToast(err?.message || 'Wajo sign-in failed');
    } finally {
      setLoading(false);
    }
  };

  const handleManualSave = async () => {
    setLoading(true);
    try {
      await saveManualTokenSession(manualToken, manualRefresh);
      router.replace('/(tabs)/chat');
    } catch (err: any) {
      showToast(err?.message || 'Invalid token');
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom', 'left', 'right']}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.content}>
        <View style={styles.logoWrapper}>
          <View style={styles.glowRing} />
          <View style={styles.iconContainer}>
            <HugeiconsIcon
              icon={AiSparklesIcon}
              size={40}
              color={Colors.white}
              strokeWidth={1.75}
            />
          </View>
          <View style={styles.brandRow}>
            <Text style={styles.brandName}>Fo</Text>
            <Text style={styles.aiText}> Muse</Text>
          </View>
          <Text style={styles.tagline}>Your Wajo Fo Multi-Bot Companion</Text>
        </View>

        <View style={styles.actionContainer}>
          <Pressable
            onPress={handleWajoSignIn}
            disabled={loading}
            style={({ pressed }) => [
              styles.button,
              pressed && styles.buttonPressed,
              loading && styles.buttonDisabled,
            ]}
            accessibilityRole="button"
            accessibilityLabel="Sign in with Wajo">
            {loading ? (
              <ActivityIndicator size="small" color={Colors.white} />
            ) : (
              <Text style={styles.buttonText}>Sign in with Wajo</Text>
            )}
          </Pressable>

          <TouchableOpacity
            onPress={() => setShowManual((v) => !v)}
            style={styles.manualToggle}
            activeOpacity={0.7}>
            <Text style={styles.manualToggleText}>
              {showManual ? 'Hide manual token login' : 'Use Wajo token instead'}
            </Text>
          </TouchableOpacity>

          {showManual && (
            <View style={styles.manualBox}>
              <TextInput
                style={styles.input}
                placeholder="Paste wajo_token"
                placeholderTextColor={Colors.iconMuted}
                value={manualToken}
                onChangeText={setManualToken}
                autoCapitalize="none"
                autoCorrect={false}
              />
              <TextInput
                style={styles.input}
                placeholder="Optional refresh_token"
                placeholderTextColor={Colors.iconMuted}
                value={manualRefresh}
                onChangeText={setManualRefresh}
                autoCapitalize="none"
                autoCorrect={false}
              />
              <TouchableOpacity
                style={styles.secondaryButton}
                onPress={handleManualSave}
                disabled={loading}
                activeOpacity={0.8}>
                <Text style={styles.secondaryButtonText}>Continue with Token</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.white,
  },
  content: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 24,
    paddingTop: 64,
    paddingBottom: 40,
    width: '100%',
    maxWidth: 420,
    alignSelf: 'center',
  },
  logoWrapper: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  glowRing: {
    position: 'absolute',
    width: 112,
    height: 112,
    borderRadius: 56,
    backgroundColor: Colors.primaryGlow,
  },
  iconContainer: {
    width: 84,
    height: 84,
    borderRadius: 42,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: Colors.primary,
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.35,
    shadowRadius: 20,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    marginTop: 20,
  },
  brandName: {
    fontSize: 34,
    fontWeight: '800',
    color: Colors.iconDark,
    letterSpacing: -0.8,
  },
  aiText: {
    fontSize: 34,
    fontWeight: '800',
    color: Colors.primary,
    letterSpacing: -0.8,
  },
  tagline: {
    marginTop: 8,
    fontSize: 15,
    color: Colors.iconMuted,
  },
  actionContainer: {
    width: '100%',
    gap: 12,
  },
  button: {
    width: '100%',
    height: 54,
    borderRadius: 27,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonPressed: {
    opacity: 0.9,
    transform: [{ scale: 0.99 }],
  },
  buttonDisabled: {
    opacity: 0.6,
  },
  buttonText: {
    color: Colors.white,
    fontSize: 16,
    fontWeight: '700',
  },
  manualToggle: {
    alignItems: 'center',
    paddingVertical: 6,
  },
  manualToggleText: {
    fontSize: 13,
    color: Colors.iconMuted,
    fontWeight: '500',
  },
  manualBox: {
    gap: 10,
    backgroundColor: '#F7F8FA',
    padding: 14,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E8EAEE',
  },
  input: {
    backgroundColor: Colors.white,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E1E4E8',
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: Colors.iconDark,
  },
  secondaryButton: {
    height: 44,
    borderRadius: 12,
    backgroundColor: Colors.iconDark,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryButtonText: {
    color: Colors.white,
    fontSize: 14,
    fontWeight: '600',
  },
});
