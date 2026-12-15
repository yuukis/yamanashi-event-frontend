import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { useToast } from '@chakra-ui/react';
import { FaXTwitter, FaLink } from 'react-icons/fa6';
import { FiShare2, FiArrowDown, FiExternalLink, FiCheck } from 'react-icons/fi';
import { People } from '@chakra-icons/bootstrap';
import '../recap.css';
import { fetchEventsByYear, fetchGroups } from '../utils/api';
import { enrichEventsWithGroups } from '../utils/eventGroups';
import { sortByStartedAtAsc } from '../utils/eventSort';
import { getBarHeightPercent } from '../utils/eventsSummary';
import { getMarkedEventsSnapshot, subscribeMarkedEvents } from '../utils/markedEventsStore';
import { loadRecapExclusions, saveRecapExclusions } from '../utils/recapExclusionsStore';
import {
  RECAP_UIDS_PARAM,
  buildRecapHashtag,
  buildRecapPath,
  buildRecapShareText,
  buildRecapShareUrl,
  buildRecapStats,
  decodeRecapUids,
  isRecapTargetEvent,
  type RecapGroupStat,
  type RecapStats,
} from '../utils/recap';
import { buildXShareUrl, isNativeShareSupported, shareViaNativeShare, type ShareContext } from '../utils/share';
import type { EventWithGroup } from '../types/events';

type RecapState = {
  isLoading: boolean;
  events: EventWithGroup[];
  errorMessage: string;
};

const DATE_FORMAT = new Intl.DateTimeFormat('ja-JP', { month: 'numeric', day: 'numeric', weekday: 'short' });
const COUNT_UP_DURATION_MS = 1200;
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

