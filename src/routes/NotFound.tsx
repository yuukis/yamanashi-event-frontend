import { useEffect, type ReactNode } from 'react';
import { Box, Container, Flex, LinkBox, LinkOverlay, SimpleGrid, Text } from '@chakra-ui/react';
import { FiArchive, FiBookOpen, FiCalendar, FiGrid } from 'react-icons/fi';
import { SiteHeader, SiteFooter } from '../components/Site';
import { PageIntro } from '../components/PageLayout';
import '../style.css';
import { CONTENT_MAX_W } from '../utils/layout';
import { VOICE_HEADING_PROPS } from '../voiceText';

type Destination = { href: string; title: string; description: string; icon: ReactNode };

const DESTINATIONS: Destination[] = [
  { href: '/', title: '今後の開催予定', description: 'これから山梨で開かれるイベント', icon: <FiCalendar size={20} /> },
  { href: '/groups', title: 'コミュニティ', description: '山梨で活動しているコミュニティ', icon: <FiGrid size={20} /> },
  { href: '/events', title: 'イベントアーカイブ', description: '過去のイベントを年ごとに', icon: <FiArchive size={20} /> },
  { href: '/guide', title: 'はじめての方へ', description: 'このサイトの使い方と参加のしかた', icon: <FiBookOpen size={20} /> },
];

// 本番では存在しない URL にも 200 で index.html が返るので、検索エンジンに載らないよう noindex を出す。
function useNoIndex() {
  useEffect(() => {
    const meta = document.createElement('meta');
    meta.name = 'robots';
    meta.content = 'noindex';
    document.head.appendChild(meta);
    return () => meta.remove();
  }, []);
}

function NotFound() {
  useNoIndex();

  useEffect(() => {
    document.title = 'ページが見つかりませんでした - Yamanashi Developer Hub';
  }, []);

  return (
    <Box bg={'bg.page'} w={'100vw'} minH={'100vh'} isolation={'isolate'}>
      <SiteHeader contentMaxW={CONTENT_MAX_W} />
      <Container maxW={CONTENT_MAX_W} px={'4'} pt={{ base: '6', md: '10' }}>
        <PageIntro title={'ページが見つかりませんでした'}
                   description={'URLが間違っているか、ページが移動・削除された可能性があります。下のページから探してみてください。'}
                   />
        <Box as={'main'} mt={{ base: '6', md: '8' }}>
          <SimpleGrid as={'ul'} listStyleType={'none'} m={'0'} columns={{ base: 1, md: 2 }} spacing={{ base: '2.5', md: '4' }}>
            {DESTINATIONS.map((destination) => (
              <LinkBox as={'li'}
                       key={destination.href}
                       data-group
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
        <SiteFooter />
      </Container>
    </Box>
  );
}

export default NotFound;
