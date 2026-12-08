/**
 * Feed Tab Screen ('/(tabs)/feed')
 *
 * Displays live Fo artifacts (/v1/artifacts) and recent sessions (/v1/sessions:recent).
 */

import { Colors } from '@/constants/colors';
import { showToast } from '@/context/ToastContext';
import {
  FoArtifact,
  FoSessionSummary,
  getArtifactSignedUrl,
  listMyArtifacts,
  listRecentSessions,
} from '@/lib/foClient';
import { AiBrain02Icon, File01Icon } from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react-native';
import { useRouter } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';

export default function FeedScreen() {
  const router = useRouter();
  const [artifacts, setArtifacts] = useState<FoArtifact[]>([]);
  const [sessions, setSessions] = useState<FoSessionSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadFeed = useCallback(async (isRefresh = false) => {
    isRefresh ? setRefreshing(true) : setLoading(true);
    try {
      const [arts, recent] = await Promise.all([
        listMyArtifacts(20).catch(() => []),
        listRecentSessions(15).catch(() => ({ sessions: [], pinnedSessions: [] })),
      ]);
      setArtifacts(arts);
      setSessions(recent.sessions);
    } catch (err: any) {
      showToast(err?.message || 'Could not load feed');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadFeed();
  }, [loadFeed]);

  const handleOpenArtifact = async (artifact: FoArtifact) => {
    try {
      const url = await getArtifactSignedUrl(artifact.id);
      if (url) {
        await WebBrowser.openBrowserAsync(url);
      }
    } catch (err: any) {
      showToast(err?.message || 'Could not open artifact');
    }
  };

  return (
    <View style={styles.container}>
      <ScrollView
        style={styles.scrollArea}
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => loadFeed(true)}
            tintColor={Colors.primary}
          />
        }
        showsVerticalScrollIndicator={false}>
        <View style={styles.titleWrapper}>
          <Text style={styles.pageTitle}>Fo Feed</Text>
          <Text style={styles.pageSubtitle}>Live artifacts & recent activity from your Fo account.</Text>
        </View>

        {loading ? (
          <View style={styles.centerBox}>
            <ActivityIndicator color={Colors.primary} />
          </View>
        ) : (
          <>
            {artifacts.length > 0 && (
              <>
                <Text style={styles.sectionLabel}>Artifacts</Text>
                {artifacts.map((art) => (
                  <TouchableOpacity
                    key={art.id}
                    style={styles.cardRow}
                    onPress={() => handleOpenArtifact(art)}
                    activeOpacity={0.75}>
                    <View style={styles.iconBadge}>
                      <HugeiconsIcon icon={File01Icon} size={20} color={Colors.primary} />
                    </View>
                    <View style={styles.cardBody}>
                      <Text style={styles.cardTitle} numberOfLines={1}>
                        {art.filename || art.kind || 'Fo Artifact'}
                      </Text>
                      <Text style={styles.cardMeta}>
                        {art.content_type || 'file'}
                        {art.byte_size ? ` • ${Math.max(1, Math.round(art.byte_size / 1024))} KB` : ''}
                      </Text>
                    </View>
                  </TouchableOpacity>
                ))}
              </>
            )}

            <Text style={styles.sectionLabel}>Recent Activity</Text>
            {sessions.length === 0 ? (
              <Text style={styles.emptyText}>No recent Fo sessions yet.</Text>
            ) : (
              sessions.map((s) => {
                const sid = s.sessionId || s.id || '';
                return (
                  <TouchableOpacity
                    key={sid}
                    style={styles.cardRow}
                    onPress={() =>
                      router.push({
                        pathname: '/(tabs)/chat',
                        params: { thread_id: sid },
                      })
                    }
                    activeOpacity={0.75}>
                    <View style={styles.iconBadge}>
                      <HugeiconsIcon icon={AiBrain02Icon} size={20} color={Colors.primary} />
                    </View>
                    <View style={styles.cardBody}>
                      <Text style={styles.cardTitle} numberOfLines={1}>
                        {s.name || s.sessionName || s.title || 'Fo Session'}
                      </Text>
                      <Text style={styles.cardMeta}>
                        {s.lastActivityAt
                          ? new Date(s.lastActivityAt).toLocaleString()
                          : 'Tap to open in chat'}
                      </Text>
                    </View>
                  </TouchableOpacity>
                );
              })
            )}
          </>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.white },
  scrollArea: { flex: 1 },
  scrollContent: { paddingBottom: 32 },
  titleWrapper: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 14 },
  pageTitle: { fontSize: 28, fontWeight: '700', color: Colors.iconDark, letterSpacing: -0.5 },
  pageSubtitle: { fontSize: 14, color: Colors.iconMuted, marginTop: 4 },
  centerBox: { paddingVertical: 48, alignItems: 'center' },
  sectionLabel: {
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 8,
    fontSize: 12,
    fontWeight: '700',
    color: Colors.iconMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  cardRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    marginHorizontal: 20,
    marginBottom: 10,
    padding: 14,
    borderRadius: 16,
    backgroundColor: '#F8F9FB',
    borderWidth: 1,
    borderColor: '#ECEEF2',
  },
  iconBadge: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#EEF3FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardBody: { flex: 1 },
  cardTitle: { fontSize: 15, fontWeight: '600', color: Colors.iconDark },
  cardMeta: { fontSize: 12, color: Colors.iconMuted, marginTop: 3 },
  emptyText: { paddingHorizontal: 20, fontSize: 14, color: Colors.iconMuted },
});
