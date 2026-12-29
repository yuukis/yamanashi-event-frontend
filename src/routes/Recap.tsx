import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { Navigate, useParams } from 'react-router-dom';
import { useToast } from '@chakra-ui/react';
import { FaXTwitter } from 'react-icons/fa6';
import { FiShare2, FiArrowDown, FiExternalLink, FiCheck, FiDownload, FiPlus } from 'react-icons/fi';
import { People } from '@chakra-icons/bootstrap';
import '../recap.css';
import { fetchEventsByYear, fetchGroups } from '../utils/api';
import { enrichEventsWithGroups } from '../utils/eventGroups';
import { sortByStartedAtAsc } from '../utils/eventSort';
import { getMarkedEventsSnapshot, subscribeMarkedEvents } from '../utils/markedEventsStore';
import { loadRecapExclusions, saveRecapExclusions } from '../utils/recapExclusionsStore';
import { buildRecapMarkingPath } from '../utils/recapReturn';
import { renderRecapImage } from '../utils/recapImage';
import { loadLogoBackground } from '../utils/logoBackground';
import { fitLogoInCircle, type LogoSize } from '../utils/recapLogo';
import { MAIN_CONTENT_ID } from '../utils/layout';
import { MAX_RECAP_NAME_LENGTH, loadRecapName, normalizeRecapName, saveRecapName } from '../utils/recapNameStore';
import {
  RECAP_YEAR,
  buildRecapHashtag,
  buildRecapPath,
  buildRecapShareText,
  buildRecapStats,
  buildRecapUrl,
  isRecapTargetEvent,
  isRecapYear,
  type RecapGroupStat,
  type RecapStats,
  type RecapStyle,
} from '../utils/recap';
import { buildXShareUrl } from '../utils/share';
import { GUIDE_SYNC_PATH, REGION_KANA, REGION_NAME, REGION_ROMAJI, SITE_NAME, SITE_NAME_EMPHASIS, SITE_NAME_REST, SYNC_ORIGIN } from '../utils/site';
import type { EventWithGroup } from '../types/events';

type RecapState = {
  isLoading: boolean;
  events: EventWithGroup[];
  errorMessage: string;
};

const DATE_FORMAT = new Intl.DateTimeFormat('ja-JP', { month: 'numeric', day: 'numeric', weekday: 'short' });
const COUNT_UP_DURATION_MS = 1200;
const IMAGE_RENDER_DELAY_MS = 300;
const KEYWORD_COLORS = ['coral', 'green', 'sky'] as const;

function prefersReducedMotion(): boolean {
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
}

function useInView<T extends Element>() {
  const ref = useRef<T>(null);
  const [isInView, setIsInView] = useState(false);

  useEffect(() => {
    const element = ref.current;
    if (!element || isInView) {
      return;
    }
    if (typeof IntersectionObserver === 'undefined') {
      setIsInView(true);
      return;
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        setIsInView(true);
        observer.disconnect();
      }
    }, { threshold: 0.3 });
    observer.observe(element);
    return () => observer.disconnect();
  }, [isInView]);

  return { ref, isInView };
}

function Reveal({ children }: { children: ReactNode }) {
  const { ref, isInView } = useInView<HTMLDivElement>();
  return (
    <div ref={ref} className={`recap-reveal ${isInView ? 'is-visible' : ''}`}>
      {children}
    </div>
  );
}

