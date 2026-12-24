import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { useState } from 'react';
import { screen, fireEvent, waitFor } from '@testing-library/react';
import { renderWithChakra, mockMatchMedia } from '../test/test-utils';
import { fetchEventDescription } from '../utils/api';
import { clearEventSummaries } from '../utils/eventSummaryStore';
import { EventDescriptionSummary } from './EventDescriptionSummary';
import { useEventSummarizerSupport } from './useEventSummarizerSupport';

vi.mock('../utils/api', () => ({
  fetchEventDescription: vi.fn(),
}));

const OPEN_BUTTON = 'AIで要約';
const CONTEXT = '要約対象は技術イベントの説明文です。イベント名は「React入門」ですが、要約文には原則として含めないでください。';

// 詳細パネルと同じく、要約が使える環境のときだけ開くボタンを出す。
function SummaryHarness({ enabled = true, descriptionYear }: { enabled?: boolean; descriptionYear?: number }) {
  const canSummarize = useEventSummarizerSupport(enabled);
  const [isOpen, setIsOpen] = useState(false);
  if (!canSummarize) {
    return null;
  }
  return (
    <>
      <button type={'button'} onClick={() => setIsOpen(true)}>{OPEN_BUTTON}</button>
      <EventDescriptionSummary eventUid={'event-1'}
                               eventTitle={'React入門'}
                               eventUrl={'https://example.com/event/1'}
                               descriptionYear={descriptionYear}
                               isOpen={isOpen}
                               onClose={() => setIsOpen(false)}
                               />
    </>
  );
}

function mockSummarizer(availability: string, chunks: string[] | (() => AsyncGenerator<string>)) {
  const summarizeStreaming = vi.fn().mockImplementation(() => (
    typeof chunks === 'function' ? chunks() : (async function* () { yield* chunks; })()
  ));
  const destroy = vi.fn();
  const create = vi.fn().mockResolvedValue({ summarizeStreaming, destroy });
  const availabilityFn = vi.fn().mockResolvedValue(availability);
  Object.defineProperty(window, 'Summarizer', {
    value: { availability: availabilityFn, create },
    configurable: true,
  });
  return { availability: availabilityFn, create, summarizeStreaming, destroy };
}

async function openSummary() {
  fireEvent.click(await screen.findByRole('button', { name: OPEN_BUTTON }));
}

