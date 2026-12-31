import { useMemo, useState, type ReactNode } from 'react';
import {
  Box,
  Button,
  Drawer,
  DrawerBody,
  DrawerContent,
  DrawerOverlay,
  Flex,
  HStack,
  Heading,
  Input,
  InputGroup,
  InputLeftElement,
  Stack,
  Text,
} from '@chakra-ui/react';
import { FiSearch } from 'react-icons/fi';
import { StarFill } from '@chakra-icons/bootstrap';
import { CommunityLogo } from './CommunityLogo';
import { DayOfWeek } from './DayOfWeek';
import { VOICE_HEADING_PROPS } from '../voiceText';
import { INTRO_CARD_MAX_EVENTS, INTRO_CARD_MAX_GROUPS, formatCardEventDate } from '../utils/introCard';
import { filterPickerEvents, getPickerGroupKeys, getPickerYears, rankPickerGroups } from '../utils/introCardPicker';
import { parseSearchQuery } from '../utils/searchText';
import type { ApiGroup, EventWithGroup } from '../types/events';

// 一度に並べる会の数。続きは下のボタンで出す(全期間だと数百件になる)
const PAGE_SIZE = 30;

type SheetShellProps = {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  count: number;
  max: number;
  searchLabel: string;
  query: string;
  onQueryChange: (value: string) => void;
  pills?: ReactNode;
  children: ReactNode;
};

function SheetShell({ isOpen, onClose, title, count, max, searchLabel, query, onQueryChange, pills, children }: SheetShellProps) {
  return (
    <Drawer placement={'bottom'} isOpen={isOpen} onClose={onClose}>
      <DrawerOverlay />
      <DrawerContent aria-label={title} h={'85dvh'} maxW={'40rem !important'} mx={'auto'} borderTopRadius={'2xl'} bg={'bg.surface'}>
        {/* DrawerHeader にすると、見出しの中の入力欄やボタンまでシートの名前になるため Box にする */}
        <Box px={'4'} pt={'4'} pb={'3'} borderBottom={'1px solid'} borderColor={'border.subtle'}>
          <Stack spacing={'3'}>
            <Flex align={'center'} justify={'space-between'} gap={'3'}>
              <Heading as={'h2'} fontSize={'lg'} {...VOICE_HEADING_PROPS} color={'fg.default'}>{title}</Heading>
              <Button variant={'primary'} size={'sm'} onClick={onClose} flexShrink={0}>
                できた
                <Box as={'span'} ml={'1.5'} aria-label={`${count}件(${max}件まで)`}>{count}/{max}</Box>
              </Button>
            </Flex>
            <InputGroup size={'md'}>
              <InputLeftElement pointerEvents={'none'} color={'fg.subtle'}><FiSearch aria-hidden /></InputLeftElement>
              <Input type={'search'}
                     value={query}
                     onChange={(e) => onQueryChange(e.target.value)}
                     placeholder={'探す'}
                     aria-label={searchLabel}
                     bg={'bg.surface'}
                     borderColor={'border.strong'}
                     borderRadius={'lg'}
                     fontWeight={'normal'}
                     />
            </InputGroup>
            {pills && (
              <HStack spacing={'1.5'} overflowX={'auto'} pb={'1'} mx={'-4'} px={'4'} sx={{ scrollbarWidth: 'none' }}>
                {pills}
              </HStack>
            )}
          </Stack>
        </Box>
        <DrawerBody px={'4'} py={'2'}>
          {children}
        </DrawerBody>
      </DrawerContent>
    </Drawer>
  );
}

function FilterPill({ isActive, onClick, children, label }: { isActive: boolean; onClick: () => void; children: ReactNode; label?: string }) {
  return (
    <Button size={'sm'}
            borderRadius={'full'}
            variant={isActive ? 'solid' : 'outline'}
            colorScheme={isActive ? 'primary' : undefined}
            bg={isActive ? 'fg.primary' : 'bg.surface'}
            color={isActive ? 'fg.inverted' : 'fg.secondary'}
            borderColor={isActive ? 'fg.primary' : 'border.strong'}
            _hover={{ bg: isActive ? 'fg.primarySoft' : 'bg.surfaceHover' }}
            fontWeight={'normal'}
            flexShrink={0}
            px={'3'}
            aria-pressed={isActive}
            aria-label={label}
            onClick={onClick}
            >
      {children}
    </Button>
  );
}

