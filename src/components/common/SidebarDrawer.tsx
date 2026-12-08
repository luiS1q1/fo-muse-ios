/**
 * SidebarDrawer Component
 *
 * Slide-in drawer for switching between:
 * 1. Custom Multi-Bot Personas (each with its own role prompt & Fo session)
 * 2. Live Fo recent & pinned sessions (with search, create & delete)
 */

import { Colors } from '@/constants/colors';
import { showToast } from '@/context/ToastContext';
import { FoBotPersona, loadBots, upsertBot } from '@/services/botStore';
import {
  createFoThread,
  deleteFoThread,
  FoThread,
  listFoThreads,
  searchFoThreads,
} from '@/services/chatHistory';
import {
  Add01Icon,
  ArrowRight01Icon,
  Delete02Icon,
  Edit02Icon,
  Search01Icon,
  Settings01Icon,
} from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react-native';
import { useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

export interface SidebarDrawerProps {
  visible: boolean;
  activeChatId?: string;
  agentName?: string;
  onClose: () => void;
  onSelectChat: (chatTitle: string) => void;
  onNewChat: () => void;
  onOpenSettings?: () => void;
  onClearSideChats?: () => void;
}

export const SidebarDrawer: React.FC<SidebarDrawerProps> = ({
  visible,
  agentName = 'Fo',
  onClose,
  onOpenSettings,
}) => {
  const router = useRouter();
  const [searchQuery, setSearchQuery] = useState('');
  const [threads, setThreads] = useState<FoThread[]>([]);
  const [bots, setBots] = useState<FoBotPersona[]>([]);
  const [loading, setLoading] = useState(false);

  // Quick "New Bot" inline creator
  const [showNewBot, setShowNewBot] = useState(false);
  const [botName, setBotName] = useState('');
  const [botRolePrompt, setBotRolePrompt] = useState('');

  const refreshData = async () => {
    setLoading(true);
    try {
      const [loadedBots, { pinned, recent }] = await Promise.all([
        loadBots(),
        listFoThreads().catch(() => ({ pinned: [], recent: [] })),
      ]);
      setBots(loadedBots);
      const merged = [...pinned, ...recent.filter((r) => !pinned.some((p) => p.id === r.id))];
      setThreads(merged);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (visible) {
      refreshData();
    }
  }, [visible]);

  const handleSearch = async (text: string) => {
    setSearchQuery(text);
    if (text.trim().length >= 2) {
      const found = await searchFoThreads(text.trim()).catch(() => []);
      setThreads(found);
    } else if (text.trim().length === 0) {
      refreshData();
    }
  };

  const handleCreateNewChat = async () => {
    try {
      const thread = await createFoThread();
      router.replace({
        pathname: '/(tabs)/chat',
        params: { thread_id: thread.id },
      });
      onClose();
    } catch (err: any) {
      showToast(err?.message || 'Could not create chat');
    }
  };

  const handleCreateBot = async () => {
    const cleanName = botName.trim();
    if (!cleanName) return;
    try {
      const thread = await createFoThread(cleanName);
      const newBot: FoBotPersona = {
        id: `bot-${Date.now()}`,
        name: cleanName,
        subtitle: 'Custom Fo Teammate',
        icon: '🤖',
        color: Colors.primary,
        rolePrompt: botRolePrompt.trim(),
        sessionId: thread.id,
        promptInjected: false,
      };
      const updated = await upsertBot(newBot);
      setBots(updated);
      setBotName('');
      setBotRolePrompt('');
      setShowNewBot(false);
      router.replace({
        pathname: '/(tabs)/chat',
        params: { thread_id: thread.id, bot_id: newBot.id },
      });
      onClose();
    } catch (err: any) {
      showToast(err?.message || 'Could not create bot');
    }
  };

  const handleDeleteThread = async (threadId: string) => {
    try {
      await deleteFoThread(threadId);
      setThreads((prev) => prev.filter((t) => t.id !== threadId));
      showToast('Chat deleted');
    } catch (err: any) {
      showToast(err?.message || 'Delete failed');
    }
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.modalContainer}>
        <SafeAreaView style={styles.safeContainer} edges={['top', 'bottom', 'left', 'right']}>
          <View style={styles.header}>
            <View style={styles.headerSideSpacer} />
            <Text style={styles.headerTitle}>{agentName}</Text>
            <TouchableOpacity style={styles.circleBtn} onPress={onClose} activeOpacity={0.7}>
              <HugeiconsIcon icon={ArrowRight01Icon} size={22} color={Colors.iconDark} strokeWidth={2.2} />
            </TouchableOpacity>
          </View>

          <ScrollView style={styles.scrollArea} contentContainerStyle={styles.scrollContent}>
            {/* Multi-Bot Teammates Section */}
            <View style={styles.sectionHeaderRow}>
              <Text style={styles.sectionHeaderText}>My Fo Bots</Text>
              <TouchableOpacity
                style={styles.addBotBtn}
                onPress={() => setShowNewBot((v) => !v)}
                activeOpacity={0.7}>
                <HugeiconsIcon icon={Add01Icon} size={14} color={Colors.primary} strokeWidth={2.4} />
                <Text style={styles.addBotText}>New Bot</Text>
              </TouchableOpacity>
            </View>

            {showNewBot && (
              <View style={styles.newBotCard}>
                <TextInput
                  style={styles.newBotInput}
                  placeholder="Bot name (e.g. Research Bot)"
                  placeholderTextColor={Colors.iconMuted}
                  value={botName}
                  onChangeText={setBotName}
                />
                <TextInput
                  style={[styles.newBotInput, styles.newBotPromptInput]}
                  placeholder="Role prompt (e.g. You are a concise tech researcher...)"
                  placeholderTextColor={Colors.iconMuted}
                  value={botRolePrompt}
                  onChangeText={setBotRolePrompt}
                  multiline
                />
                <TouchableOpacity style={styles.createBotBtn} onPress={handleCreateBot}>
                  <Text style={styles.createBotBtnText}>Create Bot Session</Text>
                </TouchableOpacity>
              </View>
            )}

            {bots.map((bot) => (
              <TouchableOpacity
                key={bot.id}
                style={styles.botRow}
                onPress={() => {
                  router.replace({
                    pathname: '/(tabs)/chat',
                    params: {
                      bot_id: bot.id,
                      ...(bot.sessionId ? { thread_id: bot.sessionId } : {}),
                    },
                  });
                  onClose();
                }}
                activeOpacity={0.75}>
                <Text style={styles.botEmoji}>{bot.icon === 'cooper' ? '✨' : bot.icon}</Text>
                <View style={styles.botInfo}>
                  <Text style={styles.botTitle}>{bot.name}</Text>
                  <Text style={styles.botSub} numberOfLines={1}>
                    {bot.rolePrompt || bot.subtitle}
                  </Text>
                </View>
              </TouchableOpacity>
            ))}

            <View style={styles.divider} />

            {/* Fo Recent Chats */}
            <View style={styles.sectionHeaderRow}>
              <Text style={styles.sectionHeaderText}>Fo Chats</Text>
              {loading && <ActivityIndicator size="small" color={Colors.primary} />}
            </View>

            {threads.map((chat) => (
              <View key={chat.id} style={styles.chatRow}>
                <TouchableOpacity
                  style={styles.chatRowMain}
                  onPress={() => {
                    router.replace({
                      pathname: '/(tabs)/chat',
                      params: { thread_id: chat.id },
                    });
                    onClose();
                  }}
                  activeOpacity={0.7}>
                  <Text style={styles.chatRowTitle} numberOfLines={1}>
                    {chat.pinned ? '📌 ' : ''}
                    {chat.title}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.deleteBtn}
                  onPress={() => handleDeleteThread(chat.id)}
                  activeOpacity={0.7}>
                  <HugeiconsIcon icon={Delete02Icon} size={17} color={Colors.iconMuted} />
                </TouchableOpacity>
              </View>
            ))}
          </ScrollView>

          {/* Bottom Toolbar */}
          <View style={styles.bottomBar}>
            <TouchableOpacity
              style={styles.iconBtn}
              onPress={() => {
                onClose();
                onOpenSettings?.();
              }}>
              <HugeiconsIcon icon={Settings01Icon} size={20} color={Colors.iconDark} />
            </TouchableOpacity>

            <View style={styles.searchBox}>
              <HugeiconsIcon icon={Search01Icon} size={16} color={Colors.iconMuted} />
              <TextInput
                style={styles.searchInput}
                placeholder="Search Fo chats…"
                placeholderTextColor={Colors.iconMuted}
                value={searchQuery}
                onChangeText={handleSearch}
              />
            </View>

            <TouchableOpacity style={styles.iconBtn} onPress={handleCreateNewChat}>
              <HugeiconsIcon icon={Edit02Icon} size={20} color={Colors.iconDark} />
            </TouchableOpacity>
          </View>
        </SafeAreaView>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  modalContainer: {
    flex: 1,
    backgroundColor: Colors.white,
  },
  safeContainer: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 12,
  },
  headerSideSpacer: {
    width: 38,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: Colors.iconDark,
  },
  circleBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#F3F4F6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollArea: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 18,
    paddingBottom: 24,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 8,
    marginBottom: 10,
  },
  sectionHeaderText: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.iconMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  addBotBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
    backgroundColor: '#EEF3FF',
  },
  addBotText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.primary,
  },
  newBotCard: {
    backgroundColor: '#F7F8FA',
    borderRadius: 14,
    padding: 12,
    gap: 8,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  newBotInput: {
    backgroundColor: Colors.white,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E1E4E8',
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 14,
    color: Colors.iconDark,
  },
  newBotPromptInput: {
    minHeight: 60,
    textAlignVertical: 'top',
  },
  createBotBtn: {
    backgroundColor: Colors.primary,
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: 'center',
  },
  createBotBtnText: {
    color: Colors.white,
    fontWeight: '700',
    fontSize: 14,
  },
  botRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 14,
    backgroundColor: '#F8F9FB',
    marginBottom: 8,
  },
  botEmoji: {
    fontSize: 22,
  },
  botInfo: {
    flex: 1,
  },
  botTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: Colors.iconDark,
  },
  botSub: {
    fontSize: 12,
    color: Colors.iconMuted,
    marginTop: 2,
  },
  divider: {
    height: 1,
    backgroundColor: '#EFEFF2',
    marginVertical: 14,
  },
  chatRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F5F6F8',
  },
  chatRowMain: {
    flex: 1,
    paddingRight: 8,
  },
  chatRowTitle: {
    fontSize: 15,
    color: Colors.iconDark,
    fontWeight: '500',
  },
  deleteBtn: {
    padding: 6,
  },
  bottomBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: '#F0F1F4',
  },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#F3F4F6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#F3F4F6',
    borderRadius: 20,
    paddingHorizontal: 12,
    height: 40,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    color: Colors.iconDark,
  },
});
