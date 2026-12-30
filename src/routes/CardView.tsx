import { useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Box,
  Button,
  Container,
  Flex,
  HStack,
  Heading,
  Link,
  Skeleton,
  Stack,
  Tag,
  Text,
  Wrap,
  WrapItem,
} from '@chakra-ui/react';
import { FiArrowRight, FiExternalLink } from 'react-icons/fi';
import { FaXTwitter } from 'react-icons/fa6';
import { SiFacebook, SiGithub } from 'react-icons/si';
import { SiteFooter, SiteHeader } from '../components/Site';
import { CommunityLogo } from '../components/CommunityLogo';
import { DayOfWeek } from '../components/DayOfWeek';
import { CalendarAddMenu } from '../components/EventDetailParts';
import { IntroCardAvatar } from '../components/IntroCardAvatar';
import { MarkButton } from '../components/MarkButton';
import { PageIntro } from '../components/PageLayout';
import '../style.css';
import { VOICE_HEADING_PROPS, VOICE_TEXT_PROPS } from '../voiceText';
import { fetchEvent, fetchGroups, fetchUpcomingEvents, GROUPS_SUMMARY_FIELDS } from '../utils/api';
import { buildEventPagePath } from '../utils/eventPage';
import { buildGroupPagePath } from '../utils/groupPage';
import { formatCardEventDate } from '../utils/introCard';
import { INTRO_CARD_PATH, isInPlaceWindow } from '../utils/introCardShare';
import {
  RECEIVED_CARDS_PATH,
  addReceivedCard,
  fetchIntroCardWithRetry,
  findReceivedCard,
  formatProfileLabel,
  formatReceivedAt,
  normalizeCardCode,
  pickNextGroupEvents,
  removeReceivedCard,
  setReceivedCardPlaceTitle,
  type ReceivedCard,
} from '../utils/introCardReceived';
import { markEvent, unmarkEvent } from '../utils/markedEvents';
import { getMarkedEventsSnapshot, subscribeMarkedEvents, updateMarkedEventsData } from '../utils/markedEventsStore';
import { CONTENT_MAX_W } from '../utils/layout';
import { useNoIndex } from '../utils/useNoIndex';
import { getProfileService, type ProfileService } from '../utils/profileService';
import { getReceivedAvatars } from '../utils/receivedAvatarStore';
import { REGION_NAME, SITE_NAME } from '../utils/site';
import type { ApiEvent, ApiGroup } from '../types/events';

const CARD_MAX_W = '30rem';

type ReadState =
  | { kind: 'loading' }
  // avatar: いま受け取った画像。前にもらったカードでは undefined(端末の IndexedDB から読む)
  | { kind: 'ready'; card: ReceivedCard; avatar?: string | null }
  | { kind: 'not-found' }
  | { kind: 'retryable'; isRateLimited: boolean };

type Details = {
  isLoading: boolean;
  events: ApiEvent[];
  place: ApiEvent | null;
  groups: ApiGroup[];
  nextEvents: ApiEvent[];
};

const wait = (ms: number) => new Promise<void>((resolve) => window.setTimeout(resolve, ms));

// 1件だけ引けなかった(中止で消えたなど)ときは、その会を出さずに続ける
async function fetchEventOrNull(uid: string): Promise<ApiEvent | null> {
  try {
    return (await fetchEvent(uid))?.event ?? null;
  } catch {
    return null;
  }
}

function useCardDetails(card: ReceivedCard | null, now: Date): Details {
  const [details, setDetails] = useState<Details>({ isLoading: true, events: [], place: null, groups: [], nextEvents: [] });
  useEffect(() => {
    if (!card) {
      return;
    }
    let cancelled = false;
    Promise.all([
      Promise.all(card.events.map(fetchEventOrNull)),
      card.place ? fetchEventOrNull(card.place) : Promise.resolve(null),
      fetchGroups(GROUPS_SUMMARY_FIELDS).catch(() => [] as ApiGroup[]),
      card.groups.length > 0 ? fetchUpcomingEvents().then((res) => res.events).catch(() => [] as ApiEvent[]) : Promise.resolve([] as ApiEvent[]),
    ]).then(([events, place, groups, upcoming]) => {
      if (cancelled) {
        return;
      }
      const shownPlace = place && isInPlaceWindow(place, now) ? place : null;
      setDetails({
        isLoading: false,
        events: events.filter((event): event is ApiEvent => event !== null),
        place,
        groups: card.groups.map((key) => groups.find((group) => group.key === key)).filter((group): group is ApiGroup => group !== undefined),
        nextEvents: pickNextGroupEvents(upcoming, card.groups, now, new Set(shownPlace ? [shownPlace.uid] : [])),
      });
    });
    return () => {
      cancelled = true;
    };
  }, [card, now]);
  return details;
}

