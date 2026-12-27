import { useRef, useState } from 'react';
import type { RefObject } from 'react';
import {
  AspectRatio,
  Badge,
  Box,
  Grid,
  HStack,
  Heading,
  Link,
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
  type TagProps,
  Text,
  Tooltip,
  chakra,
} from '@chakra-ui/react';
import { FiExternalLink, FiGlobe, FiMapPin, FiUsers } from 'react-icons/fi';
import { formatEventDateKey, getEventAnchorId } from '../utils/eventAnchors';
import { buildGroupPagePath } from '../utils/groupPage';
import { CommunityLogo, type CommunityLogoSize } from './CommunityLogo';
import { useFittingKeywordCount } from './useFittingKeywordCount';
import { useLongPress } from '../utils/useLongPress';
import { MarkButton } from './MarkButton';
import { EventImage } from './EventImage';
import { EventDetailPanel } from './EventDetailPanel';
import { EventQuickMenu } from './EventQuickMenu';
import { ShareButton, XShareButton } from './ShareButtons';
import { PRESS_TRANSITION, REDUCED_MOTION, ongoingDotPulse } from '../utils/animations';
import { useEventBodyData, type EventBodyProps, type EventCardData } from './useEventBodyData';
import { DayOfWeek } from './DayOfWeek';
import { HighlightedText } from './HighlightedText';
import { getEventMatchReason } from '../utils/siteSearch';
import type { SearchTerm } from '../utils/searchText';

const VISIBLE_KEYWORD_COUNT = 3;
const SOON_DAYS = 14;
// 開催中のカードは枠を2px に見せる。border を太くすると中身がずれるため、影で1px 足す。
// 外側に足すと、同じ幅の固定見出し(SectionToolbar)の両脇からはみ出して見えるため、内側に描く。
const ONGOING_RING_SHADOW = 'inset 0 0 0 1px var(--chakra-colors-impact-500)';
export const SELECTED_RING_SHADOW = 'inset 0 0 0 1px var(--chakra-colors-fg-primary)';

// カードを押している間の見た目。星や直行リンクを押したときは反応させない。
export const PRESSED = '&:has(> button:active)';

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

function GroupLogo({ d, size }: { d: EventCardData; size: CommunityLogoSize }) {
  // ロゴが無いときの頭文字の枠は、このサイトに登録しているコミュニティだけに出す。
  // 登録していないコミュニティ(ページが無い)や名前の分からないイベントには何も出さない
  if (!d.group_image_url && !(d.has_group_page && d.group_name)) {
    return null;
  }
  const logo = <CommunityLogo imageUrl={d.group_image_url} name={d.group_name ?? ''} size={size} />;
  const label = `${d.group_name ?? 'コミュニティ'}のページを見る`;

  if (d.has_group_page) {
    return (
      <Tooltip label={d.group_name} hasArrow fontSize={'xs'} isDisabled={!d.isDesktopScreenSize}>
        <Box as={'a'}
             href={buildGroupPagePath(d.group_key!)}
             aria-label={label}
             display={'block'}
             // ロゴが無いときの頭文字に、リンクの下線が引き継がれないようにする
             textDecoration={'none'}
             position={'relative'}
             zIndex={1}
             _hover={{ opacity: 0.8 }}
             >
          {logo}
        </Box>
      </Tooltip>
    );
  }
  return logo;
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
function PlaceLine({ d, showGroupName, groupNameDisplay, isStacked = false, searchTerms, ...rest }: {
  d: EventCardData;
  showGroupName: boolean;
  groupNameDisplay?: StackProps['display'];
  isStacked?: boolean;
  searchTerms?: SearchTerm[];
} & StackProps) {
  const { isOnline, placeText } = d;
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
          <Text isTruncated minW={0}><HighlightedText text={placeText} terms={searchTerms} /></Text>
        </HStack>
      )}
      {groupName && (
        // display の切り替えは外側の箱で行う。中の HStack に display を渡すと、
        // 横並び(flex)の指定が上書きされてしまう。
        <Box display={groupNameDisplay} minW={0} maxW={isStacked ? undefined : '50%'} flexShrink={0}>
          <HStack spacing={'1.5'} minW={0}>
            <Box as={FiUsers} flexShrink={0} aria-hidden />
            <Text isTruncated minW={0}><HighlightedText text={groupName} terms={searchTerms} mode={'anywhere'} /></Text>
          </HStack>
        </Box>
      )}
    </Stack>
  );
}

