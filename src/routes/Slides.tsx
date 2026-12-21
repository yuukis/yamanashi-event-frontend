import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { useSearchParams } from 'react-router-dom';
import { SlideStage } from '../components/slides/SlideStage';
import { SlideFrame, SlideProgress } from '../components/slides/SlideFrame';
import { ListSlide } from '../components/slides/ListSlide';
import { EventSlide } from '../components/slides/EventSlide';
import { ClosingSlide } from '../components/slides/ClosingSlide';
import { SlideControls } from '../components/slides/SlideControls';
import { fetchGroups, fetchUpcomingEvents } from '../utils/api';
import { useAutoRefresh } from '../utils/autoRefresh';
import { AREA_LABELS } from '../utils/eventAreas';
import { enrichEventsWithGroups } from '../utils/eventGroups';
import { useFullscreen } from '../utils/fullscreen';
import { getNow, subscribeNow } from '../utils/nowTicker';
import {
  buildSlides,
  parseSlideTheme,
  parseSlidesOptions,
  selectSlideEvents,
  SLIDE_EVENT_FIELDS,
  SLIDE_THEME_PARAM,
} from '../utils/slides';
import type { Slide, SlidesOptions } from '../utils/slides';
import { useSlideshow } from '../utils/slideshow';
import { useSlideKeyboard } from '../utils/slideKeyboard';
import { usePointerIdle } from '../utils/pointerIdle';
import { useWakeLock } from '../utils/wakeLock';
import type { ApiGroup, EventWithGroup } from '../types/events';
import '../slides.css';

type SlidesData = {
  isLoading: boolean;
  events: EventWithGroup[];
  groups: ApiGroup[];
  errorMessage: string;
};

const DEFAULT_HEADING = 'これからの山梨のテックイベント';

function getFilterLabel(options: SlidesOptions, groups: ApiGroup[]): string | null {
  if (options.group) {
    const title = groups.find((group) => group.key === options.group)?.title;
    return `コミュニティ: ${title ?? options.group}`;
  }
  if (options.keyword) {
    return `キーワード: ${options.keyword}`;
  }
  if (options.area) {
    return `エリア: ${AREA_LABELS[options.area]}`;
  }
  return null;
}

function SlideBody({ slide, now, filterLabel }: { slide: Slide; now: Date; filterLabel: string | null }) {
  switch (slide.kind) {
    case 'list':
      return <ListSlide slide={slide} now={now} heading={DEFAULT_HEADING} filterLabel={filterLabel} />;
    case 'event':
      return <EventSlide slide={slide} now={now} />;
    case 'closing':
      return <ClosingSlide />;
  }
}

