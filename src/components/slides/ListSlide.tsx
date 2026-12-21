import { getCountdown, getSlideDateParts, getSlideImageCandidates, getSlideVenue } from '../../utils/slides';
import type { ListSlide as ListSlideData } from '../../utils/slides';
import type { EventWithGroup } from '../../types/events';
import { PositionDots } from './PositionDots';
import { SlideImage } from './SlideImage';

type ListSlideProps = {
  slide: ListSlideData<EventWithGroup>;
  now: Date;
  heading: string;
  // 絞り込んでいるときの説明(例: "コミュニティ: テック無尽")
  filterLabel: string | null;
};

function ListRow({ event, now, index }: { event: EventWithGroup; now: Date; index: number }) {
  const start = getSlideDateParts(event.started_at);
  const countdown = getCountdown(event.started_at, now);
  const venue = getSlideVenue(event);
  // 2 行目は「市町村名 · 会場」。見比べる一覧では文字を減らし、主催は 1 件ずつのスライドで見せる。
  return (
    <li className={'slides-row'} style={{ animationDelay: `${index * 0.08}s` }}>
      <div className={'slides-row-when'}>
        {/* 見比べる一覧なので、文字の少ない「12/27」(サイトのイベントカードと同じ)。
            区切りの「/」は細く薄い色にし、数字だけが目に入るようにする。 */}
        <p className={'slides-row-date'}>
          {start.month}
          <span className={'slides-row-sep'}>{'/'}</span>
          {start.day}
        </p>
        {/* 曜日はかっこで囲み、1 文字でも曜日と分かるようにする。時刻は横幅が限られるので開始だけ。 */}
        <p className={'slides-row-time'}>{`(${start.weekday}) ${start.time}〜`}</p>
      </div>
      <SlideImage key={event.uid} candidates={getSlideImageCandidates(event)} className={'slides-row-thumb'} />
      <div className={'slides-row-what'}>
        <h3>{event.title}</h3>
        {venue && (
          <p className={'slides-row-meta'}>
            {venue.locality && <><b>{venue.locality}</b>{' · '}</>}
            {venue.name}
          </p>
        )}
      </div>
      <p className={['slides-badge', countdown.isSoon ? 'is-soon' : ''].filter(Boolean).join(' ')}>{countdown.label}</p>
    </li>
  );
}

export function ListSlide({ slide, now, heading, filterLabel }: ListSlideProps) {
  if (slide.totalCount === 0) {
    return (
      <div className={'slides-empty'}>
        {filterLabel && <p>{filterLabel}</p>}
        <h2 className={'slides-display'}>{'現在予定されているイベントはありません'}</h2>
        <p>{'新しいイベントは hub.yamanashi.dev でお知らせします'}</p>
      </div>
    );
  }

  const summary = [
    filterLabel,
    `全${slide.totalCount}件`,
  ].filter(Boolean).join(' · ');

  return (
    <>
      <div className={'slides-list-head'}>
        <h2 className={'slides-display'}>{heading}</h2>
        <p>
          {summary}
          <PositionDots position={slide.page} total={slide.pageCount} unit={'枚'} />
        </p>
      </div>
      <ol style={{ listStyle: 'none', margin: 0, padding: 0 }}>
        {slide.events.map((event, index) => (
          <ListRow key={event.uid} event={event} now={now} index={index} />
        ))}
      </ol>
    </>
  );
}
