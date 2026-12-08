/**
 * Ideas Tab Screen ('/(tabs)/ideas')
 *
 * Loads live Fo Suggestions (/v1/attention:mine) and Fompts (/v1/users/fompts:feed).
 * Tapping any card opens a new Fo chat pre-filled with that prompt.
 */

import { Colors } from '@/constants/colors';
import { showToast } from '@/context/ToastContext';
import {
  FoAttentionItem,
  FoFomptCard,
  generateSessionId,
  listFomptsFeed,
  listMySuggestions,
  refreshMySuggestions,
} from '@/lib/foClient';
import { useRouter } from 'expo-router';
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

interface IdeaCard {
  id: string;
  icon: string;
  title: string;
  description: string;
  prompt: string;
}

export default function IdeasScreen() {
  const router = useRouter();
  const [ideas, setIdeas] = useState<IdeaCard[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadIdeas = useCallback(async (isRefresh = false) => {
    isRefresh ? setRefreshing(true) : setLoading(true);
    try {
      if (isRefresh) {
        await refreshMySuggestions().catch(() => {});
      }
      const [suggestions, fompts] = await Promise.all([
        listMySuggestions(15).catch(() => [] as FoAttentionItem[]),
        listFomptsFeed(15).catch(() => [] as FoFomptCard[]),
      ]);

      const mappedSuggestions: IdeaCard[] = suggestions.map((s) => ({
        id: `sug-${s.id}`,
        icon: '✨',
        title: s.summary || s.category || 'Fo Suggestion',
        description: s.suggestedPrompt || 'Tap to run this suggestion with Fo',
        prompt: s.suggestedPrompt || s.summary || '',
      }));

      const mappedFompts: IdeaCard[] = fompts
        .filter((f) => f.fompt?.title)
        .map((f, idx) => ({
          id: `fompt-${f.fompt?.id || idx}`,
          icon: '💡',
          title: f.fompt?.title || 'Prompt Template',
          description:
            f.fompt?.description ||
            (f.owner?.displayName ? `By ${f.owner.displayName}` : 'Shared Fo prompt'),
          prompt: f.fompt?.description || f.fompt?.title || '',
        }));

      setIdeas([...mappedSuggestions, ...mappedFompts]);
    } catch (err: any) {
      showToast(err?.message || 'Could not load ideas');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadIdeas();
  }, [loadIdeas]);

  const handleLaunchIdea = async (idea: IdeaCard) => {
    try {
      const sessionId = await generateSessionId();
      router.push({
        pathname: '/(tabs)/chat',
        params: {
          thread_id: sessionId,
          initial_prompt: idea.prompt || idea.title,
        },
      });
    } catch (err: any) {
      showToast(err?.message || 'Could not start Fo chat');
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
            onRefresh={() => loadIdeas(true)}
            tintColor={Colors.primary}
          />
        }
        showsVerticalScrollIndicator={false}>
        <View style={styles.titleWrapper}>
          <Text style={styles.pageTitle}>Ideas</Text>
          <Text style={styles.pageSubtitle}>Fo suggestions & Fompts — tap to launch a chat.</Text>
        </View>

        {loading ? (
          <View style={styles.centerBox}>
            <ActivityIndicator color={Colors.primary} />
          </View>
        ) : ideas.length === 0 ? (
          <View style={styles.centerBox}>
            <Text style={styles.emptyText}>Pull down to refresh Fo suggestions.</Text>
          </View>
        ) : (
          ideas.map((item, index) => (
            <View key={item.id}>
              <TouchableOpacity
                style={styles.ideaRow}
                onPress={() => handleLaunchIdea(item)}
                activeOpacity={0.75}>
                <View style={styles.iconContainer}>
                  <Text style={styles.iconEmoji}>{item.icon}</Text>
                </View>
                <View style={styles.textContainer}>
                  <Text style={styles.ideaTitle}>{item.title}</Text>
                  <Text style={styles.ideaDescription} numberOfLines={3}>
                    {item.description}
                  </Text>
                </View>
              </TouchableOpacity>
              {index < ideas.length - 1 && <View style={styles.divider} />}
            </View>
          ))
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.white },
  scrollArea: { flex: 1 },
  scrollContent: { paddingBottom: 24 },
  titleWrapper: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 16 },
  pageTitle: { fontSize: 28, fontWeight: '700', color: Colors.iconDark, letterSpacing: -0.5 },
  pageSubtitle: { fontSize: 14, color: Colors.iconMuted, marginTop: 4 },
  centerBox: { paddingVertical: 48, alignItems: 'center' },
  emptyText: { fontSize: 14, color: Colors.iconMuted },
  ideaRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingHorizontal: 20,
    paddingVertical: 16,
    gap: 14,
  },
  iconContainer: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  iconEmoji: { fontSize: 28 },
  textContainer: { flex: 1 },
  ideaTitle: { fontSize: 16, fontWeight: '700', color: Colors.iconDark, lineHeight: 22 },
  ideaDescription: { fontSize: 14, color: '#707070', lineHeight: 20, marginTop: 4 },
  divider: { height: 1, backgroundColor: '#F0F0F2', marginLeft: 74 },
});