describe('EventDescriptionSummary', () => {
  beforeEach(() => {
    clearEventSummaries();
    vi.mocked(fetchEventDescription).mockReset();
  });

  afterEach(() => {
    Reflect.deleteProperty(window, 'Summarizer');
  });

  describe('useEventSummarizerSupport', () => {
    it('is off unless the summarizer UI is enabled', async () => {
      mockMatchMedia(true);
      const { availability } = mockSummarizer('available', []);
      renderWithChakra(<SummaryHarness enabled={false} />);

      await waitFor(() => {
        expect(availability).not.toHaveBeenCalled();
      });
      expect(screen.queryByRole('button', { name: OPEN_BUTTON })).not.toBeInTheDocument();
    });

    it('is off on mobile even when enabled', async () => {
      mockMatchMedia(false);
      const { availability } = mockSummarizer('available', []);
      renderWithChakra(<SummaryHarness />);

      await waitFor(() => {
        expect(availability).not.toHaveBeenCalled();
      });
      expect(screen.queryByRole('button', { name: OPEN_BUTTON })).not.toBeInTheDocument();
    });

    it('is off when the browser has no Summarizer API', () => {
      mockMatchMedia(true);
      renderWithChakra(<SummaryHarness />);

      expect(screen.queryByRole('button', { name: OPEN_BUTTON })).not.toBeInTheDocument();
    });
  });

  it('renders nothing and fetches nothing until opened', async () => {
    mockMatchMedia(true);
    mockSummarizer('available', ['- 要約']);
    renderWithChakra(<SummaryHarness />);

    await screen.findByRole('button', { name: OPEN_BUTTON });
    expect(screen.queryByRole('region', { name: 'AIによる要約' })).not.toBeInTheDocument();
    expect(fetchEventDescription).not.toHaveBeenCalled();
  });

  it('summarizes right away when the model is already available', async () => {
    mockMatchMedia(true);
    vi.mocked(fetchEventDescription).mockResolvedValue('Reactの基礎をハンズオンで学ぶイベントです。');
    const { create, summarizeStreaming, destroy } = mockSummarizer('available', ['- 初心者向けのReact勉強会です。']);
    renderWithChakra(<SummaryHarness />);

    await openSummary();

    expect((await screen.findByText('初心者向けのReact勉強会です。')).tagName).toBe('LI');
    expect(screen.queryByText(/ダウンロードが必要です/)).not.toBeInTheDocument();
    expect(create).toHaveBeenCalledWith(expect.not.objectContaining({ monitor: expect.any(Function) }));
    expect(summarizeStreaming).toHaveBeenCalledWith('Reactの基礎をハンズオンで学ぶイベントです。', { context: CONTEXT });
    expect(fetchEventDescription).toHaveBeenCalledWith('event-1');
    await waitFor(() => {
      expect(destroy).toHaveBeenCalled();
    });
  });

  it('reads a ReadableStream summary with getReader, for browsers whose streams cannot be iterated with for await', async () => {
    mockMatchMedia(true);
    vi.mocked(fetchEventDescription).mockResolvedValue('Reactの基礎をハンズオンで学ぶイベントです。');
    const stream = new ReadableStream<string>({
      start(controller) {
        controller.enqueue('- 初心者向けの');
        controller.enqueue('React勉強会です。');
        controller.close();
      },
    });
    // for await で回せないブラウザを再現する
    Object.defineProperty(stream, Symbol.asyncIterator, { value: undefined });
    const { summarizeStreaming } = mockSummarizer('available', []);
    summarizeStreaming.mockImplementation(() => stream);
    renderWithChakra(<SummaryHarness />);

    await openSummary();

    expect((await screen.findByText('初心者向けのReact勉強会です。')).tagName).toBe('LI');
  });

  it('asks before downloading the model, then shows download progress and streams the summary', async () => {
    mockMatchMedia(true);
    vi.mocked(fetchEventDescription).mockResolvedValue('Reactの基礎をハンズオンで学ぶイベントです。');
    let resolveStream: () => void;
    let resolveSecondChunk: () => void;
    async function* streamSummary() {
      await new Promise<void>((resolve) => {
        resolveStream = resolve;
      });
      yield '- 初心者向けのReact勉強会です。';
      await new Promise<void>((resolve) => {
        resolveSecondChunk = resolve;
      });
      yield '\n- ハンズオンで基礎を学べます。';
    }
    const { create } = mockSummarizer('downloadable', streamSummary);
    const downloadMonitor = new EventTarget();
    create.mockImplementation((options) => {
      options.monitor?.(downloadMonitor);
      const progressEvent = new Event('downloadprogress') as ProgressEvent;
      Object.defineProperty(progressEvent, 'loaded', { value: 0.42 });
      downloadMonitor.dispatchEvent(progressEvent);
      return Promise.resolve({ summarizeStreaming: vi.fn().mockReturnValue(streamSummary()), destroy: vi.fn() });
    });
    renderWithChakra(<SummaryHarness />);

    await openSummary();

    expect(await screen.findByText(/ダウンロードが必要です/)).toBeInTheDocument();
    expect(fetchEventDescription).not.toHaveBeenCalled();
    expect(create).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'ダウンロードして要約する' }));

    expect(await screen.findByText('AIモデルをダウンロードしています… 42%')).toBeInTheDocument();
    resolveStream!();
    expect((await screen.findByText('初心者向けのReact勉強会です。')).tagName).toBe('LI');
    resolveSecondChunk!();
    expect((await screen.findByText('ハンズオンで基礎を学べます。')).tagName).toBe('LI');
  });

  it('closes without downloading when the download is declined', async () => {
    mockMatchMedia(true);
    const { create } = mockSummarizer('downloadable', ['- 要約']);
    renderWithChakra(<SummaryHarness />);

    await openSummary();
    fireEvent.click(await screen.findByRole('button', { name: 'やめる' }));

    expect(screen.queryByRole('region', { name: 'AIによる要約' })).not.toBeInTheDocument();
    expect(create).not.toHaveBeenCalled();
    expect(fetchEventDescription).not.toHaveBeenCalled();
  });

  it('hides download progress once it reaches 100 percent', async () => {
    mockMatchMedia(true);
    vi.mocked(fetchEventDescription).mockResolvedValue('説明文');
    let resolveStream: () => void;
    async function* streamSummary() {
      await new Promise<void>((resolve) => {
        resolveStream = resolve;
      });
      yield '- 要約です。';
    }
    const { create } = mockSummarizer('downloadable', streamSummary);
    const downloadMonitor = new EventTarget();
    create.mockImplementation((options) => {
      options.monitor?.(downloadMonitor);
      const progressEvent = new Event('downloadprogress') as ProgressEvent;
      Object.defineProperty(progressEvent, 'loaded', { value: 1 });
      downloadMonitor.dispatchEvent(progressEvent);
      return Promise.resolve({ summarizeStreaming: vi.fn().mockReturnValue(streamSummary()), destroy: vi.fn() });
    });
    renderWithChakra(<SummaryHarness />);

    await openSummary();
    fireEvent.click(await screen.findByRole('button', { name: 'ダウンロードして要約する' }));

    expect(await screen.findByText('要約しています…')).toBeInTheDocument();
    expect(screen.queryByText(/AIモデルをダウンロードしています/)).not.toBeInTheDocument();
    resolveStream!();
    expect(await screen.findByText('要約です。')).toBeInTheDocument();
  });

  it('renders summary markdown and a disclaimer that links to the source page', async () => {
    mockMatchMedia(true);
    vi.mocked(fetchEventDescription).mockResolvedValue('説明文');
    mockSummarizer('available', [[
      '## 内容',
      '初心者が基礎を確認できます。',
      '',
      '1. **ハンズオン**で学べます。',
      '2. 詳細は[公式ページ](https://example.com)を確認できます。',
      '',
      '> 持ち物を確認してください。',
    ].join('\n')]);
    renderWithChakra(<SummaryHarness />);

    await openSummary();

    expect((await screen.findByRole('heading', { name: '内容' })).tagName).toBe('H3');
    expect(screen.getByText('初心者が基礎を確認できます。').tagName).toBe('P');
    expect(screen.getByText('ハンズオン').tagName).toBe('STRONG');
    expect(screen.getByRole('link', { name: '公式ページ' })).toHaveAttribute('href', 'https://example.com');
    expect(screen.getByText('持ち物を確認してください。')).toBeInTheDocument();
    expect(screen.getByText(/誤りを含むことがあります/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '元のページ' })).toHaveAttribute('href', 'https://example.com/event/1');
  });

  it('fetches the description from the year-scoped source when descriptionYear is provided', async () => {
    mockMatchMedia(true);
    vi.mocked(fetchEventDescription).mockResolvedValue('説明文');
    mockSummarizer('available', ['- 要約です。']);
    renderWithChakra(<SummaryHarness descriptionYear={2026} />);

    await openSummary();

    expect(await screen.findByText('要約です。')).toBeInTheDocument();
    expect(fetchEventDescription).toHaveBeenCalledWith('event-1', { year: 2026 });
  });

  it('keeps the generated summary when closed and reopened', async () => {
    mockMatchMedia(true);
    vi.mocked(fetchEventDescription).mockResolvedValue('説明文');
    mockSummarizer('available', ['- 要約です。']);
    renderWithChakra(<SummaryHarness />);

    await openSummary();
    expect(await screen.findByText('要約です。')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '要約を閉じる' }));
    expect(screen.queryByText('要約です。')).not.toBeInTheDocument();

    await openSummary();
    expect(screen.getByText('要約です。')).toBeInTheDocument();
    expect(fetchEventDescription).toHaveBeenCalledTimes(1);
  });

  it('生成中に画面から消えても作り続け、戻ると作り直さずに続きを見せる', async () => {
    mockMatchMedia(true);
    let finish = () => {};
    const wait = new Promise<void>((resolve) => { finish = resolve; });
    const { summarizeStreaming } = mockSummarizer('available', async function* () {
      yield '前半';
      await wait;
      yield '後半';
    });
    vi.mocked(fetchEventDescription).mockResolvedValue('説明文');
    const { unmount } = renderWithChakra(<SummaryHarness />);
    await openSummary();
    expect(await screen.findByText('前半')).toBeInTheDocument();
    unmount();
    finish();

    renderWithChakra(<SummaryHarness />);
    await openSummary();
    expect(await screen.findByText('前半後半')).toBeInTheDocument();
    expect(summarizeStreaming).toHaveBeenCalledTimes(1);
  });

  it('shows an error when there is no description to summarize', async () => {
    mockMatchMedia(true);
    vi.mocked(fetchEventDescription).mockResolvedValue('');
    mockSummarizer('available', []);
    renderWithChakra(<SummaryHarness />);

    await openSummary();

    expect(await screen.findByText('要約できる説明文がありません')).toBeInTheDocument();
  });
});