// カード全体を覆う、詳細パネルを開くボタン。星やロゴ、元ページへのリンクは
// zIndex 1 でこの上に重ね、別々に押せるようにする。
export function OpenDetailButton({ d, triggerRef, borderRadius }: {
  d: EventCardData;
  triggerRef: RefObject<HTMLButtonElement>;
  borderRadius?: string;
}) {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const pressHandlers = useLongPress(() => setIsMenuOpen(true), d.isDetailOpen ? d.closeDetail : d.openDetail);

  return (
    <>
    <chakra.button ref={triggerRef}
                   type={'button'}
                   aria-label={`${d.title} の詳細を見る`}
                   aria-haspopup={'dialog'}
                   aria-expanded={d.isDetailOpen}
                   position={'absolute'}
                   inset={'0'}
                   borderRadius={borderRadius}
                   cursor={'pointer'}
                   sx={{ WebkitTapHighlightColor: 'transparent', WebkitTouchCallout: 'none', userSelect: 'none' }}
                   _focusVisible={{ boxShadow: 'inset 0 0 0 3px var(--chakra-colors-primary-500)', outline: 'none' }}
                   {...pressHandlers}
                   />
    <EventQuickMenu d={d} isOpen={isMenuOpen} onClose={() => setIsMenuOpen(false)} triggerRef={triggerRef} />
    </>
  );
}

// パネルを開かずに元ページへ直接行くリンク。出すのは標準表示(カード)だけで、
// 1行に詰めるコンパクト表示(行)には出さない(元ページへはパネルから行ける)。
// イベントが終わったかどうかでは切り替えない。
// タイトルより目立たないよう色をおさえ、星と押し間違えないよう間を空ける。
// スマホでは幅を取らないよう、行き先の名前は隠してアイコンだけにする(キーワードを広く並べるため)。
// 名前は読み上げ(aria-label)とツールチップ代わりの title に残す。
function SourceLink({ d }: { d: EventCardData }) {
  if (!d.event_url) {
    return null;
  }
  return (
    <Link href={d.event_url}
          isExternal
          aria-label={`${d.title} のイベントページを開く（新しいタブ）`}
          title={'イベントページを開く'}
          display={'inline-flex'}
          alignItems={'center'}
          justifyContent={'center'}
          gap={'1'}
          h={{ base: '2.75rem', md: '8' }}
          minW={{ base: '2.75rem', md: 'auto' }}
          px={{ base: '0', md: '2' }}
          borderRadius={'md'}
          fontSize={'sm'}
          fontWeight={'medium'}
          whiteSpace={'nowrap'}
          color={'fg.muted'}
          textDecoration={'none'}
          _hover={{ bg: 'bg.muted', color: 'fg.primary' }}
          >
      <Box as={'span'} display={{ base: 'none', md: 'inline' }}>イベントページ</Box>
      <Box as={FiExternalLink} aria-hidden />
    </Link>
  );
}

function CardActions({ d, showSourceLink, ...rest }: { d: EventCardData; showSourceLink: boolean } & StackProps) {
  return (
    // スマホでは押せる範囲を 44px に広げ、見た目の位置と行の高さは余白を打ち消して保つ
    // スマホでは両方とも 44px の押せる範囲があり、それだけで間が空くので詰める
    <HStack spacing={{ base: '0', md: '3' }} position={'relative'} zIndex={1} flexShrink={0} mr={{ base: '-1.5', md: '0' }} my={{ base: '-1.5', md: '0' }} {...rest}>
      {showSourceLink && <SourceLink d={d} />}
      <Popover isOpen={d.isMarkPopoverOpen} onClose={d.onMarkPopoverClose} placement={'top-end'} isLazy>
        <Tooltip label={d.attendanceMarkLabel} hasArrow fontSize={'xs'} shouldWrapChildren isDisabled={!d.isDesktopScreenSize}>
          <PopoverAnchor>
            <MarkButton isMarked={d.isMarked}
                        label={d.attendanceMarkLabel}
                        size={'sm'}
                        boxSize={{ base: '2.75rem', md: '8' }}
                        variant={'ghost'}
                        onToggle={d.handleCardMarkClick}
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
    </HStack>
  );
}

