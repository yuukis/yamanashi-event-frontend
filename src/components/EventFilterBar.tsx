import { useSyncExternalStore, type ReactElement } from 'react';
import {
  Badge,
  Box,
  Button,
  Drawer,
  DrawerBody,
  DrawerContent,
  DrawerHeader,
  DrawerOverlay,
  HStack,
  Heading,
  Menu,
  MenuButton,
  MenuItem,
  MenuList,
  Portal,
  Stack,
  Text,
  Wrap,
  WrapItem,
  useDisclosure,
} from '@chakra-ui/react';
import { ChevronDownIcon } from '@chakra-ui/icons';
import { FiCheck, FiFilter, FiMapPin, FiTag, FiUsers } from 'react-icons/fi';
import type { GroupSelectorItem } from './GroupSelector';
import { getGroupBadge, type GroupBadgeType } from '../utils/groupBadge';
import { subscribeNow, getNow } from '../utils/nowTicker';
import { subscribeTrackingData, getTrackingDataSnapshot } from '../utils/newEventTrackingStore';
import { AREA_LABELS, type AreaKey } from '../utils/eventAreas';
import { CommunityLogo } from './CommunityLogo';

type FilterType = 'group' | 'keyword' | 'area';

const FILTER_MENUS_DISPLAY = { base: 'none', md: 'flex', lg: 'none', xl: 'flex' };
const FILTER_BUTTON_DISPLAY = { base: 'inline-flex', md: 'none', lg: 'inline-flex', xl: 'none' };

type EventFilterBarProps = {
  selectedGroup: string | null;
  // 選んだコミュニティが候補に無いとき(星の絞り込みで0件になったときなど)に、候補に足す名前とロゴ
  selectedGroupName?: string | null;
  selectedGroupImageUrl?: string | null;
  selectedKeyword: string | null;
  selectedArea: AreaKey | null;
  onGroupSelect: (group: string | null) => void;
  onKeywordSelect: (keyword: string | null) => void;
  onAreaSelect: (area: string | null) => void;
  groupSelectorItems: GroupSelectorItem[];
  keywordCounts: [string, number][];
  areaCounts: [AreaKey, number][];
  isLoading: boolean;
  errorMessage: string;
};

const BADGE_LABELS: Record<GroupBadgeType, string> = {
  ongoing: '開催中',
  today: '本日開催',
  new: '新着',
};

function GroupBadge({ type }: { type: GroupBadgeType | null }) {
  if (!type) {
    return null;
  }
  // 新着は紫、開催中・本日開催は赤系(カードの NEW やコミュニティ選択と同じ使い分け)。
  const isNew = type === 'new';
  return (
    <Badge bg={isNew ? 'bg.purpleMuted' : 'bg.impactMuted'}
           color={isNew ? 'fg.purple' : 'fg.impactStrong'}
           fontSize={'2xs'}
           flexShrink={0}
           >
      {BADGE_LABELS[type]}
    </Badge>
  );
}

function FilterMenu({
  label,
  icon,
  selectedLabel,
  children,
}: {
  label: string;
  icon: ReactElement;
  selectedLabel: string | null;
  children: ReactElement | ReactElement[];
}) {
  const isActive = selectedLabel !== null;
  return (
    <Menu placement={'bottom-end'} isLazy>
      <MenuButton as={Button}
                  size={'sm'}
                  borderRadius={'full'}
                  variant={isActive ? 'solid' : 'outline'}
                  bg={isActive ? 'bg.inverted' : 'bg.surface'}
                  color={isActive ? 'fg.inverted' : 'fg.secondary'}
                  borderColor={'border.strong'}
                  fontWeight={'normal'}
                  leftIcon={icon}
                  rightIcon={<ChevronDownIcon />}
                  maxW={'14rem'}
                  _hover={{ bg: isActive ? 'bg.invertedHover' : 'bg.subtle' }}
                  _active={{ bg: isActive ? 'bg.invertedHover' : 'bg.muted' }}
                  >
        <Text as={'span'} noOfLines={1}>{selectedLabel ?? label}</Text>
      </MenuButton>
      <Portal>
        <MenuList fontSize={'sm'} maxH={'60vh'} overflowY={'auto'} zIndex={'popover'}>
          {children}
        </MenuList>
      </Portal>
    </Menu>
  );
}

