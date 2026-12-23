import { useState } from 'react';
import {
  AspectRatio,
  Badge,
  Box,
  Grid,
  HStack,
  Heading,
  IconButton,
  Image,
  LinkBox,
  LinkOverlay,
  Menu,
  MenuButton,
  MenuDivider,
  MenuItem,
  MenuList,
  Portal,
  Popover,
  PopoverAnchor,
  PopoverArrow,
  PopoverBody,
  PopoverContent,
  Skeleton,
  Stack,
  type StackProps,
  Tag,
  Text,
  Tooltip,
  useToast,
} from '@chakra-ui/react';
import { FaXTwitter } from 'react-icons/fa6';
import { FiArchive, FiExternalLink, FiGlobe, FiLink, FiMap, FiMapPin, FiMoreHorizontal, FiUsers } from 'react-icons/fi';
import { People, Star, StarFill } from '@chakra-icons/bootstrap';
import { formatEventDateKey, getEventAnchorId } from '../utils/eventAnchors';
import { getEventArea, getEventLocality, getOutsidePrefecture } from '../utils/eventAreas';
import { buildGroupPagePath } from '../utils/groupPage';
import { buildEventShareUrl, buildXShareUrl, toEventShareContext } from '../utils/share';
import { EventDescriptionSummary, SummaryIcon } from './EventDescriptionSummary';
import { useLogoBackground } from '../utils/logoBackground';
import { useEventSummarizerSupport } from './useEventSummarizerSupport';
import { EventActionsDrawer } from './EventActionsDrawer';
import { ShareButton, XShareButton } from './ShareButtons';
import { ongoingDotPulse } from '../utils/animations';
import { copyEventLink } from '../utils/copyEventLink';
import { useEventBodyData, type EventBodyProps } from './useEventBodyData';

const VISIBLE_KEYWORD_COUNT = 3;
const SOON_DAYS = 14;
// 開催中のカードは枠を2px に見せる。border を太くすると中身がずれるため、影で1px 足す。
// 外側に足すと、同じ幅の固定見出し(SectionToolbar)の両脇からはみ出して見えるため、内側に描く。
const ONGOING_RING_SHADOW = 'inset 0 0 0 1px var(--chakra-colors-impact-500)';

// タブレット(PC の表示でタッチ操作)の長押しで、リンクのプレビュー・文字の選択・
// ドラッグが始まらないようにする。マウスで使う PC には影響させない。
const TOUCH_LONG_PRESS_STYLES = {
  '@media (hover: none) and (pointer: coarse)': {
    userSelect: 'none',
    WebkitTouchCallout: 'none',
    '& a': { WebkitUserDrag: 'none' },
    // ロゴは別のリンクで、カードの長押しの対象外なので、ブラウザの動きを残す
    '& a[data-group-logo]': { WebkitTouchCallout: 'default', WebkitUserDrag: 'auto' },
    // AI要約もカードの長押しの対象外。文章を選択してコピーできるようにする
    '& [data-event-summary]': { userSelect: 'text', WebkitTouchCallout: 'default' },
    '& [data-event-summary] a': { WebkitUserDrag: 'auto' },
  },
};

type DayLabel = { text: string; emphasis: boolean };

function getDayLabel(d: EventCardData): DayLabel | null {
  if (d.has_ended) {
    return null;
  }
  if (d.is_ongoing) {
    return { text: '開催中', emphasis: true };
  }
  if (d.is_today) {
    return { text: '本日開催', emphasis: true };
  }
  if (d.days_until === 1) {
    return { text: '明日', emphasis: true };
  }
  if (d.days_until > 1 && d.days_until <= SOON_DAYS) {
    return { text: `あと${d.days_until}日`, emphasis: false };
  }
  return null;
}

// 360px 未満ではタイトルの列が細くなりすぎるため、タイトルを写真の下に置く。
const NARROW_SCREEN_MEDIA = '@media screen and (max-width: 359px)';

function getLayout(hasImage: boolean) {
  // スマホではタイトルを写真の左(日付の下)まで上げ、写真の横に空きが
  // 出ないようにする。PC は本文(body)を1つの領域として扱う。
  return hasImage
    ? {
        areas: { base: `"date thumb" "title thumb" "meta meta" "foot foot"`, md: `"date body thumb" "date foot foot"` },
        columns: { base: 'minmax(0, 1fr) 6rem', md: '5.5rem minmax(0, 1fr) 12.5rem' },
      }
    : {
        areas: { base: `"date logo" "title title" "meta meta" "foot foot"`, md: `"date body logo" "date foot foot"` },
        columns: { base: 'minmax(0, 1fr) 2.75rem', md: '5.5rem minmax(0, 1fr) 3rem' },
      };
}

