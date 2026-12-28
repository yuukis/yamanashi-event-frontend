import { QRCodeSVG } from 'qrcode.react';
import { ICAL_URL, NOTIFY_ORIGIN, REGION_NAME, SITE_HOST, SITE_URL } from '../../utils/site';
import { SiteLogo } from './SlideFrame';

export function ClosingSlide() {
  return (
    <div className={'slides-closing'}>
      <div className={'slides-closing-text'}>
        <SiteLogo className={'slides-closing-brand'} />
        <h2 className={'slides-display'}>{`${REGION_NAME}のイベント情報は`}<br />{'ここに集まっています'}</h2>
        <p className={'slides-closing-url'}>{SITE_HOST}</p>
        {(NOTIFY_ORIGIN || ICAL_URL) && (
          <ul>
            {NOTIFY_ORIGIN && <li>{'新しいイベントをプッシュ通知で受け取れます'}</li>}
            {ICAL_URL && <li>{'カレンダーアプリで購読できます'}</li>}
          </ul>
        )}
      </div>
      {/* クリックでもサイトを開ける(新しいタブ。イベントの QR コードの枠と同じ) */}
      <a className={'slides-closing-qr'} href={`${SITE_URL}/`} target={'_blank'} rel={'noopener'} aria-label={'サイトを開く'}>
        <QRCodeSVG value={`${SITE_URL}/`} size={384} marginSize={2} fgColor={'#141826'} bgColor={'#f7f8f4'} title={`${SITE_HOST} の QR コード`} />
        <p>{'サイトを開く'}</p>
      </a>
    </div>
  );
}