// 足す・外すのボタン。上限に達したら、まだ入れていないものは押せなくする
function PickButton({ isPicked, isDisabled, onClick, name }: { isPicked: boolean; isDisabled: boolean; onClick: () => void; name: string }) {
  return (
    <Button size={'sm'}
            variant={isPicked ? 'primary' : 'guide'}
            minW={'4.5rem'}
            flexShrink={0}
            isDisabled={isDisabled}
            aria-label={`${isPicked ? '外す' : '足す'}: ${name}`}
            onClick={onClick}
            >
      {isPicked ? '外す' : '足す'}
    </Button>
  );
}

function PickRow({ logo, children, action }: { logo: ReactNode; children: ReactNode; action: ReactNode }) {
  return (
    <Flex as={'li'} align={'center'} gap={'3'} py={'2.5'} borderBottom={'1px solid'} borderColor={'border.subtle'}>
      {logo}
      <Box flex={'1'} minW={0}>{children}</Box>
      {action}
    </Flex>
  );
}

function NoResults() {
  return <Text py={'8'} textAlign={'center'} fontSize={'sm'} color={'fg.muted'}>当てはまるものがありません</Text>;
}

type EventSheetProps = {
  isOpen: boolean;
  onClose: () => void;
  events: EventWithGroup[];
  groups: ApiGroup[];
  markedUids: ReadonlySet<string>;
  picked: string[];
  cardGroupKeys: string[];
  onToggle: (uid: string) => void;
};