function GroupLogo({ d, boxSize }: { d: EventCardData; boxSize: object | string }) {
  // ロゴの外周の色で枠を塗り伸ばし、正方形でないロゴでも枠いっぱいに見せる
  const logoBackground = useLogoBackground(d.group_image_url);
  if (!d.group_image_url) {
    return null;
  }
  const logo = (
    <Box boxSize={boxSize}
         bg={logoBackground}
         border={'1px solid'}
         borderColor={'border.default'}
         borderRadius={'lg'}
         overflow={'hidden'}
         p={'0.5'}
         >
      <Image src={d.group_image_url} alt={''} w={'100%'} h={'100%'} fit={'contain'} />
    </Box>
  );
  const label = `${d.group_name ?? 'コミュニティ'}のページを見る`;

  if (d.has_group_page) {
    return (
      <Tooltip label={d.group_name} hasArrow fontSize={'xs'} isDisabled={!d.isDesktopScreenSize}>
        <Box as={'a'}
             href={buildGroupPagePath(d.group_key!)}
             aria-label={label}
             data-group-logo
             display={'block'}
             position={'relative'}
             zIndex={1}
             _hover={{ opacity: 0.8 }}
             onTouchStart={d.handleGroupLogoTouch}
             onTouchMove={d.handleGroupLogoTouch}
             onTouchEnd={d.handleGroupLogoTouch}
             >
          {logo}
        </Box>
      </Tooltip>
    );
  }
  return logo;
}

type EventCardData = ReturnType<typeof useEventBodyData>;

function getPlace(d: EventCardData) {
  const isOnline = getEventArea(d.event) === 'online';
  // 県外で会場名がないときは住所をそのまま出す。住所に都道府県名が入っている
  // ので、前に添えると「東京都 · 東京都…」と重なってしまう。
  const isAddressOnlyOutside = !d.event.place && getOutsidePrefecture(d.event) !== null;
  const locality = isAddressOnlyOutside ? null : getEventLocality(d.event);
  const placeText = isOnline
    ? (d.event.place || 'オンライン')
    : [locality, d.event.place || d.event.address].filter(Boolean).join(' · ');
  return { isOnline, placeText };
}

type EventListItemProps = EventBodyProps & {
  // コミュニティ名を場所の後ろに出すか。1つのコミュニティのページでは
  // どれも同じ名前になるため出さない。
  showGroupName?: boolean;
};

// 場所とコミュニティ名。カードと1行表示で共通にする。
// カード(isStacked)では2行に分け、それぞれ行の幅いっぱいまで使う。1行表示では
// 横に並べ、コミュニティ名は行の半分までにとどめて、場所との間を広めに空ける。
// どちらも長いときは1行で省略する。省略は文字単位で行う(isTruncated)。
// noOfLines だと英語の会場名が単語の切れ目で次の行へ送られ、1行目の末尾に
// 単語1つぶんの空白が残ってしまう。
// コミュニティ名は「·」ではなく人のアイコンで始める。場所の中でも「甲府市 · 会場」と
// 「·」を使うため、「·」でつなぐと会場名の続きに見えてしまう。アイコンは絞り込みの
// 「エリア」「コミュニティ」と同じもの。
// 色は場所と同じ(fg.muted)にする。一段薄い fg.subtle は白地で 4.5:1 に届かず、
// 行とアイコンで分かれているので、濃さで区別する必要もない。
function PlaceLine({ d, showGroupName, groupNameDisplay, isStacked = false, ...rest }: {
  d: EventCardData;
  showGroupName: boolean;
  groupNameDisplay?: StackProps['display'];
  isStacked?: boolean;
} & StackProps) {
  const { isOnline, placeText } = getPlace(d);
  const groupName = showGroupName ? d.group_name : null;
  if (!placeText && !groupName) {
    return null;
  }
  return (
    <Stack direction={isStacked ? 'column' : 'row'}
           spacing={isStacked ? '1' : '3'}
           align={isStacked ? 'stretch' : 'center'}
           color={'fg.muted'}
           minW={0}
           {...rest}
           >
      {placeText && (
        <HStack spacing={'1.5'} minW={0}>
          <Box as={isOnline ? FiGlobe : FiMapPin} flexShrink={0} aria-hidden />
          <Text isTruncated minW={0}>{placeText}</Text>
        </HStack>
      )}
      {groupName && (
        // display の切り替えは外側の箱で行う。中の HStack に display を渡すと、
        // 横並び(flex)の指定が上書きされてしまう。
        <Box display={groupNameDisplay} minW={0} maxW={isStacked ? undefined : '50%'} flexShrink={0}>
          <HStack spacing={'1.5'} minW={0}>
            <Box as={FiUsers} flexShrink={0} aria-hidden />
            <Text isTruncated minW={0}>{groupName}</Text>
          </HStack>
        </Box>
      )}
    </Stack>
  );
}