// connpass はマークの素材が無いので、URL の文字(connpass.com/…)で分かる形のままにする
const SERVICE_MARKS: Partial<Record<ProfileService, { icon: ReactNode; label: string }>> = {
  github: { icon: <SiGithub />, label: 'GitHub' },
  x: { icon: <FaXTwitter />, label: 'X' },
  facebook: { icon: <SiFacebook />, label: 'Facebook' },
};

// プロフィールのリンクに添えるサービスのマーク。読み上げではサービスの名前
function ProfileServiceMark({ profileUrl }: { profileUrl: string }) {
  const service = getProfileService(profileUrl);
  const mark = service ? SERVICE_MARKS[service] : undefined;
  if (!mark) {
    return null;
  }
  const { icon, label } = mark;
  return (
    <Flex as={'span'} align={'center'} flexShrink={0} aria-label={label} role={'img'}>
      {icon}
    </Flex>
  );
}

function SectionTitle({ children }: { children: ReactNode }) {
  return <Heading as={'h2'} fontSize={'xs'} fontWeight={'bold'} color={'fg.muted'}>{children}</Heading>;
}

function EventDate({ startedAt }: { startedAt: string }) {
  const { date, dayOfWeek } = formatCardEventDate(startedAt);
  return (
    <Text as={'span'} fontSize={'sm'} flexShrink={0} w={'6.5rem'} whiteSpace={'nowrap'}>
      <Text as={'span'} fontWeight={'bold'}>{date}</Text>(<DayOfWeek dayOfWeek={dayOfWeek} />)
    </Text>
  );
}

function EventTitle({ event }: { event: ApiEvent }) {
  const path = buildEventPagePath(event.uid);
  const title = <Text as={'span'} fontSize={'sm'} fontWeight={'bold'} lineHeight={'short'}>{event.title}</Text>;
  return path ? <Link href={path} textDecoration={'none'} _hover={{ textDecoration: 'underline' }} color={'fg.default'}>{title}</Link> : title;
}

function EventMark({ event }: { event: ApiEvent }) {
  const markedEventsData = useSyncExternalStore(subscribeMarkedEvents, getMarkedEventsSnapshot);
  const isMarked = event.uid in markedEventsData.records;
  return (
    <MarkButton isMarked={isMarked}
                label={isMarked ? `${event.title} の☆を外す` : `${event.title} に☆を付ける`}
                size={'sm'}
                variant={'outline'}
                flexShrink={0}
                onToggle={() => updateMarkedEventsData((previous) => (isMarked ? unmarkEvent(previous, event.uid) : markEvent(previous, event.uid, new Date())))}
                />
  );
}

function Keywords({ event }: { event: ApiEvent }) {
  const keywords = (event.keywords ?? []).slice(0, 3);
  if (keywords.length === 0) {
    return null;
  }
  return (
    <Wrap spacing={'1'} mt={'1'}>
      {keywords.map((keyword) => (
        <WrapItem key={keyword}><Tag size={'sm'} variant={'subtle'} bg={'bg.muted'} color={'fg.secondary'} fontWeight={'normal'}>{keyword}</Tag></WrapItem>
      ))}
    </Wrap>
  );
}

