import { useEffect, type ReactNode } from 'react';
import { Box, Container, Flex, LinkBox, LinkOverlay, SimpleGrid, Text } from '@chakra-ui/react';
import { FiArchive, FiBookOpen, FiCalendar, FiGrid, FiSearch } from 'react-icons/fi';
import { SiteHeader, SiteFooter } from '../components/Site';
import { PageIntro } from '../components/PageLayout';
import { useNoIndex } from '../utils/useNoIndex';
import { SEARCH_PATH } from '../utils/siteSearch';
import '../style.css';
import { CONTENT_MAX_W, MAIN_CONTENT_ID } from '../utils/layout';
import { VOICE_HEADING_PROPS } from '../voiceText';
import { REGION_NAME, SITE_NAME } from '../utils/site';

type Destination = { href: string; title: string; description: string; icon: ReactNode };

const DESTINATIONS: Destination[] = [
  { href: SEARCH_PATH, title: 'イベントを検索', description: '名前や場所、キーワードから探す', icon: <FiSearch size={20} /> },
  { href: '/', title: '今後の開催予定', description: `これから${REGION_NAME}で開かれるイベント`, icon: <FiCalendar size={20} /> },
  { href: '/groups', title: 'コミュニティ', description: `${REGION_NAME}で活動しているコミュニティ`, icon: <FiGrid size={20} /> },
  { href: '/events', title: 'イベントアーカイブ', description: '過去のイベントを年ごとに', icon: <FiArchive size={20} /> },
  { href: '/guide', title: 'はじめての方へ', description: 'このサイトの使い方と参加のしかた', icon: <FiBookOpen size={20} /> },
];

function NotFound() {
  useNoIndex();

  useEffect(() => {
    document.title = `ページが見つかりませんでした - ${SITE_NAME}`;
  }, []);

  return (
    <Box bg={'bg.page'} minH={'100vh'} isolation={'isolate'} display={'flex'} flexDirection={'column'}>
      <SiteHeader contentMaxW={CONTENT_MAX_W} />
      <Container maxW={CONTENT_MAX_W} px={'4'} pt={{ base: '6', md: '10' }}>
        <PageIntro title={'ページが見つかりませんでした'}
                   description={'URLが間違っているか、ページが移動・削除された可能性があります。下のページから探してみてください。'}
                   />
        <Box as={'main'} id={MAIN_CONTENT_ID} mt={{ base: '6', md: '8' }}>
          <SimpleGrid as={'ul'} listStyleType={'none'} m={'0'} columns={{ base: 1, md: 2 }} spacing={{ base: '2.5', md: '4' }}>
            {DESTINATIONS.map((destination, index) => (
              <LinkBox as={'li'}
                       key={destination.href}
                       data-group
                       // 数が奇数なので、いちばん試してほしい検索を横いっぱいにする
                       gridColumn={{ md: index === 0 ? 'span 2' : undefined }}
                       bg={'bg.surface'}
                       border={'1px solid'}
                       borderColor={'border.default'}
                       borderRadius={'xl'}
                       p={{ base: '4', md: '5' }}
                       transition={'box-shadow 150ms ease-out, border-color 150ms ease-out'}
                       _hover={{ boxShadow: 'md', borderColor: 'border.strong' }}
                       >
                <Flex gap={'3'} align={'center'}>
                  <Flex boxSize={'10'} flexShrink={0} align={'center'} justify={'center'} borderRadius={'lg'} bg={'bg.primarySubtle'} color={'fg.primary'} aria-hidden>
                    {destination.icon}
                  </Flex>
                  <Box minW={0}>
                    <LinkOverlay href={destination.href}
                                 fontSize={'md'}
                                 fontWeight={'bold'}
                                 color={'fg.default'}
                                 textDecoration={'none'}
                                 _groupHover={{ color: 'fg.primary' }}
                                 {...VOICE_HEADING_PROPS}
                                 >
                      {destination.title}
                    </LinkOverlay>
                    <Text fontSize={'sm'} color={'fg.muted'}>{destination.description}</Text>
                  </Box>
                </Flex>
              </LinkBox>
            ))}
          </SimpleGrid>
        </Box>
      </Container>
      <SiteFooter />
    </Box>
  );
}

export default NotFound;