// onSummarize は要約が使える環境のときだけ渡され、メニューに項目が出る。
function CardActions({ d, isOnline, onSummarize, ...rest }: { d: EventCardData; isOnline: boolean; onSummarize?: () => void } & StackProps) {
  const toast = useToast();
  return (
    <HStack spacing={'0'} position={'relative'} zIndex={1} flexShrink={0} {...rest}>
      <Popover isOpen={d.isMarkPopoverOpen} onClose={d.onMarkPopoverClose} placement={'top-end'} isLazy>
        <Tooltip label={d.attendanceMarkLabel} hasArrow fontSize={'xs'} shouldWrapChildren isDisabled={!d.isDesktopScreenSize}>
          <PopoverAnchor>
            <IconButton aria-label={d.attendanceMarkLabel}
                        aria-pressed={d.isMarked}
                        icon={d.isMarked ? <StarFill /> : <Star />}
                        size={'sm'}
                        variant={d.isMarked ? 'solid' : 'ghost'}
                        colorScheme={d.isMarked ? 'yellow' : 'gray'}
                        color={d.isMarked ? undefined : 'fg.muted'}
                        onClick={d.handleCardMarkClick}
                        onTouchStart={d.handleMarkButtonTouch}
                        onTouchMove={d.handleMarkButtonTouch}
                        onTouchEnd={d.handleMarkButtonTouch}
                        />
          </PopoverAnchor>
        </Tooltip>
        {/* カードの中に置くと、親の重なり順(zIndex 1)と一覧の枠(overflow: hidden)に
            閉じ込められ、次のカードに隠れたり枠の外で切れたりするため、body 直下に出す。 */}
        <Portal>
          <PopoverContent w={'auto'}>
            <PopoverArrow />
            <PopoverBody>
              <Stack spacing={'2'}>
                <Stack spacing={'0'}>
                  <Text fontSize={'sm'} fontWeight={'bold'}>{d.attendanceMarkConfirmationText}</Text>
                  <Text fontSize={'xs'} color={'fg.subtle'}>{d.attendanceInviteSubtext}</Text>
                </Stack>
                <XShareButton event={d.event} />
                <ShareButton event={d.event} label={d.nativeShareLabel} />
              </Stack>
            </PopoverBody>
          </PopoverContent>
        </Portal>
      </Popover>
      {d.isDesktopScreenSize ? (
        <Menu placement={'bottom-end'} isLazy isOpen={d.isMenuOpen} onOpen={d.onMenuOpen} onClose={d.onMenuClose}>
          <MenuButton as={IconButton}
                      aria-label={'イベントのメニュー'}
                      icon={<FiMoreHorizontal />}
                      size={'sm'}
                      variant={'ghost'}
                      color={'fg.muted'}
                      />
          {/* 後ろに並ぶカードのボタン類(zIndex 1)に隠れないよう、body 直下に出す。 */}
          <Portal>
          <MenuList fontSize={'sm'} zIndex={'popover'}>
            {d.event_url && (
              <MenuItem icon={<FiExternalLink />} onClick={() => window.open(d.event_url)}>
                情報提供元のページを開く
              </MenuItem>
            )}
            {onSummarize && (
              <MenuItem icon={<SummaryIcon />} onClick={onSummarize}>
                どんなイベント？（AIで要約）
              </MenuItem>
            )}
            {d.has_group_page && (
              <MenuItem icon={<People />} onClick={() => window.open(buildGroupPagePath(d.group_key!), '_self')}>
                コミュニティページを見る
              </MenuItem>
            )}
            {d.address_array.length > 0 && !isOnline && (
              <MenuItem icon={<FiMap />} onClick={() => window.open(d.event_map_url)}>
                地図で見る
              </MenuItem>
            )}
            <MenuItem icon={<FaXTwitter />} onClick={() => window.open(d.event_x_search_url)}>
              {d.x_search_label}
            </MenuItem>
            {d.is_archive_event && d.archive_url && (
              <MenuItem icon={<FiArchive />} onClick={() => window.open(d.archive_url!)}>
                アーカイブ元を開く
              </MenuItem>
            )}
            <MenuDivider />
            <MenuItem icon={<FaXTwitter />} onClick={() => window.open(buildXShareUrl(toEventShareContext(d.event)))}>
              X(Twitter)でシェア
            </MenuItem>
            <MenuItem icon={<FiLink />} onClick={() => copyEventLink(buildEventShareUrl(d.event.uid), toast)}>
              リンクをコピー
            </MenuItem>
          </MenuList>
          </Portal>
        </Menu>
      ) : (
        <IconButton aria-label={'イベントのメニュー'}
                    icon={<FiMoreHorizontal />}
                    size={'sm'}
                    variant={'ghost'}
                    color={'fg.muted'}
                    onClick={d.handleMenuButtonClick}
                    onTouchStart={d.handleMenuButtonTouch}
                    onTouchMove={d.handleMenuButtonTouch}
                    onTouchEnd={d.handleMenuButtonTouch}
                    />
      )}
    </HStack>
  );
}

