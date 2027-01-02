import { useSyncExternalStore } from 'react';
import type { MouseEventHandler, ReactNode } from 'react';
import {
  Badge,
  Box,
  Button,
  Flex,
  HStack,
  Heading,
  IconButton,
  Image,
  Link,
  Menu,
  MenuButton,
  MenuItem,
  MenuList,
  Stack,
  Text,
  Tooltip,
  useToast,
} from '@chakra-ui/react';
import type { IconType } from 'react-icons';
import { FaXTwitter } from 'react-icons/fa6';
import { PiMicrosoftOutlookLogoFill } from 'react-icons/pi';
import { SiApple, SiGoogle } from 'react-icons/si';
import { FiArchive, FiCalendar, FiExternalLink, FiGlobe, FiLink, FiMapPin, FiShare2, FiUser, FiUsers } from 'react-icons/fi';
import { PRESS_TRANSITION, REDUCED_MOTION } from '../utils/animations';
import { getEventSummary, subscribeEventSummaries, updateEventSummary } from '../utils/eventSummaryStore';
import { copyEventLink } from '../utils/copyEventLink';
import { buildGoogleCalendarUrl, buildOutlookCalendarUrl } from '../utils/eventCalendar';
import { buildEventCalendarPath } from '../utils/eventPage';
import type { ApiEvent } from '../types/events';
import { formatEventPeriodLines, formatEventSeats, getEventCtaLabel, getEventStatusText, isConnpassUrl } from '../utils/eventDetail';
import { buildGroupPagePath } from '../utils/groupPage';
import { CommunityLogo } from './CommunityLogo';
import connpassLogo from '../assets/images/connpass_logo.png';
import { buildEventShareUrl, buildXShareUrl, isNativeShareSupported, shareEventViaNativeShare, toEventShareContext } from '../utils/share';
import { MarkButton } from './MarkButton';
import { EventDescriptionExcerpt } from './EventDescriptionExcerpt';
import { EventDescriptionSummary, SummaryIcon } from './EventDescriptionSummary';
import { useEventSummarizerSupport } from './useEventSummarizerSupport';
import type { EventCardData } from './useEventBodyData';
import { VOICE_HEADING_PROPS } from '../voiceText';
import { metricLinkProps, sendSurfaceMetric } from '../utils/metrics';

// 一覧から開く詳細パネルと、共有リンクで開くイベントのページで、共通して使う部品。

function InfoRow({ icon, children, action }: { icon: IconType; children: ReactNode; action?: ReactNode }) {
  return (
    <HStack align={'flex-start'} spacing={'3'}>
      <Box as={icon} boxSize={'4'} mt={'1'} flexShrink={0} color={'fg.muted'} aria-hidden />
      <Box flex={'1'} minW={0} overflowWrap={'anywhere'}>{children}</Box>
      {action}
    </HStack>
  );
}

function ActionLink({ href, isExternal = false, onClick, children }: { href: string; isExternal?: boolean; onClick?: MouseEventHandler<HTMLAnchorElement>; children: ReactNode }) {
  return (
    <Link href={href}
          isExternal={isExternal}
          onClick={onClick}
          flexShrink={0}
          fontSize={'sm'}
          lineHeight={'6'}
          color={'fg.primary'}
          textDecoration={'none'}
          _hover={{ textDecoration: 'underline' }}
          // 見た目の行の高さは変えずに、指で押せる範囲だけを 44px に広げる
          position={'relative'}
          _before={{ content: '""', position: 'absolute', insetY: '-10px', insetX: '-8px' }}
          >
      {children}
    </Link>
  );
}

function SubLink({ href, icon, children }: { href: string; icon: IconType; children: ReactNode }) {
  return (
    <Link href={href}
          isExternal
          display={'flex'}
          alignItems={'center'}
          gap={'3'}
          minH={'2.75rem'}
          fontSize={'sm'}
          color={'fg.secondary'}
          textDecoration={'none'}
          _hover={{ textDecoration: 'underline' }}
          >
      <Box as={icon} boxSize={'4'} color={'fg.muted'} aria-hidden />
      <Box as={'span'} flex={'1'}>{children}</Box>
      <Box as={FiExternalLink} color={'fg.muted'} aria-hidden />
    </Link>
  );
}

