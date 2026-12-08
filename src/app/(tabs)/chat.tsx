/**
 * Chat Tab Screen ('/(tabs)/chat')
 *
 * Direct Wajo Fo chat with live NDJSON streaming (:run), tool-call status pills,
 * stop button (:stop), and Multi-Bot persona role-prompt injection.
 */

import { Colors } from '@/constants/colors';
import { showToast } from '@/context/ToastContext';
import {
  FoStreamHandle,
  generateSessionId,
  streamSessionRun,
} from '@/lib/foClient';
import { FoBotPersona, getBotById, upsertBot } from '@/services/botStore';
import { listFoThreads, loadFoMessages } from '@/services/chatHistory';
import { ChatMessage } from '@/types';
import {
  SentIcon,
  StopIcon,
} from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react-native';
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export default function ChatScreen() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputText, setInputText] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [isLoadingHistory, setIsLoadingHistory] = useState(false);
  const [activeTool, setActiveTool] = useState<string | null>(null);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [activeBot, setActiveBot] = useState<FoBotPersona | null>(null);

  const scrollViewRef = useRef<ScrollView>(null);
  const streamRef = useRef<FoStreamHandle | null>(null);
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{
    thread_id?: string;
    bot_id?: string;
    initial_prompt?: string;
  }>();

  const headerOffset = Platform.OS === 'ios' ? insets.top + 92 : 0;

  // Resolve active bot / session from route params
  useEffect(() => {
    let cancelled = false;
    const init = async () => {
      setIsLoadingHistory(true);
      try {
        let resolvedSession = params.thread_id || null;
        let bot: FoBotPersona | null = null;

        if (params.bot_id) {
          bot = (await getBotById(params.bot_id)) ?? null;
          if (bot?.sessionId && !resolvedSession) {
            resolvedSession = bot.sessionId;
          }
        }

        if (!resolvedSession && !params.bot_id) {
          const { pinned, recent } = await listFoThreads().catch(() => ({
            pinned: [],
            recent: [],
          }));
          resolvedSession = pinned[0]?.id || recent[0]?.id || null;
        }

        if (!resolvedSession) {
          resolvedSession = await generateSessionId();
          if (bot) {
            bot = { ...bot, sessionId: resolvedSession, promptInjected: false };
            await upsertBot(bot);
          }
        }

        if (cancelled) return;
        setActiveBot(bot);
        setSessionId(resolvedSession);

        const loaded = await loadFoMessages(resolvedSession).catch(() => []);
        if (!cancelled) {
          setMessages(loaded);
        }
      } catch (err: any) {
        if (!cancelled) {
          showToast(err?.message || 'Could not load Fo session');
        }
      } finally {
        if (!cancelled) setIsLoadingHistory(false);
      }
    };

    init();
    return () => {
      cancelled = true;
    };
  }, [params.thread_id, params.bot_id]);

  // Pre-fill prompt if launched from Ideas tab
  useEffect(() => {
    if (params.initial_prompt && typeof params.initial_prompt === 'string') {
      setInputText(params.initial_prompt);
    }
  }, [params.initial_prompt]);

  useEffect(() => {
    scrollViewRef.current?.scrollToEnd({ animated: true });
  }, [messages, activeTool]);

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const sub = Keyboard.addListener(showEvent, () => {
      setTimeout(() => scrollViewRef.current?.scrollToEnd({ animated: true }), 100);
    });
    return () => sub.remove();
  }, []);

  const handleStop = () => {
    streamRef.current?.abort();
    streamRef.current = null;
    setIsSending(false);
    setActiveTool(null);
  };

  const handleSend = async () => {
    const rawText = inputText.trim();
    if (!rawText || isSending) return;

    setIsSending(true);
    setActiveTool(null);
    setInputText('');

    const nowTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const userMsg: ChatMessage = {
      id: `user-${Date.now()}`,
      sender: 'user',
      text: rawText,
      timestamp: nowTime,
    };
    const agentMsgId = `agent-${Date.now() + 1}`;

    setMessages((prev) => [
      ...prev,
      userMsg,
      {
        id: agentMsgId,
        sender: 'agent',
        text: '...',
        timestamp: nowTime,
      },
    ]);

    try {
      let currentSessionId = sessionId;
      if (!currentSessionId) {
        currentSessionId = await generateSessionId();
        setSessionId(currentSessionId);
      }

      // Inject custom bot persona role prompt on first turn if configured
      let outboundPrompt = rawText;
      if (activeBot && activeBot.rolePrompt.trim() && !activeBot.promptInjected) {
        outboundPrompt = `[Role Instructions for this chat: ${activeBot.rolePrompt.trim()}]\n\n${rawText}`;
        const updatedBot: FoBotPersona = {
          ...activeBot,
          sessionId: currentSessionId,
          promptInjected: true,
        };
        setActiveBot(updatedBot);
        upsertBot(updatedBot).catch(() => {});
      }

      const handle = await streamSessionRun(currentSessionId, outboundPrompt, {
        onTextDelta: (_delta, accumulated) => {
          setMessages((prev) =>
            prev.map((m) => (m.id === agentMsgId ? { ...m, text: accumulated } : m))
          );
        },
        onTextFinal: (text) => {
          setMessages((prev) =>
            prev.map((m) => (m.id === agentMsgId ? { ...m, text } : m))
          );
        },
        onToolCall: (toolName) => {
          setActiveTool(`Running ${toolName}…`);
        },
        onToolEnd: () => {
          setActiveTool(null);
        },
        onDone: (finalText) => {
          setActiveTool(null);
          setIsSending(false);
          streamRef.current = null;
          if (finalText) {
            setMessages((prev) =>
              prev.map((m) => (m.id === agentMsgId ? { ...m, text: finalText } : m))
            );
          }
        },
        onError: (errMsg) => {
          setActiveTool(null);
          setIsSending(false);
          streamRef.current = null;
          showToast(errMsg);
          setMessages((prev) =>
            prev.map((m) =>
              m.id === agentMsgId && m.text === '...'
                ? { ...m, text: `Error: ${errMsg}` }
                : m
            )
          );
        },
      });

      streamRef.current = handle;
    } catch (err: any) {
      setIsSending(false);
      setActiveTool(null);
      const msg = err?.message || 'Failed to reach Fo';
      showToast(msg);
      setMessages((prev) =>
        prev.map((m) => (m.id === agentMsgId ? { ...m, text: `Error: ${msg}` } : m))
      );
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={headerOffset}>
      {activeBot && activeBot.rolePrompt.trim().length > 0 && (
        <View style={styles.botBanner}>
          <Text style={styles.botBannerTitle}>
            {activeBot.icon === 'cooper' ? '✨' : activeBot.icon} {activeBot.name}
          </Text>
          <Text style={styles.botBannerPrompt} numberOfLines={1}>
            {activeBot.rolePrompt}
          </Text>
        </View>
      )}

      <ScrollView
        ref={scrollViewRef}
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}>
        {isLoadingHistory ? (
          <View style={styles.emptyState}>
            <ActivityIndicator size="small" color={Colors.primary} />
            <Text style={styles.emptySubtitle}>Loading Fo conversation…</Text>
          </View>
        ) : messages.length === 0 ? (
          <View style={styles.emptyState}>
            <Text style={styles.emptyTitle}>Ask Fo anything</Text>
            <Text style={styles.emptySubtitle}>
              Connected directly to your Wajo Fo account.
            </Text>
          </View>
        ) : (
          messages.map((msg) => {
            const isUser = msg.sender === 'user';
            return (
              <View
                key={msg.id}
                style={[styles.bubbleRow, isUser ? styles.bubbleRowUser : styles.bubbleRowAgent]}>
                <View style={[styles.bubble, isUser ? styles.userBubble : styles.agentBubble]}>
                  <Text style={[styles.bubbleText, isUser ? styles.userText : styles.agentText]}>
                    {msg.text}
                  </Text>
                  {msg.timestamp ? (
                    <Text style={[styles.timeText, isUser && styles.userTimeText]}>
                      {msg.timestamp}
                    </Text>
                  ) : null}
                </View>
              </View>
            );
          })
        )}

        {activeTool && (
          <View style={styles.toolPill}>
            <ActivityIndicator size="small" color={Colors.primary} />
            <Text style={styles.toolPillText}>{activeTool}</Text>
          </View>
        )}
      </ScrollView>

      <View style={styles.composerWrapper}>
        <View style={styles.composerRow}>
          <TextInput
            style={styles.textInput}
            placeholder="Message Fo…"
            placeholderTextColor={Colors.iconMuted}
            value={inputText}
            onChangeText={setInputText}
            multiline
            maxLength={4000}
            returnKeyType="default"
          />
          {isSending ? (
            <TouchableOpacity
              style={[styles.sendBtn, styles.stopBtn]}
              onPress={handleStop}
              activeOpacity={0.8}>
              <HugeiconsIcon icon={StopIcon} size={18} color={Colors.white} strokeWidth={2.2} />
            </TouchableOpacity>
          ) : (
            <TouchableOpacity
              style={[styles.sendBtn, !inputText.trim() && styles.sendBtnDisabled]}
              onPress={handleSend}
              disabled={!inputText.trim()}
              activeOpacity={0.8}>
              <HugeiconsIcon icon={SentIcon} size={18} color={Colors.white} strokeWidth={2.2} />
            </TouchableOpacity>
          )}
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.white,
  },
  botBanner: {
    marginHorizontal: 16,
    marginTop: 8,
    marginBottom: 4,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 12,
    backgroundColor: '#F3F6FF',
    borderWidth: 1,
    borderColor: '#DCE6FF',
  },
  botBannerTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.primary,
  },
  botBannerPrompt: {
    fontSize: 12,
    color: Colors.iconMuted,
    marginTop: 2,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 24,
    flexGrow: 1,
  },
  emptyState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 60,
    gap: 8,
  },
  emptyTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: Colors.iconDark,
  },
  emptySubtitle: {
    fontSize: 14,
    color: Colors.iconMuted,
    textAlign: 'center',
  },
  bubbleRow: {
    marginBottom: 12,
    flexDirection: 'row',
  },
  bubbleRowUser: {
    justifyContent: 'flex-end',
  },
  bubbleRowAgent: {
    justifyContent: 'flex-start',
  },
  bubble: {
    maxWidth: '84%',
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  userBubble: {
    backgroundColor: Colors.primary,
    borderBottomRightRadius: 4,
  },
  agentBubble: {
    backgroundColor: '#F4F5F7',
    borderBottomLeftRadius: 4,
  },
  bubbleText: {
    fontSize: 15,
    lineHeight: 21,
  },
  userText: {
    color: Colors.white,
  },
  agentText: {
    color: Colors.iconDark,
  },
  timeText: {
    fontSize: 11,
    color: Colors.iconMuted,
    marginTop: 4,
    alignSelf: 'flex-end',
  },
  userTimeText: {
    color: 'rgba(255,255,255,0.75)',
  },
  toolPill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 8,
    backgroundColor: '#F0F4FF',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 14,
    marginTop: 4,
  },
  toolPillText: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.primary,
  },
  composerWrapper: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: '#F0F1F4',
    backgroundColor: Colors.white,
  },
  composerRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    backgroundColor: '#F5F6F8',
    borderRadius: 24,
    paddingLeft: 16,
    paddingRight: 6,
    paddingVertical: 6,
    gap: 8,
  },
  textInput: {
    flex: 1,
    maxHeight: 120,
    fontSize: 15,
    color: Colors.iconDark,
    paddingVertical: 6,
  },
  sendBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stopBtn: {
    backgroundColor: Colors.error,
  },
  sendBtnDisabled: {
    opacity: 0.4,
  },
});