function CountUp({ value }: { value: number }) {
  const { ref, isInView } = useInView<HTMLSpanElement>();
  const [displayed, setDisplayed] = useState(0);

  useEffect(() => {
    if (!isInView) {
      return;
    }
    if (prefersReducedMotion()) {
      setDisplayed(value);
      return;
    }
    let frame = 0;
    const start = performance.now();
    const tick = (time: number) => {
      const progress = Math.min((time - start) / COUNT_UP_DURATION_MS, 1);
      setDisplayed(Math.round(value * (1 - Math.pow(1 - progress, 3))));
      if (progress < 1) {
        frame = requestAnimationFrame(tick);
      }
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [isInView, value]);

  return <span ref={ref}>{displayed}</span>;
}

function Recap() {
  const params = useParams();
  const year = Number(params.year);
  if (!isRecapYear(year)) {
    return <Navigate to={buildRecapPath(RECAP_YEAR)} replace />;
  }
  return <RecapPage year={year} />;
}

function RecapPage({ year }: { year: number }) {

  const markedEventsData = useSyncExternalStore(subscribeMarkedEvents, getMarkedEventsSnapshot);
  const [now] = useState(() => new Date());
  const [excluded, setExcluded] = useState<Set<string>>(() => loadRecapExclusions(year));
  const [data, setData] = useState<RecapState>({ isLoading: true, events: [], errorMessage: '' });

  document.title = `${year}年のふりかえり - ${SITE_NAME}`;

  useEffect(() => {
    let cancelled = false;
    setData({ isLoading: true, events: [], errorMessage: '' });

    Promise.all([fetchEventsByYear(year), fetchGroups()])
      .then(([eventsResponse, groups]) => {
        if (!cancelled) {
          const events = enrichEventsWithGroups(eventsResponse.events, groups).sort(sortByStartedAtAsc);
          setData({ isLoading: false, events, errorMessage: '' });
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setData({ isLoading: false, events: [], errorMessage: err instanceof Error ? err.message : String(err) });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [year]);

  const candidates = useMemo(
    () => data.events.filter((event) => event.uid in markedEventsData.records && isRecapTargetEvent(event, now)),
    [data.events, markedEventsData, now],
  );
  const stats = useMemo(
    () => buildRecapStats(candidates.filter((event) => !excluded.has(event.uid))),
    [candidates, excluded],
  );

  const toggleExcluded = (uid: string) => {
    const next = new Set(excluded);
    if (next.has(uid)) {
      next.delete(uid);
    } else {
      next.add(uid);
    }
    setExcluded(next);
    saveRecapExclusions(year, next);
  };

  const hasContent = !data.isLoading && !data.errorMessage && candidates.length > 0;

  return (
    <div className={'recap'}>
      <div className={'recap-glow'} aria-hidden={'true'}>
        <span /><span /><span />
      </div>

      <header className={'recap-topbar'}>
        <a href={'/'} className={'recap-brand'}>
          <strong>{SITE_NAME_EMPHASIS}</strong>{SITE_NAME_REST}
        </a>
      </header>

      <main id={MAIN_CONTENT_ID}>
        <section className={'recap-screen recap-hero'}>
          <p className={'recap-eyebrow'}>YEAR IN REVIEW</p>
          <h1 className={'recap-year'}>{year}</h1>
          <p className={'recap-hero-lead'}>
            あなたの、<br className={'recap-sp-only'} />{REGION_NAME}のITコミュニティでの1年。
          </p>
          {hasContent && (
            <>
              <p className={'recap-hero-note'}>
                ★をつけた開催済みイベント{candidates.length}件から集計しています
              </p>
              <span className={'recap-scroll-cue'} aria-hidden={'true'}><FiArrowDown /></span>
            </>
          )}
        </section>

        {data.isLoading && (
          <section className={'recap-screen'}>
            <div className={'recap-loading'} aria-label={'読み込み中'}><span /><span /><span /></div>
          </section>
        )}

        {data.errorMessage && (
          <section className={'recap-screen'}>
            <p className={'recap-message'}>データを読み込めませんでした</p>
            <p className={'recap-sub'}>{data.errorMessage}</p>
          </section>
        )}

        {!data.isLoading && !data.errorMessage && candidates.length === 0 && (
          <RecapOnboarding year={year} />
        )}

        {hasContent && (
          <>
            <RecapStory year={year} stats={stats} />
            <RecapFinale year={year} stats={stats} />
            <RecapEventList year={year}
                            events={candidates}
                            excluded={excluded}
                            onToggle={toggleExcluded}
                            />
          </>
        )}
      </main>

      <footer className={'recap-footer'}>
        <a href={'/'}>{SITE_NAME}</a>
        <span>{REGION_NAME}のITコミュニティが見つかる</span>
      </footer>
    </div>
  );
}

function RecapOnboarding({ year }: { year: number }) {
  return (
    <section className={'recap-screen'}>
      <Reveal>
        <p className={'recap-label'}>はじめる前に</p>
        <p className={'recap-message'}>参加したイベントに<br className={'recap-sp-only'} />★をつけよう</p>
        <ol className={'recap-steps'}>
          <li><b>1</b><span>{year}年のイベント一覧を開く</span></li>
          <li><b>2</b><span>参加したイベントの★をタップ</span></li>
          <li><b>3</b><span>画面下のボタンから、ここに戻ってくる</span></li>
        </ol>
        <div className={'recap-actions'}>
          <a className={'recap-button recap-button-primary'} href={buildRecapMarkingPath(year)}>
            {year}年のイベント一覧へ
          </a>
        </div>
        <p className={'recap-sub recap-note'}>
          ★はこの端末のブラウザに保存されます。{SYNC_ORIGIN && (<>別の端末でつけた★は、<a href={GUIDE_SYNC_PATH}>はじめての方へ</a>のページから引き継げます。</>)}
        </p>
      </Reveal>
    </section>
  );
}

function RecapStory({ year, stats }: { year: number; stats: RecapStats }) {
  const topGroup = stats.groups[0];

  return (
    <>
      <section className={'recap-screen'}>
        <Reveal>
          <p className={'recap-label'}>{year}年、あなたが参加したイベントは</p>
          <p className={'recap-big recap-gradient-coral'}><CountUp value={stats.eventCount} /><small>回</small></p>
          <p className={'recap-sub'}>
            {stats.eventCount >= 12 ? '月1回以上のペース。すっかり常連です。' : stats.eventCount >= 4 ? 'しっかり足を運んだ1年でした。' : 'その一歩が、次の出会いにつながります。'}
          </p>
        </Reveal>
      </section>

      {stats.groups.length > 0 && (
        <section className={'recap-screen'}>
          <Reveal>
            <p className={'recap-label'}>出会ったITコミュニティは</p>
            <p className={'recap-big recap-gradient-sky'}><CountUp value={stats.groups.length} /><small>コミュニティ</small></p>
            <ul className={'recap-avatar-cloud'}>
              {stats.groups.map((group, index) => (
                <li key={group.key} style={{ animationDelay: `${index * 80}ms` }} title={`${group.name}: ${group.count}回`}>
                  <GroupAvatar group={group} />
                  <span>{group.name}</span>
                </li>
              ))}
            </ul>
          </Reveal>
        </section>
      )}

      {topGroup && topGroup.count > 1 && (
        <section className={'recap-screen'}>
          <Reveal>
            <p className={'recap-label'}>いちばん通ったのは</p>
            <div className={'recap-top-group'}>
              <GroupAvatar group={topGroup} />
            </div>
            <p className={'recap-message'}>{topGroup.name}</p>
            <p className={'recap-sub'}><strong className={'recap-gradient-green'}>{topGroup.count}回</strong> 参加しました</p>
          </Reveal>
        </section>
      )}

      {stats.topKeywords.length > 0 && (
        <section className={'recap-screen'}>
          <Reveal>
            <p className={'recap-label'}>あなたの{year}年を彩ったキーワード</p>
            <ul className={'recap-keywords'}>
              {stats.topKeywords.map((keyword, index) => (
                <li key={keyword}
                    data-color={KEYWORD_COLORS[index % KEYWORD_COLORS.length]}
                    data-rank={index === 0 ? 'top' : undefined}
                    style={{ animationDelay: `${index * 120}ms` }}
                    >
                  #{keyword}
                </li>
              ))}
            </ul>
          </Reveal>
        </section>
      )}

      {stats.style && (
        <section className={'recap-screen'}>
          <Reveal>
            <RecapStyleView style={stats.style} total={stats.eventCount} />
          </Reveal>
        </section>
      )}
    </>
  );
}

function RecapStyleView({ style, total }: { style: RecapStyle; total: number }) {
  const rows = [
    { group: 'いつ', items: [['週末', style.timingCounts.weekend], ['平日夜', style.timingCounts.weekdayNight], ['平日昼', style.timingCounts.weekdayDay]] },
    { group: 'どこで', items: [['現地', style.placeCounts.offline], ['オンライン', style.placeCounts.online]] },
  ] as const;

  return (
    <>
      <p className={'recap-label'}>あなたの参加スタイルは</p>
      <p className={'recap-style-name'}>{style.name}</p>
      <p className={'recap-sub'}>{style.description}</p>
      <div className={'recap-style-breakdown'}>
        {rows.map((row) => (
          <div key={row.group}>
            <p>{row.group}</p>
            {row.items.map(([label, count], index) => (
              <div key={label} className={'recap-style-bar'}>
                <span>{label}</span>
                <span className={'recap-style-track'}>
                  <span style={{ width: `${(count / total) * 100}%`, animationDelay: `${index * 120}ms` }} />
                </span>
                <span>{count}</span>
              </div>
            ))}
          </div>
        ))}
      </div>
    </>
  );
}

function GroupAvatar({ group }: { group: RecapGroupStat }) {
  const [logoSize, setLogoSize] = useState<LogoSize | null>(null);
  const [background, setBackground] = useState<string | undefined>(undefined);

  useEffect(() => {
    if (!group.imageUrl) {
      return;
    }
    let active = true;
    loadLogoBackground(group.imageUrl).then((color) => {
      if (active) {
        setBackground(color);
      }
    });
    return () => {
      active = false;
    };
  }, [group.imageUrl]);

  return (
    <span className={'recap-avatar'} style={background ? { background } : undefined}>
      {group.imageUrl ? (
        <span className={'recap-avatar-logo'}>
          <img
            src={group.imageUrl}
            alt={''}
            loading={'lazy'}
            style={logoSize ? { width: `${logoSize.width}%`, height: `${logoSize.height}%` } : undefined}
            onLoad={(event) => {
              const { naturalWidth, naturalHeight } = event.currentTarget;
              setLogoSize(fitLogoInCircle(naturalWidth, naturalHeight, 50));
            }}
          />
        </span>
      ) : (
        <People />
      )}
      {group.count > 1 && <b>{group.count}</b>}
    </span>
  );
}

function useRecapImage(year: number, stats: RecapStats, name: string) {
  const [image, setImage] = useState<{ blob: Blob; url: string } | null>(null);
  const [isRendering, setIsRendering] = useState(true);
  const urlRef = useRef<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setIsRendering(true);
    const timer = window.setTimeout(() => {
      renderRecapImage(year, stats, name)
        .then((blob) => {
          if (cancelled) {
            return;
          }
          const url = URL.createObjectURL(blob);
          if (urlRef.current) {
            URL.revokeObjectURL(urlRef.current);
          }
          urlRef.current = url;
          setImage({ blob, url });
        })
        .catch(() => undefined)
        .finally(() => {
          if (!cancelled) {
            setIsRendering(false);
          }
        });
    }, IMAGE_RENDER_DELAY_MS);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [year, stats, name]);

  useEffect(() => () => {
    if (urlRef.current) {
      URL.revokeObjectURL(urlRef.current);
    }
  }, []);

  return { image, isRendering };
}

function RecapFinale({ year, stats }: { year: number; stats: RecapStats }) {
  const toast = useToast();
  const [nameInput, setNameInput] = useState(loadRecapName);
  const name = normalizeRecapName(nameInput);
  const { image, isRendering } = useRecapImage(year, stats, name);
  const fileName = `${REGION_ROMAJI.toLowerCase()}-recap-${year}.png`;
  const shareText = buildRecapShareText(year, stats);
  const hashtag = buildRecapHashtag(year);
  const file = useMemo(() => (image ? new File([image.blob], fileName, { type: 'image/png' }) : null), [image, fileName]);
  const canShareFile = Boolean(file && navigator.canShare?.({ files: [file] }));
  const isDisabled = !image || stats.eventCount === 0;

  const shareImage = async () => {
    if (!file) {
      return;
    }
    try {
      await navigator.share({ files: [file], text: `${shareText}\n${buildRecapUrl(year)} #${hashtag}` });
    } catch (err) {
      if ((err as Error)?.name !== 'AbortError') {
        toast({ title: '共有に失敗しました', status: 'error', duration: 2000, isClosable: true });
      }
    }
  };

  const openXIntent = () => {
    window.open(buildXShareUrl({ title: shareText, url: buildRecapUrl(year), hashTag: hashtag }), '_blank', 'noopener,noreferrer');
  };

  return (
    <section className={'recap-screen recap-finale'}>
      <Reveal>
        <p className={'recap-label'}>あなたの1年を、画像でシェアしよう</p>
        <label className={'recap-name-field'}>
          <span>画像に入れる名前(任意)</span>
          <input
            type={'text'}
            value={nameInput}
            maxLength={MAX_RECAP_NAME_LENGTH}
            placeholder={`例: ${REGION_KANA}太郎、@${REGION_ROMAJI.toLowerCase()}`}
            autoComplete={'nickname'}
            enterKeyHint={'done'}
            onChange={(event) => {
              setNameInput(event.target.value);
              saveRecapName(event.target.value);
            }}
          />
          <small>名前はこの端末にだけ保存され、送信されません</small>
        </label>
        <div className={`recap-preview ${isRendering ? 'is-rendering' : ''}`}>
          {image ? (
            <img src={image.url} alt={`${year}年のふりかえり画像`} width={1080} height={1350} />
          ) : (
            <div className={'recap-loading'} aria-label={'画像を作成中'}><span /><span /><span /></div>
          )}
        </div>

        <div className={'recap-actions'}>
          {canShareFile && (
            <button type={'button'} className={'recap-button recap-button-primary'} disabled={isDisabled} onClick={shareImage}>
              <FiShare2 /> 画像をシェア
            </button>
          )}
          {image && !isDisabled ? (
            <a className={`recap-button ${canShareFile ? '' : 'recap-button-primary'}`} href={image.url} download={fileName}>
              <FiDownload /> 画像を保存
            </a>
          ) : (
            <button type={'button'} className={'recap-button'} disabled>
              <FiDownload /> 画像を保存
            </button>
          )}
          <button type={'button'} className={'recap-button recap-button-x'} disabled={isDisabled} onClick={openXIntent}>
            <FaXTwitter /> Xに投稿
          </button>
        </div>
        {!canShareFile && (
          <p className={'recap-sub recap-note'}>Xに投稿するときは、保存した画像を投稿に添付してください。</p>
        )}
      </Reveal>
    </section>
  );
}

type RecapEventListProps = {
  year: number;
  events: EventWithGroup[];
  excluded: Set<string>;
  onToggle: (uid: string) => void;
};

function RecapEventList({ year, events, excluded, onToggle }: RecapEventListProps) {
  return (
    <section id={'recap-events'} className={'recap-events'}>
      <h2>参加したイベントを選び直す</h2>
      <p className={'recap-sub'}>
        チェックを外したイベントは集計と画像から除かれます。★と選択状態はこの端末のブラウザにだけ保存されます。
      </p>
      <ul>
        {events.map((event) => {
          const isExcluded = excluded.has(event.uid);
          return (
            <li key={event.uid} className={isExcluded ? 'is-excluded' : ''}>
              <label className={'recap-check'}>
                <input type={'checkbox'}
                       checked={!isExcluded}
                       onChange={() => onToggle(event.uid)}
                       aria-label={`${event.title}に参加した`}
                       />
                <span aria-hidden={'true'}><FiCheck /></span>
              </label>
              <div>
                <small>{DATE_FORMAT.format(new Date(event.started_at))}{event.group_name && ` · ${event.group_name}`}</small>
                {event.event_url ? (
                  <a href={event.event_url} target={'_blank'} rel={'noopener noreferrer'}>
                    {event.title} <FiExternalLink aria-hidden={'true'} />
                  </a>
                ) : (
                  <span>{event.title}</span>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      <div className={'recap-actions recap-actions-start'}>
        <a className={'recap-button'} href={buildRecapMarkingPath(year)}>
          <FiPlus /> ★をつけ忘れたイベントを追加する
        </a>
      </div>
    </section>
  );
}

export default Recap;