function Reveal({ children, className = '' }: { children: ReactNode; className?: string }) {
  const { ref, isInView } = useInView<HTMLDivElement>();
  return (
    <div ref={ref} className={`recap-reveal ${isInView ? 'is-visible' : ''} ${className}`}>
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
  const year = parseInt(params.year ?? '', 10);
  const [searchParams] = useSearchParams();
  const isShared = searchParams.has(RECAP_UIDS_PARAM);
  const sharedUidsParam = searchParams.get(RECAP_UIDS_PARAM);
  const sharedUids = useMemo(() => new Set(decodeRecapUids(sharedUidsParam)), [sharedUidsParam]);

  const markedEventsData = useSyncExternalStore(subscribeMarkedEvents, getMarkedEventsSnapshot);
  const [now] = useState(() => new Date());
  const [excluded, setExcluded] = useState<Set<string>>(() => loadRecapExclusions(year));
  const [data, setData] = useState<RecapState>({ isLoading: true, events: [], errorMessage: '' });

  document.title = `${year}年のふりかえり - Yamanashi Developer Hub`;

  useEffect(() => {
    if (Number.isNaN(year)) {
      setData({ isLoading: false, events: [], errorMessage: '年の指定が正しくありません' });
      return;
    }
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

  const candidates = useMemo(() => data.events.filter((event) => (
    isShared
      ? sharedUids.has(event.uid)
      : event.uid in markedEventsData.records && isRecapTargetEvent(event, now)
  )), [data.events, isShared, sharedUids, markedEventsData, now]);

  const selected = isShared ? candidates : candidates.filter((event) => !excluded.has(event.uid));
  const stats = buildRecapStats(selected);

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
          <strong>Yamanashi</strong> Developer Hub
        </a>
      </header>

      <main>
        <section className={'recap-screen recap-hero'}>
          <p className={'recap-eyebrow'}>YEAR IN REVIEW</p>
          <h1 className={'recap-year'}>{Number.isNaN(year) ? '----' : year}</h1>
          <p className={'recap-hero-lead'}>
            {isShared ? 'ある参加者の、' : 'あなたの、'}<br className={'recap-sp-only'} />山梨のITコミュニティでの1年。
          </p>
          {hasContent && !isShared && (
            <a href={'#recap-events'} className={'recap-hero-note'}>
              ★をつけた開催済みイベント{candidates.length}件から集計しています。行っていないものは外せます
            </a>
          )}
          {hasContent && (
            <span className={'recap-scroll-cue'} aria-hidden={'true'}><FiArrowDown /></span>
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
          <RecapEmpty year={year} isShared={isShared} />
        )}

        {hasContent && (
          <>
            <RecapStory year={year} stats={stats} isShared={isShared} />
            <RecapFinale year={year}
                         stats={stats}
                         uids={selected.map((event) => event.uid)}
                         isShared={isShared}
                         />
            <RecapEventList events={candidates}
                            excluded={isShared ? null : excluded}
                            onToggle={toggleExcluded}
                            />
          </>
        )}
      </main>

      <footer className={'recap-footer'}>
        <a href={'/'}>Yamanashi Developer Hub</a>
        <span>山梨のITコミュニティが見つかる</span>
      </footer>
    </div>
  );
}

function RecapEmpty({ year, isShared }: { year: number; isShared: boolean }) {
  return (
    <section className={'recap-screen'}>
      <Reveal>
        {isShared ? (
          <>
            <p className={'recap-message'}>このふりかえりは表示できません</p>
            <p className={'recap-sub'}>URLに含まれるイベントが見つかりませんでした。</p>
          </>
        ) : (
          <>
            <p className={'recap-message'}>まだ★がついていません</p>
            <p className={'recap-sub'}>
              {year}年のイベント一覧で、参加したイベントに★をつけるとここに集計されます。
              別の端末でつけた★は、<a href={'/guide'}>はじめての方へ</a>のページから引き継げます。
            </p>
          </>
        )}
        <div className={'recap-actions'}>
          <a className={'recap-button recap-button-primary'} href={isShared ? buildRecapPath(year) : `/events/${year}`}>
            {isShared ? `自分の${year}年をふりかえる` : `${year}年のイベント一覧へ`}
          </a>
        </div>
      </Reveal>
    </section>
  );
}

function RecapStory({ year, stats, isShared }: { year: number; stats: RecapStats; isShared: boolean }) {
  const topGroup = stats.groups[0];
  const subject = isShared ? 'この人' : 'あなた';
  const maxMonthCount = Math.max(...stats.monthCounts);

  return (
    <>
      <section className={'recap-screen'}>
        <Reveal>
          <p className={'recap-label'}>{year}年、{subject}が参加したイベントは</p>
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
            <p className={'recap-label'}>{subject}の{year}年を彩ったキーワード</p>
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

      {stats.busiestMonth !== null && (
        <section className={'recap-screen'}>
          <Reveal>
            <p className={'recap-label'}>いちばん熱かった月は</p>
            <p className={'recap-big recap-gradient-green'}>{stats.busiestMonth}<small>月</small></p>
            <div className={'recap-months'} aria-hidden={'true'}>
              {stats.monthCounts.map((count, index) => (
                <div key={index} className={'recap-month'}>
                  <span className={index + 1 === stats.busiestMonth ? 'is-peak' : count > 0 ? 'is-active' : ''}
                        style={{ height: `${Math.max(getBarHeightPercent(count, maxMonthCount), 4)}%`, animationDelay: `${index * 50}ms` }}
                        />
                  <small>{index + 1}</small>
                </div>
              ))}
            </div>
          </Reveal>
        </section>
      )}
    </>
  );
}

function GroupAvatar({ group }: { group: RecapGroupStat }) {
  return (
    <span className={'recap-avatar'}>
      {group.imageUrl ? <img src={group.imageUrl} alt={''} loading={'lazy'} /> : <People />}
      {group.count > 1 && <b>{group.count}</b>}
    </span>
  );
}

type RecapFinaleProps = {
  year: number;
  stats: RecapStats;
  uids: string[];
  isShared: boolean;
};

function RecapFinale({ year, stats, uids, isShared }: RecapFinaleProps) {
  const toast = useToast();
  const isDisabled = uids.length === 0;
  const ctx: ShareContext = {
    title: buildRecapShareText(year, stats),
    url: buildRecapShareUrl(year, uids),
    hashTag: buildRecapHashtag(year),
  };

  const copyLink = () => {
    navigator.clipboard?.writeText(ctx.url)
      .then(() => toast({ title: 'リンクをコピーしました', status: 'success', duration: 2000, isClosable: true }))
      .catch(() => toast({ title: 'コピーに失敗しました', status: 'error', duration: 2000, isClosable: true }));
  };

  return (
    <section className={'recap-screen recap-finale'}>
      <Reveal>
        <p className={'recap-label'}>{isShared ? 'この1年のまとめ' : 'あなたの1年をシェアしよう'}</p>
        <div className={'recap-summary-card'}>
          <div className={'recap-summary-head'}>
            <span>YEAR IN REVIEW</span>
            <strong>{year}</strong>
          </div>
          <div className={'recap-summary-stats'}>
            <div><b>{stats.eventCount}</b><span>イベント</span></div>
            <div><b>{stats.groups.length}</b><span>コミュニティ</span></div>
            <div><b>{stats.busiestMonth ?? '-'}{stats.busiestMonth !== null && <small>月</small>}</b><span>熱かった月</span></div>
          </div>
          <div className={'recap-summary-avatars'}>
            {stats.groups.slice(0, 8).map((group) => <GroupAvatar key={group.key} group={group} />)}
          </div>
          {stats.topKeywords.length > 0 && (
            <p className={'recap-summary-keywords'}>{stats.topKeywords.slice(0, 4).map((keyword) => `#${keyword}`).join(' ')}</p>
          )}
          <p className={'recap-summary-foot'}>Yamanashi Developer Hub</p>
        </div>

        {isShared ? (
          <div className={'recap-actions'}>
            <a className={'recap-button recap-button-primary'} href={buildRecapPath(year)}>自分の{year}年をふりかえる</a>
            <a className={'recap-button'} href={'/'}>山梨のITコミュニティを探す</a>
          </div>
        ) : (
          <div className={'recap-actions'}>
            <button type={'button'} className={'recap-button recap-button-x'} disabled={isDisabled} onClick={() => window.open(buildXShareUrl(ctx))}>
              <FaXTwitter /> Xでシェア
            </button>
            {isNativeShareSupported() && (
              <button type={'button'} className={'recap-button'} disabled={isDisabled} onClick={() => shareViaNativeShare(ctx, toast)}>
                <FiShare2 /> シェア
              </button>
            )}
            <button type={'button'} className={'recap-button'} disabled={isDisabled} onClick={copyLink}>
              <FaLink /> リンクをコピー
            </button>
          </div>
        )}
      </Reveal>
    </section>
  );
}

type RecapEventListProps = {
  events: EventWithGroup[];
  excluded: Set<string> | null;
  onToggle: (uid: string) => void;
};

function RecapEventList({ events, excluded, onToggle }: RecapEventListProps) {
  return (
    <section id={'recap-events'} className={'recap-events'}>
      <h2>{excluded ? '参加したイベントを選び直す' : '参加したイベント'}</h2>
      {excluded && (
        <p className={'recap-sub'}>チェックを外したイベントは集計とシェアから除かれます。★と選択状態はこの端末のブラウザにだけ保存され、シェアしたURLには選んだイベントの一覧が含まれます。</p>
      )}
      <ul>
        {events.map((event) => {
          const isExcluded = excluded?.has(event.uid) ?? false;
          return (
            <li key={event.uid} className={isExcluded ? 'is-excluded' : ''}>
              {excluded && (
                <label className={'recap-check'}>
                  <input type={'checkbox'}
                         checked={!isExcluded}
                         onChange={() => onToggle(event.uid)}
                         aria-label={`${event.title}に参加した`}
                         />
                  <span aria-hidden={'true'}><FiCheck /></span>
                </label>
              )}
              <div>
                <small>{DATE_FORMAT.format(new Date(event.started_at))}{event.group_name && ` · ${event.group_name}`}</small>
                <a href={event.event_url} target={'_blank'} rel={'noopener noreferrer'}>
                  {event.title} <FiExternalLink aria-hidden={'true'} />
                </a>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export default Recap;