// 前にもらったカードの画像は、IndexedDB から読む
function useReceivedAvatar(code: string, received: string | null | undefined): string | null {
  const [stored, setStored] = useState<string | null>(null);
  useEffect(() => {
    if (received !== undefined) {
      return;
    }
    let cancelled = false;
    getReceivedAvatars([code]).then((avatars) => {
      if (!cancelled) {
        setStored(avatars.get(code) ?? null);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [code, received]);
  return received !== undefined ? received : stored;
}

function ReadingView({ card, avatar: receivedAvatar, onRemove }: { card: ReceivedCard; avatar?: string | null; onRemove: () => void }) {
  const avatar = useReceivedAvatar(card.code, receivedAvatar);
  const [now] = useState(() => new Date());
  const details = useCardDetails(card, now);
  const livePlace = details.place && isInPlaceWindow(details.place, now) ? details.place : null;
  const receivedAt = formatReceivedAt(card.receivedAt);

  useEffect(() => {
    if (details.place) {
      setReceivedCardPlaceTitle(card.code, details.place.title);
    }
  }, [card.code, details.place]);

  return (
    <Stack spacing={'5'}>
      <Text fontSize={'sm'} {...VOICE_TEXT_PROPS} fontWeight={'medium'} color={'fg.secondary'} bg={'bg.tint'} borderRadius={'lg'} px={'3'} py={'2'}>
        {details.place ? `${receivedAt}、${details.place.title} の会場でもらいました` : `${receivedAt} にもらいました`}
      </Text>

      <Stack spacing={'5'} bg={'bg.surface'} borderRadius={'2xl'} boxShadow={'md'} p={{ base: '4', md: '5' }}>
        <Flex gap={'3'} align={'center'}>
          <IntroCardAvatar name={card.name ?? ''} imageSrc={avatar} />
          <Box minW={0}>
            {card.name && <Text fontSize={'xl'} fontWeight={'bold'} noOfLines={1}>{card.name}</Text>}
            {card.profileUrl && (
              <Link href={card.profileUrl} isExternal rel={'noopener noreferrer nofollow'} fontSize={'sm'} color={'fg.primary'} display={'inline-flex'} alignItems={'center'} gap={'1'} wordBreak={'break-all'}>
                <ProfileServiceMark profileUrl={card.profileUrl} />
                {formatProfileLabel(card.profileUrl)}<FiExternalLink aria-hidden />
              </Link>
            )}
          </Box>
        </Flex>

        {livePlace && (
          <Stack spacing={'2'}>
            <SectionTitle>この会に☆</SectionTitle>
            <Flex align={'center'} gap={'2'} p={'3'} borderRadius={'xl'} bg={'bg.yellowSubtle'}>
              <Box flex={'1'} minW={0}><EventTitle event={livePlace} /></Box>
              <EventMark event={livePlace} />
            </Flex>
          </Stack>
        )}

        {card.groups.length > 0 && (
          <Stack spacing={'2'}>
            <SectionTitle>よく行くコミュニティ</SectionTitle>
            {details.isLoading ? <Skeleton h={'8'} borderRadius={'full'} /> : (
              <Wrap spacing={'1.5'}>
                {details.groups.map((group) => (
                  <WrapItem key={group.key}>
                    <HStack as={'a'} href={buildGroupPagePath(group.key)} spacing={'1.5'} h={'8'} pl={'1'} pr={'3'} borderRadius={'full'} bg={'bg.muted'} textDecoration={'none'} _hover={{ bg: 'bg.surfaceActive' }}>
                      <CommunityLogo imageUrl={group.image_url} name={group.title} size={22} />
                      <Text fontSize={'sm'} fontWeight={'bold'} color={'fg.default'} noOfLines={1}>{group.title}</Text>
                    </HStack>
                  </WrapItem>
                ))}
              </Wrap>
            )}
          </Stack>
        )}

        {card.events.length > 0 && (
          <Stack spacing={'1'}>
            <SectionTitle>最近参加した会</SectionTitle>
            {details.isLoading ? <Skeleton h={'24'} /> : (
              <Box as={'ul'} listStyleType={'none'} m={'0'}>
                {details.events.map((event) => (
                  <Flex as={'li'} key={event.uid} gap={'2'} py={'2'} borderBottom={'1px solid'} borderColor={'border.subtle'}>
                    <EventDate startedAt={event.started_at} />
                    <Box flex={'1'} minW={0}>
                      <EventTitle event={event} />
                      <Keywords event={event} />
                    </Box>
                  </Flex>
                ))}
              </Box>
            )}
          </Stack>
        )}

        {details.nextEvents.length > 0 && (
          <Stack spacing={'1'}>
            <SectionTitle>次の会</SectionTitle>
            <Box as={'ul'} listStyleType={'none'} m={'0'}>
              {details.nextEvents.map((event) => (
                <Flex as={'li'} key={event.uid} gap={'2'} py={'2'} align={'center'} borderBottom={'1px solid'} borderColor={'border.subtle'}>
                  <EventDate startedAt={event.started_at} />
                  <Box flex={'1'} minW={0}>
                    <EventTitle event={event} />
                    <Box fontSize={'xs'}><CalendarAddMenu event={event} /></Box>
                  </Box>
                  <EventMark event={event} />
                </Flex>
              ))}
            </Box>
            <Text fontSize={'xs'} color={'fg.muted'} pt={'1'}>☆を付けると、このサイトでまとめて見られます</Text>
          </Stack>
        )}
      </Stack>

      <Stack spacing={'3'} align={'center'} textAlign={'center'} pt={'4'}>
        <Text fontSize={'sm'} {...VOICE_TEXT_PROPS} fontWeight={'medium'} color={'fg.secondary'}>
          {SITE_NAME} は、{REGION_NAME}の IT 勉強会・コミュニティのイベントをまとめたサイトです
        </Text>
        <Button as={'a'} href={INTRO_CARD_PATH} variant={'guide'} rightIcon={<FiArrowRight aria-hidden />}>自分のカードを作る</Button>
      </Stack>

      <Flex justify={'center'} gap={'4'} pt={'2'}>
        <Button as={'a'} href={RECEIVED_CARDS_PATH} variant={'link'} size={'sm'} color={'fg.primary'} fontWeight={'normal'}>もらったカード</Button>
        <Button variant={'link'} size={'sm'} color={'fg.error'} fontWeight={'normal'} onClick={onRemove}>消す</Button>
      </Flex>
    </Stack>
  );
}

function Unreadable({ children, action }: { children: string; action?: ReactNode }) {
  return (
    <Stack spacing={'5'} align={'center'} textAlign={'center'} py={'8'}>
      <Heading as={'h2'} fontSize={'lg'} {...VOICE_HEADING_PROPS} color={'fg.default'}>{children}</Heading>
      {action}
      <Flex gap={'4'}>
        <Button as={'a'} href={RECEIVED_CARDS_PATH} variant={'link'} size={'sm'} color={'fg.primary'} fontWeight={'normal'}>もらったカード</Button>
        <Button as={'a'} href={'/'} variant={'link'} size={'sm'} color={'fg.primary'} fontWeight={'normal'}>トップへ</Button>
      </Flex>
    </Stack>
  );
}

function CardView() {
  useNoIndex();
  document.title = `もらったカード - ${SITE_NAME}`;
  const params = useParams();
  const navigate = useNavigate();
  const code = useMemo(() => normalizeCardCode(params.code ?? ''), [params.code]);
  const [state, setState] = useState<ReadState>({ kind: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!code) {
      setState({ kind: 'not-found' });
      return;
    }
    // 前にもらったカードなら、サーバーに聞かずにそれを出す(期限が切れた後も開ける)
    const stored = findReceivedCard(code);
    if (stored) {
      setState({ kind: 'ready', card: stored });
      return;
    }
    let cancelled = false;
    setState({ kind: 'loading' });
    fetchIntroCardWithRetry(code, wait).then((result) => {
      if (cancelled) {
        return;
      }
      if (result.kind === 'found') {
        setState({ kind: 'ready', card: addReceivedCard(code, result.content, new Date()), avatar: result.content.avatar });
      } else {
        setState(result.kind === 'not-found' ? { kind: 'not-found' } : { kind: 'retryable', isRateLimited: result.isRateLimited });
      }
    });
    return () => {
      cancelled = true;
    };
  }, [code, attempt]);

  // 小文字で開かれたときは、URL を大文字にそろえる
  useEffect(() => {
    if (code && params.code !== code) {
      navigate(`${INTRO_CARD_PATH}/${code}`, { replace: true });
    }
  }, [code, params.code, navigate]);

  return (
    <Box bg={'bg.page'} minH={'100vh'} isolation={'isolate'} display={'flex'} flexDirection={'column'}>
      <SiteHeader contentMaxW={CONTENT_MAX_W} />
      <Container maxW={CARD_MAX_W} px={'4'} pt={{ base: '6', md: '10' }} pb={'12'} flex={'1'}>
        <PageIntro title={'自己紹介カード'} />
        <Box as={'main'} mt={'5'}>
          {state.kind === 'loading' && <Skeleton h={'28rem'} borderRadius={'2xl'} />}
          {state.kind === 'ready' && (
            <ReadingView card={state.card}
                         avatar={state.avatar}
                         onRemove={() => {
                           removeReceivedCard(state.card.code);
                           navigate(RECEIVED_CARDS_PATH);
                         }}
                         />
          )}
          {state.kind === 'not-found' && <Unreadable>このカードは読めなくなりました</Unreadable>}
          {state.kind === 'retryable' && (
            <Unreadable action={<Button variant={'primary'} onClick={() => setAttempt(attempt + 1)}>もう一度読む</Button>}>
              {state.isRateLimited ? '少し待ってから読んでください' : 'カードを読めませんでした'}
            </Unreadable>
          )}
        </Box>
      </Container>
      <SiteFooter />
    </Box>
  );
}

export default CardView;
