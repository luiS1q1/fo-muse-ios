/**
 * Settings Tab Screen ('/(tabs)/settings')
 *
 * Displays live Wajo profile & billing meters, links to Tools & Connections (OAuth + MCP),
 * and handles real Sign Out via /auth/native-signout.
 */

import { Colors } from '@/constants/colors';
import { showToast } from '@/context/ToastContext';
import { signOutWajo } from '@/lib/foAuth';
import { FoBillingInfo, FoUserProfile, getMyBilling, getUserProfile } from '@/lib/foClient';
import {
  ArrowRight01Icon,
  Grid02Icon,
  HelpCircleIcon,
  Logout01Icon,
} from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react-native';
import { useRouter } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';

export default function SettingsScreen() {
  const router = useRouter();
  const [profile, setProfile] = useState<FoUserProfile | null>(null);
  const [billing, setBilling] = useState<FoBillingInfo | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      getUserProfile().catch(() => null),
      getMyBilling().catch(() => null),
    ])
      .then(([p, b]) => {
        setProfile(p);
        setBilling(b);
      })
      .finally(() => setLoading(false));
  }, []);

  const handleSignOut = async () => {
    await signOutWajo();
    showToast('Signed out of Wajo');
    router.replace('/');
  };

  const firstMeter = billing?.meters?.[0];
  const percentUsed =
    firstMeter && firstMeter.limit
      ? Math.min(100, Math.round(((firstMeter.used || 0) / firstMeter.limit) * 100))
      : 0;

  return (
    <View style={styles.container}>
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}>
        <View style={styles.headerRow}>
          <Text style={styles.pageTitle}>Settings</Text>
          {profile?.email ? (
            <Text style={styles.accountEmail}>
              {profile.displayName || profile.firstName || 'Wajo User'} • {profile.email}
            </Text>
          ) : null}
        </View>

        <View style={styles.planCard}>
          {loading ? (
            <ActivityIndicator color={Colors.primary} />
          ) : (
            <>
              <View style={styles.planHeaderRow}>
                <Text style={styles.planTitle}>
                  {billing?.tierName || billing?.tier || 'Wajo Plan'}
                </Text>
                {firstMeter?.limit ? (
                  <Text style={styles.planUsageText}>{percentUsed}% used</Text>
                ) : null}
              </View>
              <Text style={styles.planResetText}>
                {billing?.status ? `Status: ${billing.status}` : 'Connected to Wajo Fo'}
              </Text>
              {firstMeter?.limit ? (
                <View style={styles.progressBarTrack}>
                  <View style={[styles.progressBarFill, { width: `${percentUsed}%` }]} />
                </View>
              ) : null}
            </>
          )}
        </View>

        <View style={styles.groupCard}>
          <TouchableOpacity
            style={styles.listItem}
            onPress={() => router.push('/tools' as any)}
            activeOpacity={0.65}>
            <View style={styles.listIconCol}>
              <HugeiconsIcon icon={Grid02Icon} size={22} color={Colors.iconDark} strokeWidth={2} />
            </View>
            <Text style={styles.listLabel}>Tools, OAuth & MCP Servers</Text>
            <HugeiconsIcon icon={ArrowRight01Icon} size={20} color={Colors.iconMuted} />
          </TouchableOpacity>

          <View style={styles.rowDivider} />

          <TouchableOpacity
            style={styles.listItem}
            onPress={() => WebBrowser.openBrowserAsync('https://wajo.ai')}
            activeOpacity={0.65}>
            <View style={styles.listIconCol}>
              <HugeiconsIcon icon={HelpCircleIcon} size={22} color={Colors.iconDark} strokeWidth={2} />
            </View>
            <Text style={styles.listLabel}>Open Wajo Web (MCP & Billing)</Text>
            <HugeiconsIcon icon={ArrowRight01Icon} size={20} color={Colors.iconMuted} />
          </TouchableOpacity>

          <View style={styles.rowDivider} />

          <TouchableOpacity
            style={styles.listItem}
            onPress={handleSignOut}
            activeOpacity={0.65}>
            <View style={styles.listIconCol}>
              <HugeiconsIcon icon={Logout01Icon} size={22} color={Colors.error} strokeWidth={2} />
            </View>
            <Text style={[styles.listLabel, { color: Colors.error }]}>Sign Out</Text>
            <HugeiconsIcon icon={ArrowRight01Icon} size={20} color={Colors.iconMuted} />
          </TouchableOpacity>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.white },
  scrollView: { flex: 1 },
  scrollContent: { paddingBottom: 32 },
  headerRow: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 16 },
  pageTitle: { fontSize: 28, fontWeight: '700', color: Colors.iconDark, letterSpacing: -0.5 },
  accountEmail: { fontSize: 13, color: Colors.iconMuted, marginTop: 4 },
  planCard: {
    marginHorizontal: 20,
    marginBottom: 20,
    backgroundColor: '#FAFAFB',
    borderRadius: 20,
    padding: 18,
    borderWidth: 1,
    borderColor: '#ECEEF0',
  },
  planHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  planTitle: { fontSize: 16, fontWeight: '700', color: Colors.iconDark },
  planUsageText: { fontSize: 13, fontWeight: '600', color: Colors.primary },
  planResetText: { fontSize: 13, color: Colors.iconMuted, marginBottom: 10 },
  progressBarTrack: {
    height: 8,
    borderRadius: 4,
    backgroundColor: '#E6E8EC',
    overflow: 'hidden',
  },
  progressBarFill: {
    height: '100%',
    backgroundColor: Colors.primary,
    borderRadius: 4,
  },
  groupCard: {
    marginHorizontal: 20,
    borderRadius: 20,
    backgroundColor: '#FAFAFB',
    borderWidth: 1,
    borderColor: '#ECEEF0',
    overflow: 'hidden',
  },
  listItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 15,
  },
  listIconCol: { width: 32, alignItems: 'flex-start' },
  listLabel: { flex: 1, fontSize: 15, fontWeight: '600', color: Colors.iconDark },
  rowDivider: { height: 1, backgroundColor: '#ECEEF0', marginLeft: 48 },
});