function Slides() {
  const [searchParams, setSearchParams] = useSearchParams();
  const theme = parseSlideTheme(searchParams);
  // 同じ条件なら同じオブジェクトを使い、スライド列を作り直さないようにする。
  // 表示(theme)の切り替えでは作り直さないよう、比べるときは theme を除く。
  const optionsKey = (() => {
    const params = new URLSearchParams(searchParams);
    params.delete(SLIDE_THEME_PARAM);
    return params.toString();
  })();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const options = useMemo(() => parseSlidesOptions(searchParams), [optionsKey]);
  // 表示は URL(?theme=light)に残し、読み込み直しや同じ URL で開いたときも同じ表示にする。
  const toggleTheme = () => {
    setSearchParams((previous) => {
      const next = new URLSearchParams(previous);
      if (theme === 'dark') {
        next.set(SLIDE_THEME_PARAM, 'light');
      } else {
        next.delete(SLIDE_THEME_PARAM);
      }
      return next;
    }, { replace: true });
  };
  const [data, setData] = useState<SlidesData>({ isLoading: true, events: [], groups: [], errorMessage: '' });
  const now = useSyncExternalStore(subscribeNow, getNow);

  document.title = 'Yamanashi Developer Hub - スライドモード';

  const isUnmountedRef = useRef(false);
  const loadedGroupsRef = useRef<ApiGroup[] | null>(null);

  // トップページ(Root)と同じ流れ。コミュニティだけ取得できなかったときは前回の情報を使い、
  // 2 回目以降の取得に失敗したときは、表示中のスライドを消さずに残す。
  const loadData = async () => {
    try {
      const { events } = await fetchUpcomingEvents(SLIDE_EVENT_FIELDS);
      let groupsError: unknown = null;
      const groups = await fetchGroups().catch((err: unknown) => {
        if (loadedGroupsRef.current) {
          groupsError = err;
          return loadedGroupsRef.current;
        }
        throw err;
      });
      loadedGroupsRef.current = groups;
      if (isUnmountedRef.current) {
        return;
      }
      setData({ isLoading: false, events: enrichEventsWithGroups(events, groups), groups, errorMessage: '' });
      if (groupsError) {
        throw groupsError;
      }
    } catch (err: unknown) {
      if (isUnmountedRef.current) {
        return;
      }
      const errorMessage = err instanceof Error ? err.message : String(err);
      setData((previous) => (
        previous.isLoading || previous.errorMessage
          ? { isLoading: false, events: [], groups: [], errorMessage }
          : previous
      ));
      throw err;
    }
  };

  useEffect(() => {
    isUnmountedRef.current = false;
    loadData().catch(() => {
      // エラー表示は loadData が済ませている
    });
    return () => {
      isUnmountedRef.current = true;
    };
  }, []);

  useAutoRefresh(loadData);

  const isReady = !data.isLoading && !data.errorMessage;
  const slides = useMemo(
    () => (isReady ? buildSlides(selectSlideEvents(data.events, now, options), options.limit) : []),
    [isReady, data.events, now, options],
  );
  const intervalMs = options.intervalSeconds * 1000;
  const slideshow = useSlideshow(slides, intervalMs);
  const filterLabel = getFilterLabel(options, data.groups);
  const fullscreen = useFullscreen();
  const isPointerIdle = usePointerIdle();

  useSlideKeyboard({
    next: slideshow.next,
    prev: slideshow.prev,
    togglePause: slideshow.togglePause,
    toggleFullscreen: fullscreen.toggle,
  });
  useWakeLock();

  if (!slideshow.slide) {
    return (
      <SlideStage hidesCursor={isPointerIdle} theme={theme}>
        <div className={'slides-slide'}>
          <div className={'slides-status'} role={'status'}>
            {data.errorMessage ? (
              <>
                <h2 className={'slides-display'}>{'イベント情報を取得できませんでした'}</h2>
                <p>{'しばらくすると自動でもう一度取得します'}</p>
              </>
            ) : (
              <p>{'イベント情報を読み込んでいます…'}</p>
            )}
          </div>
        </div>
      </SlideStage>
    );
  }

  const { slide, index, cycle, isPaused } = slideshow;
  return (
    <SlideStage
      hidesCursor={isPointerIdle}
      theme={theme}
      overlay={(
        <SlideControls
          isVisible={!isPointerIdle}
          isPaused={isPaused}
          isFullscreen={fullscreen.isFullscreen}
          isFullscreenSupported={fullscreen.isSupported}
          theme={theme}
          position={index + 1}
          total={slideshow.slides.length}
          onPrev={slideshow.prev}
          onNext={slideshow.next}
          onTogglePause={slideshow.togglePause}
          onToggleFullscreen={fullscreen.toggle}
          onToggleTheme={toggleTheme}
        />
      )}
    >
      <SlideFrame
        key={`${cycle}-${slide.key}`}
        position={index + 1}
        total={slideshow.slides.length}
        className={slide.kind === 'closing' ? 'is-closing' : undefined}
        showsLogo={slide.kind !== 'closing'}
        // リンクを開いたら自動送りを止める。開いた先を見て戻ってきたとき、
        // 同じスライドのままにしておくため(操作バーかスペースキーで再開する)。
        onOpenLink={slideshow.pause}
        // タブレットでは画面のタップでもめくる(キーボードの ← → と同じ動き)
        onTap={(action) => (action === 'prev' ? slideshow.prev() : slideshow.next())}
      >
        <SlideBody slide={slide} now={now} filterLabel={filterLabel} />
      </SlideFrame>
      {!isPaused && (
        <SlideProgress key={`${cycle}-${index}`} durationMs={intervalMs} isOnAccent={slide.kind === 'closing'} />
      )}
    </SlideStage>
  );
}

export default Slides;
