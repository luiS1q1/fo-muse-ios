/**
 * Tasks Tab Screen ('/(tabs)/tasks')
 *
 * Displays live autonomous Fo tasks from /v1/tasks:mine with Complete & Hide actions.
 */

import { Colors } from '@/constants/colors';
import { showToast } from '@/context/ToastContext';
import {
  dismissFoTask,
  fetchScheduledAgentTasks,
  markFoTaskComplete,
  ScheduledAgentTask,
} from '@/lib/scheduledTasks';
import { CheckmarkCircle02Icon, Delete02Icon, Target01Icon } from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react-native';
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

export default function TasksScreen() {
  const router = useRouter();
  const [tasks, setTasks] = useState<ScheduledAgentTask[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const loadTasks = useCallback(async (refreshing = false) => {
    refreshing ? setIsRefreshing(true) : setIsLoading(true);
    try {
      const data = await fetchScheduledAgentTasks();
      setTasks(data);
    } catch (error: any) {
      showToast(error?.message || 'Could not load Fo tasks');
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadTasks();
  }, [loadTasks]);

  const handleComplete = async (task: ScheduledAgentTask) => {
    try {
      await markFoTaskComplete(task.id);
      setTasks((prev) => prev.filter((t) => t.id !== task.id));
      showToast(`Completed "${task.title}"`);
    } catch (err: any) {
      showToast(err?.message || 'Could not complete task');
    }
  };

  const handleHide = async (task: ScheduledAgentTask) => {
    try {
      await dismissFoTask(task.id);
      setTasks((prev) => prev.filter((t) => t.id !== task.id));
      showToast('Task hidden');
    } catch (err: any) {
      showToast(err?.message || 'Could not hide task');
    }
  };

  return (
    <View style={styles.container}>
      <ScrollView
        style={styles.scrollArea}
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={() => loadTasks(true)}
            tintColor={Colors.primary}
          />
        }
        showsVerticalScrollIndicator={false}>
        <View style={styles.headerRow}>
          <Text style={styles.pageTitle}>Fo Tasks</Text>
          <Text style={styles.pageSubtitle}>Autonomous tasks & schedules from Wajo.</Text>
        </View>

        {isLoading ? (
          <View style={styles.centerBox}>
            <ActivityIndicator color={Colors.primary} />
          </View>
        ) : tasks.length === 0 ? (
          <View style={styles.centerBox}>
            <Text style={styles.emptyText}>No active Fo tasks right now.</Text>
          </View>
        ) : (
          tasks.map((task) => (
            <View key={task.id} style={styles.taskCard}>
              <TouchableOpacity
                style={styles.taskMain}
                onPress={() => {
                  if (task.sessionId) {
                    router.push({
                      pathname: '/(tabs)/chat',
                      params: { thread_id: task.sessionId },
                    });
                  }
                }}
                activeOpacity={0.75}>
                <View style={styles.taskHeader}>
                  <HugeiconsIcon icon={Target01Icon} size={18} color={Colors.primary} />
                  <Text style={styles.taskTitle} numberOfLines={2}>
                    {task.title}
                  </Text>
                </View>
                <Text style={styles.taskMeta}>{task.statusLine}</Text>
                {task.updatedAt ? <Text style={styles.taskTime}>{task.updatedAt}</Text> : null}
              </TouchableOpacity>

              <View style={styles.actionsRow}>
                <TouchableOpacity
                  style={styles.actionBtn}
                  onPress={() => handleComplete(task)}
                  activeOpacity={0.7}>
                  <HugeiconsIcon icon={CheckmarkCircle02Icon} size={18} color={Colors.success} />
                  <Text style={[styles.actionLabel, { color: Colors.success }]}>Done</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.actionBtn}
                  onPress={() => handleHide(task)}
                  activeOpacity={0.7}>
                  <HugeiconsIcon icon={Delete02Icon} size={18} color={Colors.iconMuted} />
                  <Text style={styles.actionLabel}>Hide</Text>
                </TouchableOpacity>
              </View>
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
  scrollContent: { paddingBottom: 32 },
  headerRow: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 16 },
  pageTitle: { fontSize: 28, fontWeight: '700', color: Colors.iconDark, letterSpacing: -0.5 },
  pageSubtitle: { fontSize: 14, color: Colors.iconMuted, marginTop: 4 },
  centerBox: { paddingVertical: 56, alignItems: 'center' },
  emptyText: { fontSize: 14, color: Colors.iconMuted },
  taskCard: {
    marginHorizontal: 20,
    marginBottom: 12,
    borderRadius: 16,
    backgroundColor: '#F8F9FB',
    borderWidth: 1,
    borderColor: '#ECEEF2',
    padding: 14,
  },
  taskMain: { gap: 4 },
  taskHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  taskTitle: { flex: 1, fontSize: 15, fontWeight: '700', color: Colors.iconDark },
  taskMeta: { fontSize: 13, color: '#60646C', marginTop: 2 },
  taskTime: { fontSize: 11, color: Colors.iconMuted, marginTop: 2 },
  actionsRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 14,
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#ECEEF2',
  },
  actionBtn: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  actionLabel: { fontSize: 13, fontWeight: '600', color: Colors.iconMuted },
});
