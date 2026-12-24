import { fetchEventDescription } from './api';
import { SummarizerUnavailableError, streamEventDescriptionSummary } from './summarizer';

// AI要約をイベントごとに覚えておく。詳細パネルを閉じたり別のイベントに切り替えたりしても、
// 戻ったときに生成済み・生成中の要約をそのまま見せる。ページを開いている間だけで、保存はしない。
// confirm-download: AIモデルのダウンロードが必要なため、始める前に確認している状態。
export type EventSummaryStatus = 'idle' | 'confirm-download' | 'loading' | 'done' | 'error';

export type EventSummary = {
  isOpen: boolean;
  status: EventSummaryStatus;
  text: string;
  error: string;
  downloadProgress: number | null;
};

const INITIAL: EventSummary = { isOpen: false, status: 'idle', text: '', error: '', downloadProgress: null };

const summaries = new Map<string, EventSummary>();
const listeners = new Set<() => void>();

export function subscribeEventSummaries(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getEventSummary(uid: string): EventSummary {
  return summaries.get(uid) ?? INITIAL;
}

export function updateEventSummary(uid: string, patch: Partial<EventSummary>): void {
  summaries.set(uid, { ...getEventSummary(uid), ...patch });
  listeners.forEach((listener) => listener());
}

// テストの間で状態を持ち越さないために使う。
export function clearEventSummaries(): void {
  summaries.clear();
}

export async function startEventSummary(uid: string, title: string, descriptionYear?: number): Promise<void> {
  if (getEventSummary(uid).status === 'loading') {
    return;
  }
  updateEventSummary(uid, { status: 'loading', text: '', error: '', downloadProgress: null });
  try {
    const description = (descriptionYear == null
      ? await fetchEventDescription(uid)
      : await fetchEventDescription(uid, { year: descriptionYear })).trim();
    if (!description) {
      updateEventSummary(uid, { status: 'error', error: '要約できる説明文がありません' });
      return;
    }
    await streamEventDescriptionSummary(description, title, (chunk) => {
      updateEventSummary(uid, { text: getEventSummary(uid).text + chunk });
    }, (progress) => {
      updateEventSummary(uid, { downloadProgress: progress >= 1 ? null : Math.min(99, Math.floor(progress * 100)) });
    });
    updateEventSummary(uid, { status: 'done', downloadProgress: null });
  } catch (error) {
    updateEventSummary(uid, {
      status: 'error',
      error: error instanceof SummarizerUnavailableError ? error.message : '要約の生成に失敗しました',
      downloadProgress: null,
    });
  }
}
