/**
 * Interaction Logger — Records all user interactions with timestamps.
 *
 * Captures: button clicks, slider changes, text selection/drag,
 * text edits, tool switches, and any other UI interactions.
 * Exports to .txt file on demand.
 */

export interface InteractionLog {
  timestamp: string;       // ISO string
  elapsedMs: number;       // ms since task started
  type: 'button_click' | 'text_edit' | 'tool_switch' | 'other';
  target: string;          // identifier of the UI element
  details: Record<string, any>; // extra info (old/new value, selected text, etc.)
}

let logs: InteractionLog[] = [];
let taskStartTime: number | null = null;
let participantId: string = '';
let taskName: string = '';
let isLogging = false;

export function startLogging(pid: string, task: string) {
  participantId = pid;
  taskName = task;
  taskStartTime = Date.now();
  logs = [];
  isLogging = true;

  // Log session start
  logInteraction('other', 'session_start', {
    participantId: pid,
    taskName: task,
    startTime: new Date().toISOString(),
  });
}

export function stopLogging() {
  if (!isLogging) return;

  logInteraction('other', 'session_end', {
    endTime: new Date().toISOString(),
    totalInteractions: logs.length,
  });
  isLogging = false;
}

export function logInteraction(
  type: InteractionLog['type'],
  target: string,
  details: Record<string, any> = {},
) {
  if (!isLogging) return;

  const now = Date.now();
  const entry: InteractionLog = {
    timestamp: new Date(now).toISOString(),
    elapsedMs: taskStartTime ? now - taskStartTime : 0,
    type,
    target,
    details,
  };
  logs.push(entry);
}

export function getLogs(): InteractionLog[] {
  return [...logs];
}

export function isActive(): boolean {
  return isLogging;
}

export function getParticipantId(): string {
  return participantId;
}

export function getTaskName(): string {
  return taskName;
}

/** Format elapsed time as mm:ss.SSS */
function formatElapsed(ms: number): string {
  const totalSec = ms / 1000;
  const min = Math.floor(totalSec / 60);
  const sec = totalSec % 60;
  return `${String(min).padStart(2, '0')}:${sec.toFixed(3).padStart(6, '0')}`;
}

/** Export all logs as a formatted .txt string */
export function exportToText(): string {
  const lines: string[] = [];
  lines.push('═══════════════════════════════════════════════════════');
  lines.push('  INTERACTION LOG');
  lines.push('═══════════════════════════════════════════════════════');
  lines.push(`  Participant ID : ${participantId}`);
  lines.push(`  Task           : ${taskName}`);
  lines.push(`  Start Time     : ${taskStartTime ? new Date(taskStartTime).toISOString() : 'N/A'}`);
  lines.push(`  Total Entries  : ${logs.length}`);
  lines.push('═══════════════════════════════════════════════════════');
  lines.push('');

  for (const log of logs) {
    const elapsed = formatElapsed(log.elapsedMs);
    const detailStr = Object.keys(log.details).length > 0
      ? ' | ' + Object.entries(log.details)
          .map(([k, v]) => `${k}: ${typeof v === 'string' ? v : JSON.stringify(v)}`)
          .join(', ')
      : '';
    lines.push(`[${elapsed}] ${log.type.padEnd(14)} → ${log.target}${detailStr}`);
  }

  lines.push('');
  lines.push('═══════════════════════════════════════════════════════');
  lines.push('  END OF LOG');
  lines.push('═══════════════════════════════════════════════════════');
  return lines.join('\n');
}

/** Trigger browser download of the log as .txt */
export function downloadLog() {
  const text = exportToText();
  const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  const ts = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  a.download = `log_${participantId}_${taskName}_${ts}.txt`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
