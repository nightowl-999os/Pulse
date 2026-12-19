// Lets the Reply and Mark as read buttons on notifications work even when Pulse isn't running.
// The task has to be defined when the app's code first loads, so App.js imports this file at the top.
import * as TaskManager from 'expo-task-manager';
import Constants from 'expo-constants';
import { handleQuickAction } from './push';

export const NOTIFY_TASK = 'pulse-notification-actions';
const isExpoGo = Constants.executionEnvironment === 'storeClient';

if (!isExpoGo) {
  TaskManager.defineTask(NOTIFY_TASK, async ({ data, error }) => {
    if (error || !data) return;
    // Depending on the phone, the button press arrives as the response itself or wrapped in it.
    const r = data.actionIdentifier ? data : data.response ?? data.notificationResponse ?? null;
    if (r?.actionIdentifier) await handleQuickAction(r);
  });
}

export function registerNotifyTask() {
  if (isExpoGo) return;
  try {
    require('expo-notifications').registerTaskAsync(NOTIFY_TASK).catch(() => {});
  } catch {}
}
