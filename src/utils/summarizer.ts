import { PREFECTURE_NAME } from './site';

type SummarizerAvailability = 'unavailable' | 'downloadable' | 'downloading' | 'available';

type SummarizerOptions = {
  type?: 'key-points' | 'tldr' | 'teaser' | 'headline';
  format?: 'plain-text' | 'markdown';
  length?: 'short' | 'medium' | 'long';
  sharedContext?: string;
  expectedInputLanguages?: string[];
  expectedContextLanguages?: string[];
  outputLanguage?: string;
  monitor?: (monitor: EventTarget) => void;
};

type SummarizerSession = {
  summarize: (text: string, options?: { context?: string }) => Promise<string>;
  summarizeStreaming: (text: string, options?: { context?: string }) => ReadableStream<string> | AsyncIterable<string>;
  destroy?: () => void;
};

type SummarizerFactory = {
  availability: (options?: SummarizerOptions) => Promise<SummarizerAvailability>;
  create: (options?: SummarizerOptions) => Promise<SummarizerSession>;
};

declare global {
  interface Window {
    Summarizer?: SummarizerFactory;
  }
}

export class SummarizerUnavailableError extends Error {
  constructor(message = 'このブラウザでは要約機能を利用できません') {
    super(message);
    this.name = 'SummarizerUnavailableError';
  }
}

const SUMMARIZER_OPTIONS: SummarizerOptions = {
  type: 'key-points',
  format: 'markdown',
  length: 'short',
  sharedContext: [
    `${PREFECTURE_NAME}内または近隣のIT勉強会・技術イベント情報を、参加検討中の人に向けて日本語で要約してください。`,
    'イベント名、コミュニティ名、主催者名、開催日時は、本文の理解に不可欠な場合を除いて要約に含めないでください。',
    'イベントの内容、対象者、参加すると得られることが伝わるようにしてください。',
  ].join(' '),
  expectedInputLanguages: ['ja', 'en'],
  expectedContextLanguages: ['ja'],
  outputLanguage: 'ja',
};

function getSummarizerFactory(): SummarizerFactory | undefined {
  return window.Summarizer;
}

let availabilityFactory: SummarizerFactory | undefined;
let availabilityRequest: Promise<SummarizerAvailability> | null = null;

async function getSummarizerAvailability(): Promise<SummarizerAvailability> {
  const summarizerFactory = getSummarizerFactory();
  if (!summarizerFactory) {
    return 'unavailable';
  }

  if (availabilityFactory !== summarizerFactory) {
    availabilityFactory = summarizerFactory;
    availabilityRequest = null;
  }

  if (!availabilityRequest) {
    availabilityRequest = summarizerFactory.availability(SUMMARIZER_OPTIONS);
  }

  return availabilityRequest;
}

export type EventDescriptionSummarizerStatus = 'unavailable' | 'needs-download' | 'ready';

// 要約を始める前に、AIモデルのダウンロードが必要かどうかを確かめる。
// ダウンロード中('downloading')のものも、始めるには待つ必要があるので
// 'needs-download' として扱う。
export async function getEventDescriptionSummarizerStatus(): Promise<EventDescriptionSummarizerStatus> {
  try {
    const availability = await getSummarizerAvailability();
    if (availability === 'unavailable') {
      return 'unavailable';
    }
    return availability === 'available' ? 'ready' : 'needs-download';
  } catch {
    return 'unavailable';
  }
}

export async function isEventDescriptionSummarizerAvailable(): Promise<boolean> {
  try {
    return await getSummarizerAvailability() !== 'unavailable';
  } catch {
    return false;
  }
}

async function readSummaryStream(
  stream: ReadableStream<string> | AsyncIterable<string>,
  onChunk: (chunk: string) => void,
): Promise<void> {
  // TypeScript 6 の DOM の型では ReadableStream も非同期イテレーターとして扱われるが、
  // for await で回せないブラウザもあるため、ReadableStream は getReader で読む。
  if (!('getReader' in stream)) {
    for await (const chunk of stream) {
      onChunk(chunk);
    }
    return;
  }

  const reader = stream.getReader();
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) {
        return;
      }
      onChunk(value);
    }
  } finally {
    reader.releaseLock();
  }
}

export async function streamEventDescriptionSummary(
  description: string,
  title: string,
  onChunk: (chunk: string) => void,
  onDownloadProgress?: (progress: number) => void,
): Promise<void> {
  const summarizerFactory = getSummarizerFactory();
  if (!summarizerFactory) {
    throw new SummarizerUnavailableError();
  }

  const availability = await getSummarizerAvailability();
  if (availability === 'unavailable') {
    throw new SummarizerUnavailableError();
  }

  const shouldMonitorDownload = availability !== 'available' && onDownloadProgress;
  const summarizer = await summarizerFactory.create({
    ...SUMMARIZER_OPTIONS,
    ...(shouldMonitorDownload && {
      monitor(monitor) {
        monitor.addEventListener('downloadprogress', (event) => {
          const progressEvent = event as ProgressEvent;
          onDownloadProgress(progressEvent.loaded);
        });
      },
    }),
  });
  if (availability !== 'available') {
    // モデルの用意が済んだので、次回からはダウンロードの確認を出さない。
    availabilityRequest = null;
  }
  try {
    const stream = summarizer.summarizeStreaming(description, {
      context: `要約対象は技術イベントの説明文です。イベント名は「${title}」ですが、要約文には原則として含めないでください。`,
    });
    await readSummaryStream(stream, onChunk);
  } finally {
    summarizer.destroy?.();
  }
}