// 開催まで・終了・中止を、一覧のカードの「明日」と同じ丸いバッジで出す。
// 近い日は強い色、中止は赤みの地、それ以外(終了・まだ先)は灰色の地にする
export function EventStatusBadge({ d }: { d: EventCardData }) {
  const isSoon = !d.is_closed && (d.is_ongoing || d.is_today || d.days_until === 1);
  const colors = d.is_cancelled
    ? { bg: 'bg.impactMuted', color: 'fg.impactStrong' }
    : isSoon
      ? { bg: 'impact.700', color: 'white' }
      : { bg: 'bg.muted', color: 'fg.secondary' };
  return (
    <Badge borderRadius={'full'} px={'2.5'} py={'0.5'} fontSize={'xs'} fontWeight={'bold'} textTransform={'none'} {...colors}>
      {getEventStatusText(d)}
    </Badge>
  );
}

// 自分向けかの手がかり(初心者歓迎・オンラインなど)。押せないので枠線を付けず淡い地にする
export function EventKeywords({ d }: { d: EventCardData }) {
  if (d.keywords.length === 0) {
    return null;
  }
  return (
    <Flex as={'ul'} wrap={'wrap'} gap={'1.5'} listStyleType={'none'} aria-label={'キーワード'}>
      {d.keywords.map((keyword) => (
        <Box as={'li'} key={keyword}
             px={'2.5'}
             py={'0.5'}
             borderRadius={'full'}
             bg={'bg.tint'}
             fontSize={'xs'}
             lineHeight={'5'}
             color={'fg.secondary'}
             >
          {keyword}
        </Box>
      ))}
    </Flex>
  );
}

export function EventShareAction({ d }: { d: EventCardData }) {
  const toast = useToast();
  const buttonProps = { 'aria-label': 'シェア', icon: <FiShare2 />, variant: 'ghost', color: 'fg.muted', fontSize: 'lg' };

  // スマホでは端末の共有画面を直接出す。そこから X もリンクのコピーも選べる。
  if (!d.isDesktopScreenSize && isNativeShareSupported()) {
    return <IconButton {...buttonProps} onClick={(e) => { sendSurfaceMetric('share', e.currentTarget, 'native'); void shareEventViaNativeShare(d.event, toast); }} />;
  }
  return (
    <Menu placement={'bottom-end'} isLazy>
      <MenuButton as={IconButton} {...buttonProps} />
      <MenuList fontSize={'sm'} zIndex={'popover'}>
        <MenuItem icon={<FaXTwitter />} onClick={(e) => { sendSurfaceMetric('share', e.currentTarget, 'x'); window.open(buildXShareUrl(toEventShareContext(d.event))); }}>
          X(Twitter)でシェア
        </MenuItem>
        <MenuItem icon={<FiLink />} onClick={(e) => { sendSurfaceMetric('share', e.currentTarget, 'copy'); void copyEventLink(buildEventShareUrl(d.event.uid), toast); }}>
          リンクをコピー
        </MenuItem>
      </MenuList>
    </Menu>
  );
}

// 日時の行の右に置く。開催済み・中止のものには出さない。
// .ics はイベントのページと同じURLの形で作るので、ページのないイベントでは Google と Outlook だけになる
function CalendarAddAction({ d }: { d: EventCardData }) {
  if (d.is_closed) {
    return null;
  }
  return <CalendarAddMenu event={d.event} />;
}

// 「カレンダーに登録」のメニュー。自己紹介カードの「次の会」でも使う
export function CalendarAddMenu({ event }: { event: ApiEvent }) {
  const googleUrl = buildGoogleCalendarUrl(event);
  const outlookUrl = buildOutlookCalendarUrl(event);
  const icsPath = buildEventCalendarPath(event.uid);
  if (!googleUrl || !outlookUrl) {
    return null;
  }
  return (
    <Menu placement={'bottom-end'} isLazy>
      <MenuButton flexShrink={0}
                  fontSize={'sm'}
                  lineHeight={'6'}
                  fontWeight={'normal'}
                  color={'fg.primary'}
                  _hover={{ textDecoration: 'underline' }}
                  // 見た目の行の高さは変えずに、指で押せる範囲だけを 44px に広げる
                  position={'relative'}
                  _before={{ content: '""', position: 'absolute', insetY: '-10px', insetX: '-8px' }}
                  >
        カレンダーに登録
      </MenuButton>
      <MenuList fontSize={'sm'} zIndex={'popover'}>
        <MenuItem as={'a'} href={googleUrl} target={'_blank'} rel={'noopener'} icon={<SiGoogle color={'#4285F4'} />}>
          Google カレンダー
        </MenuItem>
        <MenuItem as={'a'} href={outlookUrl} target={'_blank'} rel={'noopener'} icon={<PiMicrosoftOutlookLogoFill color={'#0078D4'} />}>
          Outlook
        </MenuItem>
        {icsPath && (
          <MenuItem as={'a'} href={icsPath} icon={<SiApple />}>
            Apple カレンダー・その他(.ics)
          </MenuItem>
        )}
      </MenuList>
    </Menu>
  );
}