function CardDrawer({ d }: { d: EventCardData }) {
  return (
    <EventActionsDrawer event={d.event}
                        isOpen={d.isOpen}
                        onClose={d.onClose}
                        resetState={d.resetState}
                        isMarked={d.isMarked}
                        attendanceMarkLabel={d.attendanceMarkLabel}
                        onMarkClick={d.handleDrawerMarkClick}
                        nativeShareLabel={d.nativeShareLabel}
                        hasGroupPage={d.has_group_page}
                        hasAddress={d.address_array.length > 0}
                        eventMapUrl={d.event_map_url}
                        eventXSearchUrl={d.event_x_search_url}
                        xSearchLabel={d.x_search_label}
                        isArchiveEvent={d.is_archive_event}
                        />
  );
}

export function EventListCard({ showGroupName = true, ...data }: EventListItemProps) {
  const d = useEventBodyData(data);
  const [isImageFailed, setIsImageFailed] = useState(false);
  const [isKeywordsExpanded, setIsKeywordsExpanded] = useState(false);
  const canSummarize = useEventSummarizerSupport(d.enableSummarizer);
  const [isSummaryOpen, setIsSummaryOpen] = useState(false);

  const imageUrl = !isImageFailed ? d.event.image_url : null;
  const hasImage = Boolean(imageUrl);
  const layout = getLayout(hasImage);
  const dayLabel = getDayLabel(d);
  const { isOnline } = getPlace(d);
  const visibleKeywords = isKeywordsExpanded ? d.keywords : d.keywords.slice(0, VISIBLE_KEYWORD_COUNT);
  const hiddenKeywordCount = d.keywords.length - visibleKeywords.length;

  return (
    <>
      <LinkBox as={'article'}
               ref={d.cardRef}
               id={d.anchorId}
               role={'group'}
               data-event-card
               data-event-date={formatEventDateKey(d.start_date).replace(/-/g, '')}
               className={d.isHighlighted ? 'event-card-highlight' : undefined}
               scrollMarginTop={{ base: '4.5rem', md: '5.5rem' }}
               display={'grid'}
               gridTemplateAreas={layout.areas}
               gridTemplateColumns={layout.columns}
               sx={{
                 ...(d.isDesktopScreenSize && TOUCH_LONG_PRESS_STYLES),
                 [NARROW_SCREEN_MEDIA]: {
                   gridTemplateAreas: hasImage
                     ? `"date thumb" "title title" "meta meta" "foot foot"`
                     : `"date logo" "title title" "meta meta" "foot foot"`,
                 },
               }}
               columnGap={{ base: '3', md: '4' }}
               bg={d.is_ongoing ? 'bg.impactSubtle' : 'bg.surface'}
               border={'1px solid'}
               borderColor={d.is_ongoing ? 'impact.500' : 'border.default'}
               borderRadius={'xl'}
               boxShadow={d.is_ongoing ? ONGOING_RING_SHADOW : 'xs'}
               p={{ base: '4', md: '5' }}
               transition={'box-shadow 150ms ease-out, border-color 150ms ease-out'}
               _hover={{
                 md: d.is_ongoing
                   ? { boxShadow: `${ONGOING_RING_SHADOW}, var(--chakra-shadows-md)` }
                   : { boxShadow: 'md', borderColor: 'border.strong' },
               }}
               onTouchStart={d.handleTouchStart}
               onTouchMove={d.handleTouchMove}
               onTouchEnd={d.handleTouchEnd}
               {...(d.isDesktopScreenSize && {
                 onTouchCancel: d.resetState,
                 onContextMenu: d.handleContextMenu,
               })}
               {...(!d.isDesktopScreenSize && {
                 userSelect: 'none',
                 _active: { bg: d.is_ongoing ? 'bg.impactSubtleHover' : 'bg.subtle' },
               })}
               >
        <Box id={getEventAnchorId(d.event.uid)}
             position={'absolute'}
             top={'0'} left={'0'}
             w={'0'} h={'0'}
             overflow={'hidden'}
             scrollMarginTop={{ base: '4.5rem', md: '5.5rem' }}
             aria-hidden
             />

        <Stack gridArea={'date'}
               direction={{ base: 'row', md: 'column' }}
               spacing={{ base: '1.5', md: '1' }}
               align={{ base: 'baseline', md: 'flex-start' }}
               wrap={'wrap'}
               mb={{ base: '1.5', md: '0' }}
               color={'fg.default'}
               sx={{ fontVariantNumeric: 'tabular-nums' }}
               >
          {d.now_year !== d.start_year && (
            <Text fontSize={'xs'} color={'fg.muted'}>{d.start_year}年</Text>
          )}
          <Text fontSize={{ base: '2xl', md: '3xl' }} fontWeight={'bold'} lineHeight={'1'} letterSpacing={'tight'}>
            {d.start_month}
            <Text as={'span'} fontWeight={'normal'} color={'fg.faint'} mx={'0.5'}>/</Text>
            {d.start_day}
          </Text>
          <Text fontSize={'sm'} color={'fg.muted'}>{d.start_dow} {d.start_time}〜</Text>
          {dayLabel && (
            <Badge borderRadius={'full'}
                   px={'2'}
                   fontSize={'xs'}
                   bg={dayLabel.emphasis ? 'impact.700' : 'bg.muted'}
                   color={dayLabel.emphasis ? 'white' : 'fg.secondary'}
                   >
              {d.is_ongoing && (
                <Box as={'span'}
                     data-testid={'card-ongoing-dot'}
                     display={'inline-block'}
                     boxSize={'6px'}
                     mr={'1.5'}
                     borderRadius={'full'}
                     bg={'white'}
                     verticalAlign={'middle'}
                     animation={`${ongoingDotPulse} 1.6s ease-in-out infinite`}
                     sx={{ '@media (prefers-reduced-motion: reduce)': { animation: 'none' } }}
                     aria-hidden
                     />
              )}
              {dayLabel.text}
            </Badge>
          )}
        </Stack>

        {/* スマホではこの箱を display: contents にし、タイトルと
            その下の情報をそれぞれグリッドの title / meta 領域に置く。 */}
        <Box gridArea={'body'} minW={0} display={{ base: 'contents', md: 'block' }}>
          {/* スマホではバッジをタイトルの文末に続け、タイトルの幅を削らない。 */}
          <HStack gridArea={'title'}
                  minW={0}
                  align={'flex-start'}
                  spacing={'2'}
                  display={{ base: 'block', md: 'flex' }}
                  lineHeight={'short'}
                  sx={{ '& > .chakra-badge': { ml: { base: '1.5', md: '0' }, verticalAlign: 'text-bottom' } }}
                  >
            <Heading as={'h3'}
                     display={{ base: 'inline', md: 'block' }}
                     fontSize={{ base: 'md', md: 'lg' }}
                     lineHeight={'short'}
                     color={'fg.default'}
                     _groupHover={{ color: 'fg.primary' }}
                     >
              {d.isDesktopScreenSize && d.event_url ? (
                <LinkOverlay href={d.event_url} isExternal textDecoration={'none'} _hover={{ textDecoration: 'none' }}>
                  {d.title}
                </LinkOverlay>
              ) : d.title}
            </Heading>
            {d.is_new && !d.has_ended && (
              <Badge flexShrink={0} mt={'1'} bg={'bg.purpleMuted'} color={'fg.purple'} fontSize={'xs'}>NEW</Badge>
            )}
            {d.is_archive_event && (
              <Badge flexShrink={0} mt={'1'} colorScheme={'secondary'} variant={'subtle'}>アーカイブ</Badge>
            )}
          </HStack>
          <Box gridArea={'meta'} minW={0}>
          {d.sub_title && (
            <Text fontSize={'sm'} color={'fg.muted'} mt={'1'} noOfLines={{ base: 2, md: undefined }}>{d.sub_title}</Text>
          )}
          <PlaceLine d={d} showGroupName={showGroupName} isStacked mt={'2'} fontSize={'sm'} />
          </Box>
        </Box>

        {hasImage ? (
          <Box gridArea={'thumb'}
               position={'relative'}
               alignSelf={'start'}
               pointerEvents={'none'}
               >
            {/* 写真はクリックを奥のカード全体のリンク(LinkOverlay)へ通し、押すと
                イベントページを開く。position: relative の箱はリンクの層より手前に
                重なるため、そのままだとクリックを受け止めてしまう。 */}
            <AspectRatio ratio={16 / 9} borderRadius={'md'} overflow={'hidden'} bg={'bg.muted'}>
              <Box>
                <Box position={'absolute'}
                     inset={'-4'}
                     bgImage={`url(${JSON.stringify(imageUrl)})`}
                     bgSize={'cover'}
                     bgPosition={'center'}
                     filter={'blur(16px)'}
                     opacity={0.5}
                     aria-hidden
                     />
                <Image src={imageUrl!}
                       alt={''}
                       loading={'lazy'}
                       position={'relative'}
                       w={'100%'}
                       h={'100%'}
                       fit={'contain'}
                       onError={() => setIsImageFailed(true)}
                       />
              </Box>
            </AspectRatio>
            {/* ロゴはコミュニティのページへの別のリンクなので、押せるように戻す */}
            <Box position={'absolute'} left={'2'} bottom={'2'} zIndex={1} boxShadow={'md'} borderRadius={'lg'} pointerEvents={'auto'}>
              <GroupLogo d={d} boxSize={{ base: '8', md: '10' }} />
            </Box>
          </Box>
        ) : (
          <Box gridArea={'logo'} justifySelf={'end'}>
            <GroupLogo d={d} boxSize={{ base: '10', md: '12' }} />
          </Box>
        )}

        {/* 下の段は写真(ロゴ)の列の右端まで広げる。キーワードを広く並べられ、
            星・メニューのボタンは1行表示(EventListRow)と同じく右端にそろう。 */}
        <HStack gridArea={'foot'} mt={'3'} spacing={'2'} align={'center'} minW={0}>
          {d.keywords.length > 0 && (
            // スマホではタグを1行に収め、はみ出しをフェードで隠す。「+N」は
            // その外側に置き、フェードに巻き込まれず常に押せるようにする。
            <HStack spacing={'1.5'} minW={0} position={'relative'} zIndex={1}>
              <HStack spacing={'1.5'}
                      flexWrap={isKeywordsExpanded ? 'wrap' : { base: 'nowrap', md: 'wrap' }}
                      overflow={isKeywordsExpanded ? undefined : { base: 'hidden', md: 'visible' }}
                      sx={isKeywordsExpanded ? undefined : {
                        '@media screen and (max-width: 47.99em)': {
                          maskImage: 'linear-gradient(to right, black calc(100% - 1.5rem), transparent)',
                        },
                      }}
                      rowGap={'1.5'}
                      minW={0}
                      >
                {visibleKeywords.map((keyword) => {
                  const isSelected = d.selectedKeyword === keyword;
                  const isClickable = d.isDesktopScreenSize && Boolean(d.onKeywordClick);
                  return (
                    <Tag key={keyword}
                         size={'sm'}
                         flexShrink={0}
                         borderRadius={'full'}
                         fontWeight={'normal'}
                         variant={'outline'}
                         color={isSelected ? 'fg.inverted' : 'fg.secondary'}
                         bg={isSelected ? 'bg.invertedHover' : 'bg.surface'}
                         boxShadow={'none'}
                         border={'1px solid'}
                         borderColor={isSelected ? 'bg.invertedHover' : 'border.default'}
                         {...(isClickable && {
                           as: 'button' as const,
                           cursor: 'pointer',
                           _hover: { borderColor: 'border.emphasized' },
                           onClick: () => d.onKeywordClick?.(keyword),
                         })}
                         >
                      {keyword}
                    </Tag>
                  );
                })}
              </HStack>
              {hiddenKeywordCount > 0 && (
                <Tag as={'button'}
                     size={'sm'}
                     flexShrink={0}
                     borderRadius={'full'}
                     variant={'outline'}
                     boxShadow={'none'}
                     border={'1px dashed'}
                     borderColor={'border.strong'}
                     color={'fg.muted'}
                     cursor={'pointer'}
                     aria-label={`キーワードをあと${hiddenKeywordCount}件表示`}
                     onClick={(e: React.MouseEvent) => { e.stopPropagation(); setIsKeywordsExpanded(true); }}
                     onTouchStart={d.handleMarkButtonTouch}
                     onTouchMove={d.handleMarkButtonTouch}
                     onTouchEnd={d.handleMarkButtonTouch}
                     >
                  +{hiddenKeywordCount}
                </Tag>
              )}
            </HStack>
          )}
          <CardActions d={d}
                       isOnline={isOnline}
                       onSummarize={canSummarize ? () => setIsSummaryOpen(true) : undefined}
                       ml={'auto'}
                       />
        </HStack>

        {/* 要約はカードの一番下に新しい行として開く。本文の列だけだと写真の列の分
            狭くなるため、タイトルの左端から写真の列の右端まで広げる。 */}
        {canSummarize && (
          <Box gridColumn={{ base: '1 / -1', md: '2 / -1' }} position={'relative'} zIndex={1} minW={0}>
            <EventDescriptionSummary eventUid={d.event.uid}
                                     eventTitle={d.title}
                                     eventUrl={d.event_url}
                                     descriptionYear={d.summaryDescriptionYear}
                                     isOpen={isSummaryOpen}
                                     onClose={() => setIsSummaryOpen(false)}
                                     />
          </Box>
        )}
      </LinkBox>

      <CardDrawer d={d} />
    </>
  );
}