export function IntroCardEventSheet({ isOpen, onClose, events, groups, markedUids, picked, cardGroupKeys, onToggle }: EventSheetProps) {
  const [query, setQuery] = useState('');
  const [isMarkedOnly, setIsMarkedOnly] = useState(false);
  const [year, setYear] = useState<number | null>(null);
  const [groupKey, setGroupKey] = useState<string | null>(null);
  const [shownCount, setShownCount] = useState(PAGE_SIZE);

  const years = useMemo(() => getPickerYears(events), [events]);
  const groupNames = useMemo(() => new Map(groups.map((group) => [group.key, group.title])), [groups]);
  // 開いている間にカードのコミュニティが変わっても、ピルの並びは動かさない
  const groupKeys = useMemo(() => getPickerGroupKeys(events, markedUids, cardGroupKeys).filter((key) => groupNames.has(key)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [events, markedUids, groupNames, isOpen]);
  const results = useMemo(
    () => filterPickerEvents(events, { isMarkedOnly, year, groupKey, terms: parseSearchQuery(query) }, markedUids),
    [events, isMarkedOnly, year, groupKey, query, markedUids],
  );
  const isFull = picked.length >= INTRO_CARD_MAX_EVENTS;
  const resetPage = () => setShownCount(PAGE_SIZE);

  return (
    <SheetShell isOpen={isOpen}
                onClose={onClose}
                title={'参加したイベント'}
                count={picked.length}
                max={INTRO_CARD_MAX_EVENTS}
                searchLabel={'会の名前やコミュニティで探す'}
                query={query}
                onQueryChange={(value) => { setQuery(value); resetPage(); }}
                pills={(
                  <>
                    <FilterPill isActive={isMarkedOnly} label={'星を付けた会だけ'} onClick={() => { setIsMarkedOnly(!isMarkedOnly); resetPage(); }}>
                      <StarFill aria-hidden color={isMarkedOnly ? 'yellow.300' : 'yellow.400'} />
                    </FilterPill>
                    {years.map((y) => (
                      <FilterPill key={y} isActive={year === y} onClick={() => { setYear(year === y ? null : y); resetPage(); }}>{y}年</FilterPill>
                    ))}
                    {groupKeys.map((key) => (
                      <FilterPill key={key} isActive={groupKey === key} onClick={() => { setGroupKey(groupKey === key ? null : key); resetPage(); }}>
                        {groupNames.get(key)}
                      </FilterPill>
                    ))}
                  </>
                )}
                >
      {results.length === 0 ? <NoResults /> : (
        <Box as={'ul'} listStyleType={'none'} m={'0'}>
          {results.slice(0, shownCount).map((event) => {
            const isPicked = picked.includes(event.uid);
            const { date, dayOfWeek } = formatCardEventDate(event.started_at);
            return (
              <PickRow key={event.uid}
                       logo={<CommunityLogo imageUrl={event.group_image_url} name={event.group_name ?? event.title} size={36} isLazy />}
                       action={<PickButton isPicked={isPicked} isDisabled={!isPicked && isFull} onClick={() => onToggle(event.uid)} name={event.title} />}
                       >
                <HStack spacing={'1.5'} fontSize={'xs'} color={'fg.muted'}>
                  <Text as={'span'} fontWeight={'bold'}>{date}</Text>
                  <Text as={'span'}>(<DayOfWeek dayOfWeek={dayOfWeek} />)</Text>
                  {markedUids.has(event.uid) && <StarFill color={'yellow.400'} aria-label={'星を付けた会'} />}
                </HStack>
                <Text fontSize={'sm'} fontWeight={'bold'} lineHeight={'short'} noOfLines={2}>{event.title}</Text>
              </PickRow>
            );
          })}
        </Box>
      )}
      {results.length > shownCount && (
        <Flex justify={'center'} py={'4'}>
          <Button variant={'more'} size={'sm'} onClick={() => setShownCount(shownCount + PAGE_SIZE)}>もっと見る</Button>
        </Flex>
      )}
    </SheetShell>
  );
}

type GroupSheetProps = {
  isOpen: boolean;
  onClose: () => void;
  groups: ApiGroup[];
  events: EventWithGroup[];
  markedUids: ReadonlySet<string>;
  picked: string[];
  onToggle: (key: string) => void;
};

export function IntroCardGroupSheet({ isOpen, onClose, groups, events, markedUids, picked, onToggle }: GroupSheetProps) {
  const [query, setQuery] = useState('');
  const ranked = useMemo(() => rankPickerGroups(groups, events, markedUids, parseSearchQuery(query)), [groups, events, markedUids, query]);
  const isFull = picked.length >= INTRO_CARD_MAX_GROUPS;

  return (
    <SheetShell isOpen={isOpen}
                onClose={onClose}
                title={'よく行くコミュニティ'}
                count={picked.length}
                max={INTRO_CARD_MAX_GROUPS}
                searchLabel={'コミュニティの名前で探す'}
                query={query}
                onQueryChange={setQuery}
                >
      {ranked.length === 0 ? <NoResults /> : (
        <Box as={'ul'} listStyleType={'none'} m={'0'}>
          {ranked.map(({ group, markedCount }) => {
            const isPicked = picked.includes(group.key);
            return (
              <PickRow key={group.key}
                       logo={<CommunityLogo imageUrl={group.image_url} name={group.title} size={36} isLazy />}
                       action={<PickButton isPicked={isPicked} isDisabled={!isPicked && isFull} onClick={() => onToggle(group.key)} name={group.title} />}
                       >
                <Text fontSize={'sm'} fontWeight={'bold'} lineHeight={'short'} noOfLines={2}>{group.title}</Text>
                {markedCount > 0 && (
                  <HStack spacing={'1'} fontSize={'xs'} color={'fg.yellow'} aria-label={`星を付けた会 ${markedCount}件`}>
                    <StarFill aria-hidden color={'yellow.400'} />
                    <Text as={'span'} fontWeight={'bold'}>{markedCount}</Text>
                  </HStack>
                )}
              </PickRow>
            );
          })}
        </Box>
      )}
    </SheetShell>
  );
}