export function EventListCard({ showGroupName = true, ...data }: EventListItemProps) {
  const d = useEventBodyData(data);
  const [isImageFailed, setIsImageFailed] = useState(false);
  const [isKeywordsExpanded, setIsKeywordsExpanded] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);

  const imageUrl = !isImageFailed ? d.event.image_url : null;
  const hasImage = Boolean(imageUrl);
  const layout = getLayout(hasImage);
  // PC では一覧が見えたままなので、どのカードの詳細を開いているかを枠で示す
  const isSelected = d.isDetailOpen && d.isSidePanel;
  const ringShadow = isSelected ? SELECTED_RING_SHADOW : d.is_ongoing ? ONGOING_RING_SHADOW : null;
  const dayLabel = getDayLabel(d);
  const keywordRowRef = useRef<HTMLDivElement>(null);
  const keywordMeasureRef = useRef<HTMLDivElement>(null);
  const keywordCandidates = isKeywordsExpanded ? d.keywords : d.keywords.slice(0, VISIBLE_KEYWORD_COUNT);
  // スマホでは、候補のうち丸ごと入る分だけを出す(PC は折り返すので候補を全部出す)
  const isFittingKeywords = !d.isDesktopScreenSize && !isKeywordsExpanded && d.keywords.length > 0;
  const fittingKeywordCount = useFittingKeywordCount({
    enabled: isFittingKeywords,
    candidates: keywordCandidates,
    total: d.keywords.length,
    rowRef: keywordRowRef,
    measureRef: keywordMeasureRef,
  });
  const visibleKeywords = fittingKeywordCount === null ? keywordCandidates : keywordCandidates.slice(0, fittingKeywordCount);
  const hiddenKeywordCount = d.keywords.length - visibleKeywords.length;

  return (
    <>
      <Box as={'article'}
               position={'relative'}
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
                 [PRESSED]: {
                   transform: 'scale(0.985)',
                   transitionDuration: '80ms',
                   bg: d.is_ongoing ? 'bg.impactSubtleHover' : 'bg.subtle',
                 },
                 [REDUCED_MOTION]: { [PRESSED]: { transform: 'none' } },
                 [NARROW_SCREEN_MEDIA]: {
                   gridTemplateAreas: hasImage
                     ? `"date thumb" "title title" "meta meta" "foot foot"`
                     : `"date logo" "title title" "meta meta" "foot foot"`,
                 },
               }}
               columnGap={{ base: '3', md: '4' }}
               bg={d.is_ongoing ? 'bg.impactSubtle' : 'bg.surface'}
               border={'1px solid'}
               borderColor={isSelected ? 'fg.primary' : d.is_ongoing ? 'impact.500' : 'border.default'}
               borderRadius={'xl'}
               boxShadow={ringShadow ?? 'xs'}
               p={{ base: '4', md: '5' }}
               transition={`${PRESS_TRANSITION}, background-color 150ms ease-out, box-shadow 150ms ease-out, border-color 150ms ease-out`}
               _hover={{
                 md: ringShadow
                   ? { boxShadow: `${ringShadow}, var(--chakra-shadows-md)` }
                   : { boxShadow: 'md', borderColor: 'border.strong' },
               }}
               >
        <OpenDetailButton d={d} triggerRef={triggerRef} borderRadius={'xl'} />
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
          <Text fontSize={{ base: '2xl', md: '3xl' }} fontFamily={'date'} fontWeight={'extrabold'} lineHeight={'1'} letterSpacing={'tight'}>
            {d.start_month}
            <Text as={'span'} fontFamily={'body'} fontWeight={'normal'} color={'fg.faint'} mx={'0.5'}>/</Text>
            {d.start_day}
          </Text>
          <Text fontSize={'sm'} color={'fg.muted'}><DayOfWeek dayOfWeek={d.start_dow} /> {d.start_time}〜</Text>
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
              {d.title}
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
            {/* 写真はクリックを奥のカード全体のボタン(OpenDetailButton)へ通す。
                position: relative の箱はボタンより手前に重なるため、そのままだと
                クリックを受け止めてしまう。 */}
            <AspectRatio ratio={16 / 9} borderRadius={'md'} overflow={'hidden'} bg={'bg.muted'}>
              <Box>
                <EventImage src={imageUrl!} isLazy onError={() => setIsImageFailed(true)} />
              </Box>
            </AspectRatio>
            {/* ロゴはコミュニティのページへの別のリンクなので、押せるように戻す。
                ページが無いコミュニティのロゴはリンクにならないため、写真と同じく奥のボタンへ通す */}
            <Box position={'absolute'} left={'2'} bottom={'2'} zIndex={1} boxShadow={'md'} borderRadius={'lg'} pointerEvents={d.has_group_page ? 'auto' : 'none'}>
              <GroupLogo d={d} size={{ base: 32, md: 40 }} />
            </Box>
          </Box>
        ) : (
          <Box gridArea={'logo'} justifySelf={'end'}>
            <GroupLogo d={d} size={{ base: 40, md: 48 }} />
          </Box>
        )}

        {/* 下の段は写真(ロゴ)の列の右端まで広げる。キーワードを広く並べられ、
            元ページへのリンクと星は1行表示(EventListRow)と同じく右端にそろう。 */}
        <HStack gridArea={'foot'} mt={'3'} spacing={'2'} align={'center'} minW={0}>
          {d.keywords.length > 0 && (
            // 押せないタグとすき間は、奥のボタンへクリックを通す(pointerEvents)。
            // スマホではタグを1行に並べ、文字の途中で切れないよう丸ごと入る分だけを出す。
            // 入りきらない分は「+N」にまとめ、押すと全部を折り返して出す。
            // スマホでは空いている幅いっぱいに広げ、その幅を測る(useFittingKeywordCount)。
            <HStack ref={keywordRowRef}
                    spacing={'1.5'}
                    minW={0}
                    flex={{ base: '1', md: '0 1 auto' }}
                    position={'relative'}
                    zIndex={1}
                    pointerEvents={'none'}
                    >
              <HStack spacing={'1.5'}
                      flexWrap={isKeywordsExpanded ? 'wrap' : { base: 'nowrap', md: 'wrap' }}
                      overflow={isKeywordsExpanded ? undefined : { base: 'hidden', md: 'visible' }}
                      rowGap={'1.5'}
                      minW={0}
                      >
                {visibleKeywords.map((keyword) => (
                  <KeywordTag key={keyword}
                              keyword={keyword}
                              isSelected={d.selectedKeyword === keyword}
                              onKeywordClick={d.isDesktopScreenSize ? d.onKeywordClick : undefined}
                              />
                ))}
              </HStack>
              {hiddenKeywordCount > 0 && (
                <MoreKeywordsTag as={'button'}
                                 aria-label={`キーワードをあと${hiddenKeywordCount}件表示`}
                                 cursor={'pointer'}
                                 pointerEvents={'auto'}
                                 onClick={() => setIsKeywordsExpanded(true)}
                                 >
                  +{hiddenKeywordCount}
                </MoreKeywordsTag>
              )}
              {isFittingKeywords && (
                // 幅を測るためだけに、候補と「+N」を見えないまま並べておく。
                // 見えなくてもはみ出しはページの横スクロールに数えられるので、
                // 幅0で切り取る入れ物に入れ、ページの幅に影響させない。
                <Box aria-hidden
                     position={'absolute'}
                     top={'0'}
                     left={'0'}
                     w={'0'}
                     h={'0'}
                     overflow={'hidden'}
                     visibility={'hidden'}
                     pointerEvents={'none'}
                     >
                  <HStack ref={keywordMeasureRef}
                          spacing={'0'}
                          gap={'1.5'}
                          w={'max-content'}
                          >
                    {keywordCandidates.map((keyword) => (
                      <KeywordTag key={keyword} keyword={keyword} isSelected={false} data-keyword />
                    ))}
                    <MoreKeywordsTag data-more>+{d.keywords.length}</MoreKeywordsTag>
                  </HStack>
                </Box>
              )}
            </HStack>
          )}
          <CardActions d={d}
                       showSourceLink
                       ml={'auto'}
                       />
        </HStack>
      </Box>

      <EventDetailPanel d={d} triggerRef={triggerRef} />
    </>
  );
}

