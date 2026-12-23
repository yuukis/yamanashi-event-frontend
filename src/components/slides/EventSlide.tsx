import { useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  formatSlideTimeRange,
  getCountdown,
  getSlideDateParts,
  getSlideImageCandidates,
  getSlideKeywords,
  getSlideVenue,
  getTitleSize,
} from '../../utils/slides';
import type { EventSlide as EventSlideData, SlideTitleSize } from '../../utils/slides';
import type { EventWithGroup } from '../../types/events';
import { useLogoBackground } from '../../utils/logoBackground';
import { PhraseHeading } from './PhraseHeading';
import { PositionDots } from './PositionDots';
import { SlideImage } from './SlideImage';

const QR_FG = '#141826';
const QR_BG = '#f7f8f4';

const titleSizeClass: Record<SlideTitleSize, string> = {
  normal: '',
  long: 'is-long',
  'very-long': 'is-very-long',
};

type EventSlideProps = {
  slide: EventSlideData<EventWithGroup>;
  now: Date;
};

// 参加申込の QR コード。会場の人はスマートフォンで読み取り、PC で見ている人は
// クリックで同じページを開ける。新しいタブで開き、自動送りは一時停止する
// (クリックは SlideFrame が受け、Slides.tsx の onOpenLink で止める)。
function ApplyQr({ url, isAlone }: { url: string; isAlone: boolean }) {
  // リンク先が無い(不正なURLを取り除いた)イベントでは、空のQRコードを出さない
  if (!url) {
    return null;
  }
  return (
    <a
      className={['slides-qr', isAlone ? 'is-alone' : ''].filter(Boolean).join(' ')}
      href={url}
      target={'_blank'}
      rel={'noopener'}
      aria-label={'参加申込ページを開く'}
    >
      <QRCodeSVG value={url} size={400} marginSize={2} fgColor={QR_FG} bgColor={QR_BG} title={'参加申込ページの QR コード'} />
      <p>
        {'参加申込はこちら'}
        <span>{'connpass などの'}<br />{'イベントページ'}</span>
      </p>
    </a>
  );
}

// 主催コミュニティのロゴ。読み込めないときは出さない(名前だけにする)。
function GroupLogo({ url, onError }: { url: string; onError: () => void }) {
  const background = useLogoBackground(url);
  return (
    <span className={'slides-group-logo'} style={{ background }}>
      <img src={url} alt={''} onError={onError} />
    </span>
  );
}

export function EventSlide({ slide, now }: EventSlideProps) {
  const { event } = slide;
  const start = getSlideDateParts(event.started_at);
  const countdown = getCountdown(event.started_at, now);
  const venue = getSlideVenue(event);
  const keywords = getSlideKeywords(event);
  const [isGroupLogoBroken, setIsGroupLogoBroken] = useState(false);
  const groupLogoUrl = isGroupLogoBroken ? null : event.group_image_url;

  return (
    <div className={'slides-event'}>
      {/* 本文の外、右上のロゴと同じ帯の左に置く */}
      <p className={'slides-event-count'}>
        {'これからのイベント'}
        <PositionDots position={slide.position} total={slide.total} unit={'件'} />
      </p>
      <div className={'slides-event-main'}>
        <div className={'slides-event-when'}>
          {/* 数字を大きく、単位の「月」「日」を小さく(遠くから読みたいのは数字) */}
          <p className={'slides-event-date'}>
            <span className={'slides-event-num'}>{start.month}</span>
            <span className={'slides-event-unit'}>{'月'}</span>
            <span className={'slides-event-num'}>{start.day}</span>
            <span className={'slides-event-unit'}>{'日'}</span>
            <span className={'slides-event-weekday'}>{`(${start.weekday})`}</span>
          </p>
          <p className={['slides-badge', countdown.isSoon ? 'is-soon' : ''].filter(Boolean).join(' ')}>{countdown.label}</p>
        </div>
        <p className={'slides-event-time'}>{formatSlideTimeRange(event.started_at, event.ended_at)}</p>
        <h2 className={['slides-display', 'slides-event-title', titleSizeClass[getTitleSize(event.title)]].filter(Boolean).join(' ')}>
          <PhraseHeading text={event.title} />
        </h2>
        {event.catch && <p className={'slides-event-catch'}>{event.catch}</p>}
        {keywords.length > 0 && (
          <ul className={'slides-event-tags'} aria-label={'キーワード'}>
            {keywords.map((keyword) => <li key={keyword}>{keyword}</li>)}
          </ul>
        )}
        {(venue || event.group_name) && (
          <dl className={'slides-event-facts'}>
            {venue && (
              <div className={'slides-event-fact'}>
                <dt>{'会場'}</dt>
                <dd>
                  {venue.locality && <><b>{venue.locality}</b>{' · '}</>}
                  {venue.name}
                </dd>
              </div>
            )}
            {event.group_name && (
              <div className={['slides-event-fact', groupLogoUrl ? 'has-logo' : ''].filter(Boolean).join(' ')}>
                <dt>{'主催'}</dt>
                <dd>
                  {groupLogoUrl && <GroupLogo url={groupLogoUrl} onError={() => setIsGroupLogoBroken(true)} />}
                  <span>{event.group_name}</span>
                </dd>
              </div>
            )}
          </dl>
        )}
      </div>
      <div className={'slides-event-side'}>
        <SlideImage
          key={event.uid}
          candidates={getSlideImageCandidates(event)}
          frame={(img) => (
            <>
              <div className={'slides-event-photo'}>{img}</div>
              <ApplyQr url={event.event_url} isAlone={false} />
            </>
          )}
          fallback={<ApplyQr url={event.event_url} isAlone={true} />}
        />
      </div>
    </div>
  );
}