function CommunityRow({ d }: { d: EventCardData }) {
  const action = d.has_group_page
    ? <ActionLink href={buildGroupPagePath(d.group_key!)}>コミュニティを見る</ActionLink>
    : undefined;

  // 頭文字の枠は、このサイトに登録しているコミュニティだけ(カードと同じ決まり)
  if (!d.group_image_url && !(d.has_group_page && d.group_name)) {
    return <InfoRow icon={FiUsers} action={action}>{d.group_name}</InfoRow>;
  }
  return (
    // ロゴはアイコンより大きいぶん左右にはみ出させ、文字の左端をほかの行とそろえる。
    // ロゴが無い登録コミュニティは、ほかの場所と同じく頭文字の枠にする
    <HStack spacing={'2'}>
      <CommunityLogo imageUrl={d.group_image_url} name={d.group_name ?? ''} size={24} ml={'-1'} linkTo={d.has_group_page ? buildGroupPagePath(d.group_key!) : undefined} />
      <Box flex={'1'} minW={0}>{d.group_name}</Box>
      {action}
    </HStack>
  );
}

// 日時・会場・コミュニティ・人数
export function EventDetailInfo({ d }: { d: EventCardData }) {
  const seats = formatEventSeats(d.event, d.is_closed);
  const [periodFirstLine, periodSecondLine] = formatEventPeriodLines(d.start_date, d.end_date);

  return (
    <Stack spacing={'3'} fontSize={'15px'} color={'fg.default'}>
      <InfoRow icon={FiCalendar} action={<CalendarAddAction d={d} />}>
        {/* 会場の名前と住所と同じ組み方にして、大きさ・色・行間をそろえる。
            いちばん知りたい日付だけ太くし、右のリンクより先に目に入るようにする */}
        <Text fontWeight={'semibold'}>{periodFirstLine}</Text>
        <Text fontSize={'sm'} color={'fg.muted'}>{periodSecondLine}</Text>
      </InfoRow>
      {d.venueText && (
        <InfoRow icon={d.isOnline ? FiGlobe : FiMapPin}
                 action={!d.isOnline && <ActionLink href={d.event_map_url} isExternal onClick={(e) => sendSurfaceMetric('map', e.currentTarget)}>地図で見る</ActionLink>}
                 >
          {d.venueText}
          {d.venueAddress && <Text fontSize={'sm'} color={'fg.muted'}>{d.venueAddress}</Text>}
        </InfoRow>
      )}
      {d.group_name && <CommunityRow d={d} />}
      {seats && <InfoRow icon={FiUser}>{seats}</InfoRow>}
    </Stack>
  );
}

export function EventDetailAbout({ d, headingAs }: { d: EventCardData; headingAs: 'h2' | 'h3' }) {
  const canSummarize = useEventSummarizerSupport(d.enableSummarizer);
  const isSummaryOpen = useSyncExternalStore(subscribeEventSummaries, () => getEventSummary(d.event.uid).isOpen);
  const setIsSummaryOpen = (isOpen: boolean) => updateEventSummary(d.event.uid, { isOpen });

  return (
    <>
      <Flex align={'center'} justify={'space-between'} mb={'2'} minH={'8'}>
        <Heading as={headingAs} fontSize={'md'} {...VOICE_HEADING_PROPS} color={'fg.default'}>イベントについて</Heading>
        {canSummarize && !isSummaryOpen && (
          <Button size={'sm'} variant={'outline'} fontWeight={'normal'} leftIcon={<SummaryIcon />} onClick={(e) => { sendSurfaceMetric('summary', e.currentTarget); setIsSummaryOpen(true); }}>
            AIで要約
          </Button>
        )}
      </Flex>
      {canSummarize && (
        <Box mb={isSummaryOpen ? '4' : '0'}>
          <EventDescriptionSummary eventUid={d.event.uid}
                                   eventTitle={d.title}
                                   eventUrl={d.event_url}
                                   descriptionYear={d.summaryDescriptionYear}
                                   isOpen={isSummaryOpen}
                                   onClose={() => setIsSummaryOpen(false)}
                                   />
        </Box>
      )}
      <EventDescriptionExcerpt eventUid={d.event.uid}
                               eventUrl={d.event_url}
                               descriptionYear={d.summaryDescriptionYear}
                               description={d.event.description}
                               shownTexts={[d.title, d.sub_title ?? '']}
                               />
    </>
  );
}