export function EventFilterBar({
  selectedGroup,
  selectedGroupName,
  selectedGroupImageUrl,
  selectedKeyword,
  selectedArea,
  onGroupSelect,
  onKeywordSelect,
  onAreaSelect,
  groupSelectorItems,
  keywordCounts,
  areaCounts,
  isLoading,
  errorMessage,
}: EventFilterBarProps) {
  const now = useSyncExternalStore(subscribeNow, getNow);
  const trackingData = useSyncExternalStore(subscribeTrackingData, getTrackingDataSnapshot);
  const { isOpen, onOpen, onClose } = useDisclosure();

  if (isLoading || errorMessage) {
    return null;
  }

  // 選んでいる条件が候補に無いとき(星の絞り込みと重ねて0件になったときなど)も、
  // 選択中と分かり、押して外せるよう、0件の項目として末尾に足す
  const groupItems = selectedGroup && !groupSelectorItems.some((group) => group.key === selectedGroup)
    ? [...groupSelectorItems, { key: selectedGroup, name: selectedGroupName ?? selectedGroup, imageUrl: selectedGroupImageUrl, events: [] }]
    : groupSelectorItems;
  const keywordItems: [string, number][] = selectedKeyword && !keywordCounts.some(([keyword]) => keyword === selectedKeyword)
    ? [...keywordCounts, [selectedKeyword, 0]]
    : keywordCounts;
  const groups = groupItems.map((group) => ({
    ...group,
    badge: getGroupBadge(group.events, now, trackingData),
  }));
  const selectedGroupLabel = selectedGroup
    ? (groups.find((group) => group.key === selectedGroup)?.name ?? selectedGroup)
    : null;
  const selectedAreaLabel = selectedArea ? AREA_LABELS[selectedArea] : null;
  const activeType: FilterType | null = selectedGroup ? 'group' : selectedKeyword ? 'keyword' : selectedArea ? 'area' : null;

  const select = (type: FilterType, value: string | null) => {
    onClose();
    if (type === 'group') {
      onGroupSelect(value);
    } else if (type === 'keyword') {
      onKeywordSelect(value);
    } else {
      onAreaSelect(value);
    }
  };
  const toggle = (type: FilterType, value: string, current: string | null) => {
    select(type, current === value ? null : value);
  };
  const clearItem = (type: FilterType) => (
    activeType === type ? (
      <MenuItem key={'clear'} onClick={() => select(type, null)} color={'fg.muted'}>
        すべて表示
      </MenuItem>
    ) : null
  );
  const checkIcon = (isSelected: boolean) => (
    <Box as={FiCheck} visibility={isSelected ? 'visible' : 'hidden'} aria-hidden />
  );

  const chip = (key: string, label: string, isSelected: boolean, onClick: () => void, isDisabled = false) => (
    <WrapItem key={key}>
      <Button size={'sm'}
              borderRadius={'full'}
              fontWeight={'normal'}
              variant={'outline'}
              bg={isSelected ? 'bg.inverted' : 'bg.surface'}
              color={isSelected ? 'fg.inverted' : 'fg.secondary'}
              borderColor={isSelected ? 'bg.inverted' : 'border.strong'}
              isDisabled={isDisabled}
              onClick={onClick}
              >
        {label}
      </Button>
    </WrapItem>
  );

  return (
    <>
      {/* 3つのメニューを並べるのは、本文の列に余裕がある幅だけ。lg 以上は
          右にサイドバーが出て列が狭くなるため、xl までは1つのボタンにまとめる。 */}
      <HStack spacing={'2'} display={FILTER_MENUS_DISPLAY}>
        <FilterMenu label={'コミュニティ'} icon={<FiUsers />} selectedLabel={selectedGroupLabel}>
          <>{clearItem('group')}</>
          <>
            {groups.map((group) => (
              <MenuItem key={group.key}
                        onClick={() => toggle('group', group.key, selectedGroup)}
                        fontWeight={selectedGroup === group.key ? 'bold' : 'normal'}
                        >
                <HStack spacing={'3'} w={'100%'}>
                  {checkIcon(selectedGroup === group.key)}
                  <CommunityLogo imageUrl={group.imageUrl} name={group.name} size={28} />
                  <Text noOfLines={1} flex={'1'}>{group.name}</Text>
                  <GroupBadge type={group.badge} />
                  <Text color={'fg.subtle'} fontSize={'xs'}>{group.events.length}</Text>
                </HStack>
              </MenuItem>
            ))}
          </>
        </FilterMenu>
        <FilterMenu label={'キーワード'} icon={<FiTag />} selectedLabel={selectedKeyword}>
          <>{clearItem('keyword')}</>
          <>
            {keywordItems.map(([keyword, count]) => (
              <MenuItem key={keyword}
                        onClick={() => toggle('keyword', keyword, selectedKeyword)}
                        fontWeight={selectedKeyword === keyword ? 'bold' : 'normal'}
                        >
                <HStack spacing={'3'} w={'100%'}>
                  {checkIcon(selectedKeyword === keyword)}
                  <Text flex={'1'}>{keyword}</Text>
                  <Text color={'fg.subtle'} fontSize={'xs'}>{count}</Text>
                </HStack>
              </MenuItem>
            ))}
          </>
        </FilterMenu>
        <FilterMenu label={'エリア'} icon={<FiMapPin />} selectedLabel={selectedAreaLabel}>
          <>{clearItem('area')}</>
          <>
            {areaCounts.map(([area, count]) => (
              <MenuItem key={area}
                        onClick={() => toggle('area', area, selectedArea)}
                        isDisabled={count === 0 && selectedArea !== area}
                        fontWeight={selectedArea === area ? 'bold' : 'normal'}
                        >
                <HStack spacing={'3'} w={'100%'}>
                  {checkIcon(selectedArea === area)}
                  <Text flex={'1'}>{AREA_LABELS[area]}</Text>
                  <Text color={'fg.subtle'} fontSize={'xs'}>{count}</Text>
                </HStack>
              </MenuItem>
            ))}
          </>
        </FilterMenu>
      </HStack>

      <Button display={FILTER_BUTTON_DISPLAY}
              size={'sm'}
              borderRadius={'full'}
              variant={activeType ? 'solid' : 'outline'}
              bg={activeType ? 'bg.inverted' : 'bg.surface'}
              color={activeType ? 'fg.inverted' : 'fg.secondary'}
              borderColor={'border.strong'}
              fontWeight={'normal'}
              leftIcon={<FiFilter />}
              flexShrink={0}
              aria-label={'絞り込み'}
              // 360px 未満は見出しバーに収まらないため、アイコンだけにする。
              sx={{
                '@media screen and (max-width: 359px)': {
                  '& .chakra-button__icon': { marginEnd: 0 },
                  '& .filter-button-label': { display: 'none' },
                },
              }}
              onClick={onOpen}
              >
        <span className={'filter-button-label'}>絞り込み</span>
      </Button>
      <Drawer placement={'bottom'} isOpen={isOpen} onClose={onClose}>
        <DrawerOverlay />
        <DrawerContent borderTopRadius={'xl'} maxH={'85vh'}>
          <DrawerHeader borderBottomWidth={'1px'} fontSize={'md'}>
            <HStack>
              <Text flex={'1'}>絞り込み</Text>
              {activeType && (
                <Button size={'sm'} variant={'ghost'} fontWeight={'normal'} onClick={() => select(activeType, null)}>
                  解除
                </Button>
              )}
            </HStack>
          </DrawerHeader>
          <DrawerBody pb={'8'}>
            <Stack spacing={'5'}>
              <Stack spacing={'2'}>
                <Heading as={'h4'} fontSize={'sm'} color={'fg.muted'}>コミュニティ</Heading>
                <Stack spacing={'0'}>
                  {groups.map((group) => (
                    <Button key={group.key}
                            variant={'ghost'}
                            justifyContent={'flex-start'}
                            h={'auto'}
                            py={'2'}
                            px={'2'}
                            fontWeight={selectedGroup === group.key ? 'bold' : 'normal'}
                            bg={selectedGroup === group.key ? 'bg.muted' : undefined}
                            onClick={() => toggle('group', group.key, selectedGroup)}
                            >
                      <HStack spacing={'3'} w={'100%'}>
                        <CommunityLogo imageUrl={group.imageUrl} name={group.name} size={28} />
                        <Text noOfLines={1} flex={'1'} textAlign={'left'} whiteSpace={'normal'}>{group.name}</Text>
                        <GroupBadge type={group.badge} />
                      </HStack>
                    </Button>
                  ))}
                </Stack>
              </Stack>
              <Stack spacing={'2'}>
                <Heading as={'h4'} fontSize={'sm'} color={'fg.muted'}>キーワード</Heading>
                <Wrap spacing={'2'}>
                  {keywordItems.map(([keyword]) => chip(
                    keyword,
                    keyword,
                    selectedKeyword === keyword,
                    () => toggle('keyword', keyword, selectedKeyword),
                  ))}
                </Wrap>
              </Stack>
              <Stack spacing={'2'}>
                <Heading as={'h4'} fontSize={'sm'} color={'fg.muted'}>エリア</Heading>
                <Wrap spacing={'2'}>
                  {areaCounts.map(([area, count]) => chip(
                    area,
                    `${AREA_LABELS[area]} (${count})`,
                    selectedArea === area,
                    () => toggle('area', area, selectedArea),
                    count === 0 && selectedArea !== area,
                  ))}
                </Wrap>
              </Stack>
            </Stack>
          </DrawerBody>
        </DrawerContent>
      </Drawer>
    </>
  );
}