function KeywordTag({ keyword, isSelected, onKeywordClick, ...rest }: {
  keyword: string;
  isSelected: boolean;
  // 渡したときだけ押せるタグ(PC で、そのキーワードで絞り込む)にする
  onKeywordClick?: (keyword: string) => void;
} & TagProps) {
  return (
    <Tag size={'sm'}
         flexShrink={0}
         borderRadius={'full'}
         fontWeight={'normal'}
         variant={'outline'}
         color={isSelected ? 'fg.inverted' : 'fg.secondary'}
         bg={isSelected ? 'bg.invertedHover' : 'bg.surface'}
         boxShadow={'none'}
         border={'1px solid'}
         borderColor={isSelected ? 'bg.invertedHover' : 'border.default'}
         {...(onKeywordClick && {
           as: 'button' as const,
           cursor: 'pointer',
           pointerEvents: 'auto',
           _hover: { borderColor: 'border.emphasized' },
           onClick: () => onKeywordClick(keyword),
         })}
         {...rest}
         >
      {keyword}
    </Tag>
  );
}

function MoreKeywordsTag(props: TagProps) {
  return (
    <Tag size={'sm'}
         flexShrink={0}
         borderRadius={'full'}
         variant={'outline'}
         boxShadow={'none'}
         border={'1px dashed'}
         borderColor={'border.strong'}
         color={'fg.muted'}
         {...props}
         />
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

export function EventListRow({ showGroupName = true, searchTerms, ...data }: EventListItemProps & { searchTerms?: SearchTerm[] }) {
  const d = useEventBodyData(data);
  const matchReason = searchTerms ? getEventMatchReason(d.event, searchTerms) : null;
  const triggerRef = useRef<HTMLButtonElement>(null);
  const dayLabel = getDayLabel(d);

  return (
    <>
      <Box as={'article'}
               position={'relative'}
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
               // 標準表示のカード(p 4 / 5)と左右の余白をそろえ、日付と星の列を縦に合わせる
               px={{ base: '4', md: '5' }}
               py={'3'}
               bg={d.isDetailOpen && d.isSidePanel ? 'bg.primarySubtle' : undefined}
               transition={'background-color 150ms ease-out'}
               _hover={d.isDetailOpen && d.isSidePanel ? undefined : { md: { bg: 'bg.subtle' } }}
               // 白い枠の中に並ぶため、縮めると枠とのすき間が見える。色だけで応える
               sx={{ [PRESSED]: { bg: 'bg.muted' } }}
               >
        <OpenDetailButton d={d} triggerRef={triggerRef} />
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
          <Text fontSize={{ base: 'lg', md: 'xl' }} fontFamily={'date'} fontWeight={'extrabold'} lineHeight={'1.1'} letterSpacing={'tight'}>
            {d.start_month}
            <Text as={'span'} fontFamily={'body'} fontWeight={'normal'} color={'fg.faint'} mx={'0.5'}>/</Text>
            {d.start_day}
          </Text>
          <Text fontSize={'xs'} color={'fg.muted'} whiteSpace={'nowrap'}>
            <DayOfWeek dayOfWeek={d.start_dow} /> {d.start_time}〜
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
              <HighlightedText text={d.title} terms={searchTerms} />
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
                     // 検索でコミュニティ名に当たったときは、なぜ出たのかが分かるようスマホでも出す
                     groupNameDisplay={{ base: matchReason?.isGroupName ? 'block' : 'none', md: 'block' }}
                     searchTerms={searchTerms}
                     mt={'1'}
                     fontSize={'xs'}
                     />
          {matchReason?.isCatch && d.sub_title && (
            <Text mt={'1'} fontSize={'xs'} color={'fg.muted'} noOfLines={2}>
              <HighlightedText text={d.sub_title} terms={searchTerms} />
            </Text>
          )}
          {matchReason && matchReason.keywords.length > 0 && (
            <HStack mt={'1.5'} spacing={'1'} flexWrap={'wrap'}>
              {matchReason.keywords.map((keyword) => (
                <Tag key={keyword} size={'sm'} variant={'outline'} borderRadius={'full'} fontWeight={'normal'} color={'fg.secondary'} boxShadow={'inset 0 0 0 1px var(--chakra-colors-border-default)'}>
                  <HighlightedText text={keyword} terms={searchTerms} />
                </Tag>
              ))}
            </HStack>
          )}
        </Box>

        <Box gridArea={'logo'} display={{ base: 'none', md: 'block' }}>
          <GroupLogo d={d} size={36} />
        </Box>

        <CardActions d={d}
                     showSourceLink={false}
                     gridArea={'actions'}
                     />
      </Box>

      <EventDetailPanel d={d} triggerRef={triggerRef} />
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