export function EventDetailLinks({ d }: { d: EventCardData }) {
  return (
    <>
      <SubLink href={d.event_x_search_url} icon={FaXTwitter}>{d.x_search_label}</SubLink>
      {d.is_archive_event && d.archive_url && <SubLink href={d.archive_url} icon={FiArchive}>アーカイブ元を開く</SubLink>}
    </>
  );
}

// このイベントの一次情報がどこにあるかを、公式のロゴで示す。
// ロゴは強く目立ち、ボタンの中央と見比べるとずれて見えるため、区切り線で申し込みとは別の段に分ける。
// ロゴはリサイズ以外の加工を控えるよう案内されているので、ダークでは色を変えず明るい台紙にのせる
// (https://help.connpass.com/faq/others.html)
function ConnpassSource({ href, isOnTint }: { href: string; isOnTint: boolean }) {
  return (
    <Flex align={'center'}
          justify={'center'}
          gap={'2'}
          mt={'3'}
          pt={'2.5'}
          borderTop={'1px solid'}
          // 淡い地の上では、ふつうの区切り線は溶けて見えない
          borderColor={isOnTint ? 'border.strong' : 'border.default'}
          fontSize={'xs'}
          color={'fg.muted'}
          >
      情報元:
      <Link href={href}
            isExternal
            {...metricLinkProps('source')}
            display={'inline-flex'}
            borderRadius={'md'}
            bg={'bg.logoStage'}
            _dark={{ px: '2', py: '1' }}
            // 見た目の大きさは変えずに、指で押せる範囲だけを 44px に広げる
            position={'relative'}
            _before={{ content: '""', position: 'absolute', insetY: '-15px', insetX: '-8px' }}
            >
        <Image src={connpassLogo} alt={'connpass'} htmlWidth={755} htmlHeight={128} h={'14px'} w={'auto'} />
      </Link>
    </Flex>
  );
}

// 主催者のページへのボタンと、星。connpass のイベントには情報元も添える。
// isOnTint: 淡い地(bg.tint)の囲みの中に置くとき
export function EventDetailActions({ d, isOnTint = false }: { d: EventCardData; isOnTint?: boolean }) {

  return (
    <>
      <HStack spacing={'2.5'} justify={'flex-end'}>
        {d.event_url && (
          <Button as={'a'}
                  href={d.event_url}
                  {...metricLinkProps('button')}
                  target={'_blank'}
                  rel={'noopener'}
                  flex={'1'}
                  h={'12'}
                  variant={'primary'}
                  textDecoration={'none'}
                  _active={{ transform: 'scale(0.97)' }}
                  transition={`${PRESS_TRANSITION}, background-color 150ms ease-out`}
                  sx={{ [REDUCED_MOTION]: { '&:active': { transform: 'none' } } }}
                  rightIcon={<FiExternalLink />}
                  >
            {getEventCtaLabel(d.is_closed)}
          </Button>
        )}
        {/* カードの星と同じく、PC ではマウスを乗せると「星を付ける」「星を外す」と出す */}
        <Tooltip label={d.attendanceMarkLabel} hasArrow fontSize={'xs'} isDisabled={!d.isDesktopScreenSize}>
          <MarkButton isMarked={d.isMarked}
                      boxSize={'12'}
                      variant={'outline'}
                      onToggle={d.toggleAttendanceMark}
                      />
        </Tooltip>
      </HStack>
      {d.event_url && isConnpassUrl(d.event_url) && <ConnpassSource href={d.event_url} isOnTint={isOnTint} />}
    </>
  );
}