export function SkeletonEventListCard() {
  return (
    <Grid templateColumns={{ base: 'minmax(0, 1fr)', md: '5.5rem minmax(0, 1fr) 12.5rem' }}
          columnGap={'4'}
          rowGap={'2'}
          bg={'bg.surface'}
          border={'1px solid'}
          borderColor={'border.default'}
          borderRadius={'xl'}
          p={{ base: '4', md: '5' }}
          >
      <Stack spacing={'2'}>
        <Skeleton h={'7'} w={'16'} />
        <Skeleton h={'4'} w={'14'} />
      </Stack>
      <Stack spacing={'2'}>
        <Skeleton h={'5'} w={'80%'} />
        <Skeleton h={'4'} w={'60%'} />
        <Skeleton h={'4'} w={'40%'} />
      </Stack>
      <Skeleton display={{ base: 'none', md: 'block' }} borderRadius={'md'} sx={{ aspectRatio: '16 / 9' }} />
    </Grid>
  );
}

export function EventListRow({ showGroupName = true, ...data }: EventListItemProps) {
  const d = useEventBodyData(data);
  const canSummarize = useEventSummarizerSupport(d.enableSummarizer);
  const [isSummaryOpen, setIsSummaryOpen] = useState(false);
  const dayLabel = getDayLabel(d);
  const { isOnline } = getPlace(d);

  return (
    <>
      <LinkBox as={'article'}
               ref={d.cardRef}
               id={d.anchorId}
               role={'group'}
               data-event-card
               data-event-date={formatEventDateKey(d.start_date).replace(/-/g, '')}
               className={d.isHighlighted ? 'event-card-highlight' : undefined}
               scrollMarginTop={{ base: '4.5rem', md: '5.5rem' }}
               display={'grid'}
               gridTemplateColumns={{ base: '3.75rem minmax(0, 1fr) auto', md: '5.5rem minmax(0, 1fr) auto auto' }}
               gridTemplateAreas={{ base: `"date body actions"`, md: `"date body logo actions"` }}
               columnGap={{ base: '3', md: '4' }}
               alignItems={'center'}
               // 標準表示のカード(p 4 / 5)と左右の余白をそろえ、日付と星・メニューの列を縦に合わせる
               px={{ base: '4', md: '5' }}
               py={'3'}
               sx={d.isDesktopScreenSize ? TOUCH_LONG_PRESS_STYLES : undefined}
               transition={'background-color 150ms ease-out'}
               _hover={{ md: { bg: 'bg.subtle' } }}
               onTouchStart={d.handleTouchStart}
               onTouchMove={d.handleTouchMove}
               onTouchEnd={d.handleTouchEnd}
               {...(d.isDesktopScreenSize && {
                 onTouchCancel: d.resetState,
                 onContextMenu: d.handleContextMenu,
               })}
               {...(!d.isDesktopScreenSize && {
                 userSelect: 'none',
                 _active: { bg: 'bg.subtle' },
               })}
               >
        <Box id={getEventAnchorId(d.event.uid)}
             position={'absolute'}
             top={'0'} left={'0'}
             w={'0'} h={'0'}
             overflow={'hidden'}
             scrollMarginTop={{ base: '4.5rem', md: '5.5rem' }}
             aria-hidden
             />

        <Stack gridArea={'date'} spacing={'0.5'} color={'fg.default'} sx={{ fontVariantNumeric: 'tabular-nums' }}>
          {d.now_year !== d.start_year && (
            <Text fontSize={'xs'} color={'fg.muted'} lineHeight={'1'}>{d.start_year}年</Text>
          )}
          <Text fontSize={{ base: 'lg', md: 'xl' }} fontWeight={'bold'} lineHeight={'1.1'} letterSpacing={'tight'}>
            {d.start_month}
            <Text as={'span'} fontWeight={'normal'} color={'fg.faint'} mx={'0.5'}>/</Text>
            {d.start_day}
          </Text>
          <Text fontSize={'xs'} color={'fg.muted'} whiteSpace={'nowrap'}>
            {d.start_dow} {d.start_time}〜
          </Text>
        </Stack>

        <Box gridArea={'body'} minW={0}>
          <HStack spacing={'2'} align={'center'} minW={0}>
            <Heading as={'h3'}
                     fontSize={{ base: 'sm', md: 'md' }}
                     lineHeight={'short'}
                     color={'fg.default'}
                     noOfLines={2}
                     _groupHover={{ color: 'fg.primary' }}
                     >
              {d.isDesktopScreenSize && d.event_url ? (
                <LinkOverlay href={d.event_url} isExternal textDecoration={'none'} _hover={{ textDecoration: 'none' }}>
                  {d.title}
                </LinkOverlay>
              ) : d.title}
            </Heading>
            {dayLabel && (
              <Badge flexShrink={0}
                     borderRadius={'full'}
                     px={'2'}
                     fontSize={'2xs'}
                     bg={dayLabel.emphasis ? 'impact.700' : 'bg.muted'}
                     color={dayLabel.emphasis ? 'white' : 'fg.secondary'}
                     >
                {dayLabel.text}
              </Badge>
            )}
            {d.is_new && !d.has_ended && (
              <Badge flexShrink={0} bg={'bg.purpleMuted'} color={'fg.purple'} fontSize={'2xs'}>NEW</Badge>
            )}
            {d.is_archive_event && (
              <Badge flexShrink={0} colorScheme={'secondary'} variant={'subtle'} fontSize={'2xs'}>アーカイブ</Badge>
            )}
          </HStack>
          {/* 1行表示はスマホでは幅が足りないため、コミュニティ名を PC だけに出す */}
          <PlaceLine d={d}
                     showGroupName={showGroupName}
                     groupNameDisplay={{ base: 'none', md: 'block' }}
                     mt={'1'}
                     fontSize={'xs'}
                     />
        </Box>

        <Box gridArea={'logo'} display={{ base: 'none', md: 'block' }}>
          <GroupLogo d={d} boxSize={'9'} />
        </Box>

        <CardActions d={d}
                     isOnline={isOnline}
                     onSummarize={canSummarize ? () => setIsSummaryOpen(true) : undefined}
                     gridArea={'actions'}
                     />

        {/* 要約は開いたときだけ行の下に出る(閉じているときは何も描画しない)。
            PC ではタイトルの列からそろえ、スマホでは行の幅いっぱいに広げる。 */}
        {canSummarize && (
          <Box gridColumn={{ base: '1 / -1', md: '2 / -1' }} position={'relative'} zIndex={1} minW={0}>
            <EventDescriptionSummary eventUid={d.event.uid}
                                     eventTitle={d.title}
                                     eventUrl={d.event_url}
                                     descriptionYear={d.summaryDescriptionYear}
                                     isOpen={isSummaryOpen}
                                     onClose={() => setIsSummaryOpen(false)}
                                     />
          </Box>
        )}
      </LinkBox>

      <CardDrawer d={d} />
    </>
  );
}

export function SkeletonEventListRows({ count = 5 }: { count?: number }) {
  return (
    <Stack spacing={'0'}
           bg={'bg.surface'}
           border={'1px solid'}
           borderColor={'border.default'}
           borderRadius={'xl'}
           divider={<Box borderColor={'border.subtle'} borderBottomWidth={'1px'} />}
           >
      {Array.from({ length: count }, (_, index) => (
        <HStack key={index} spacing={'4'} px={{ base: '3', md: '5' }} py={'3'}>
          <Stack spacing={'1.5'} w={{ base: '3.75rem', md: '5.5rem' }} flexShrink={0}>
            <Skeleton h={'5'} w={'12'} />
            <Skeleton h={'3'} w={'14'} />
          </Stack>
          <Stack spacing={'1.5'} flex={'1'}>
            <Skeleton h={'4'} w={'70%'} />
            <Skeleton h={'3'} w={'40%'} />
          </Stack>
        </HStack>
      ))}
    </Stack>
  );
}
