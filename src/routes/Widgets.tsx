import { useEffect, useMemo, useState } from 'react';
import { Box, Button, Container, Heading, HStack, Select, Stack, Text } from '@chakra-ui/react';
import { FiArrowRight, FiMonitor } from 'react-icons/fi';
import { SiteHeader, SiteFooter } from '../components/Site';
import { useFixedHeaderBoundary } from '../utils/headerHooks';
import { PageBreadcrumb } from '../components/PageBreadcrumb';
import { PageIntro } from '../components/PageLayout';
import { WidgetPartsSection } from '../components/WidgetPartsSection';
import type { WidgetDefinition } from '../components/WidgetPartsSection';
import '../style.css';
import { fetchEvents, fetchGroups } from '../utils/api';
import { buildListWidgetPath, buildNextEventWidgetPath } from '../utils/widgetPaths';
import { collectActiveGroupKeys, splitGroupsByActivity } from '../utils/groupActivity';
import { CONTENT_MAX_W } from '../utils/layout';
import { SLIDES_PATH } from '../utils/slides';
import type { ApiGroup } from '../types/events';
import { VOICE_HEADING_PROPS } from '../voiceText';

function Widgets() {
  const headerBoundaryRef = useFixedHeaderBoundary<HTMLDivElement>();
  const [groups, setGroups] = useState<ApiGroup[]>([]);
  const [activeGroupKeys, setActiveGroupKeys] = useState<Set<string>>(new Set());
  const [selectedGroupKey, setSelectedGroupKey] = useState('');
  const [selectedBannerGroupKey, setSelectedBannerGroupKey] = useState('');

  useEffect(() => {
    document.title = 'ブログパーツ - Yamanashi Developer Hub';
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetchGroups().then((response) => !cancelled && setGroups(response)).catch(() => undefined);
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetchEvents('group_key')
      .then((response) => !cancelled && setActiveGroupKeys(collectActiveGroupKeys(response.events)))
      .catch(() => undefined);
    return () => { cancelled = true; };
  }, []);

  const { activeGroups, inactiveGroups } = useMemo(
    () => splitGroupsByActivity(groups, activeGroupKeys),
    [groups, activeGroupKeys],
  );

  useEffect(() => {
    if (selectedBannerGroupKey || groups.length === 0) return;
    setSelectedBannerGroupKey((activeGroups[0] ?? inactiveGroups[0] ?? groups[0]).key);
  }, [groups, activeGroups, inactiveGroups, selectedBannerGroupKey]);

  const groupOptions = (
    <>
      {activeGroups.length > 0 && (
        <optgroup label={'イベント情報のあるコミュニティ'}>
          {activeGroups.map((group) => <option key={group.key} value={group.key}>{group.title}</option>)}
        </optgroup>
      )}
      {inactiveGroups.length > 0 && (
        <optgroup label={'その他のコミュニティ'}>
          {inactiveGroups.map((group) => <option key={group.key} value={group.key}>{group.title}</option>)}
        </optgroup>
      )}
    </>
  );

  const selectedGroup = groups.find((group) => group.key === selectedGroupKey);
  const listWidgetPath = buildListWidgetPath(selectedGroupKey);
  const selectedBannerGroup = groups.find((group) => group.key === selectedBannerGroupKey);
  const bannerWidgetPath = buildNextEventWidgetPath(selectedBannerGroupKey);

  const widgetDefinitions: WidgetDefinition[] = [
    {
      key: 'events',
      title: 'イベント一覧',
      description: '直近開催・終了したイベントを一覧表示。コミュニティで絞り込むこともできます。',
      previewPath: listWidgetPath,
      embedPath: listWidgetPath,
      iframeTitle: selectedGroup ? `${selectedGroup.title} イベント情報` : '山梨イベント情報',
      elementId: selectedGroup ? `yamanashi-hub-widget-events-${selectedGroup.key}` : 'yamanashi-hub-widget-events',
      controls: (
        <Select size={'sm'} aria-label={'プレビューするコミュニティを選択'} value={selectedGroupKey} onChange={(event) => setSelectedGroupKey(event.target.value)}>
          <option value={''}>すべてのイベント</option>
          {groupOptions}
        </Select>
      ),
    },
    {
      key: 'calendar',
      title: 'イベントカレンダー',
      description: 'イベントのある日がひと目で分かる月間カレンダーです。',
      previewPath: '/widget/calendar',
      embedPath: '/widget/calendar',
      iframeTitle: '山梨イベントカレンダー',
      elementId: 'yamanashi-hub-widget-calendar',
    },
    ...(selectedBannerGroupKey ? [{
      key: 'next-event',
      title: '次回イベント予定',
      description: 'コミュニティの次回予定をコンパクトなバナーで案内します。',
      previewPath: bannerWidgetPath,
      embedPath: bannerWidgetPath,
      iframeTitle: selectedBannerGroup ? `${selectedBannerGroup.title} 次回イベント予定` : '次回イベント予定',
      elementId: selectedBannerGroup ? `yamanashi-hub-widget-next-event-${selectedBannerGroup.key}` : 'yamanashi-hub-widget-next-event',
      fixedHeight: '96px',
      controls: (
        <Select size={'sm'} aria-label={'プレビューするコミュニティを選択'} value={selectedBannerGroupKey} onChange={(event) => setSelectedBannerGroupKey(event.target.value)}>
          {groupOptions}
        </Select>
      ),
    }] : []),
  ];

  return (
    <Box bg={'bg.page'} w={'100vw'} minH={'100vh'} isolation={'isolate'}>
      <SiteHeader contentMaxW={CONTENT_MAX_W} />
      <PageBreadcrumb maxW={CONTENT_MAX_W} items={[{ label: 'ブログパーツ', href: '/widgets' }]} />
      <Container maxW={CONTENT_MAX_W} px={'4'} pt={{ base: '3', md: '4' }}>
        <PageIntro title={'ブログパーツ'}
                   description={'コミュニティのサイトやブログに、山梨のイベント情報を埋め込めます。ブログパーツを選ぶと、プレビューと埋め込み用のコードを確認できます。'}
                   />
        <Box ref={headerBoundaryRef} />
        <Box as={'main'} mt={'6'} bg={'bg.surface'} border={'1px solid'} borderColor={'border.default'} borderRadius={'xl'} p={{ base: '4', md: '6' }}>
          <WidgetPartsSection widgets={widgetDefinitions} heading={''} description={''} />
        </Box>
        <Stack as={'aside'}
               mt={'4'}
               direction={{ base: 'column', md: 'row' }}
               align={{ base: 'flex-start', md: 'center' }}
               justify={'space-between'}
               spacing={'3'}
               bg={'bg.surface'}
               border={'1px solid'}
               borderColor={'border.default'}
               borderRadius={'xl'}
               p={{ base: '4', md: '5' }}
               >
          <Stack spacing={'1'}>
            <HStack spacing={'2'} color={'fg.primary'}>
              <FiMonitor size={20} aria-hidden />
              <Heading as={'h2'} size={'sm'} {...VOICE_HEADING_PROPS} color={'fg.default'}>イベント会場で投影するなら</Heading>
            </HStack>
            <Text fontSize={'sm'} color={'fg.muted'} lineHeight={'tall'}>
              スライドモードでは、これからのイベントと参加申込の QR コードを、プロジェクター向けの大きな表示で自動的に切り替えます。
            </Text>
          </Stack>
          <Button as={'a'}
                  href={SLIDES_PATH}
                  target={'_blank'}
                  rel={'noopener'}
                  flexShrink={0}
                  borderRadius={'full'}
                  variant={'outline'}
                  borderColor={'fg.primary'}
                  color={'fg.primary'}
                  rightIcon={<FiArrowRight />}
                  >
            スライドモードを開く
          </Button>
        </Stack>
        <SiteFooter />
      </Container>
    </Box>
  );
}

export default Widgets;
