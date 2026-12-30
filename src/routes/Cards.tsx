import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { Box, Button, Container, Flex, HStack, Input, LinkBox, LinkOverlay, Stack, Text } from '@chakra-ui/react';
import { SiteFooter, SiteHeader } from '../components/Site';
import { IntroCardAvatar } from '../components/IntroCardAvatar';
import { EmptyStateBox, PageIntro } from '../components/PageLayout';
import '../style.css';
import { buildReceivedCardPath, formatReceivedAt, loadReceivedCards, normalizeCardCode } from '../utils/introCardReceived';
import { CONTENT_MAX_W } from '../utils/layout';
import { useNoIndex } from '../utils/useNoIndex';
import { getReceivedAvatars } from '../utils/receivedAvatarStore';
import { SITE_NAME } from '../utils/site';

const CARD_MAX_W = '30rem';

// もらったカードの一覧(Issue #224)。もらった時刻の新しい順。
// 場所の名前は、カードを開いたときに覚えた名前を出す
function Cards() {
  useNoIndex();
  document.title = `もらったカード - ${SITE_NAME}`;
  const navigate = useNavigate();
  const [cards] = useState(() => loadReceivedCards());
  const [avatars, setAvatars] = useState<Map<string, string>>(new Map());

  useEffect(() => {
    let cancelled = false;
    getReceivedAvatars(cards.map((card) => card.code)).then((loaded) => {
      if (!cancelled) {
        setAvatars(loaded);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [cards]);
  const [codeInput, setCodeInput] = useState('');
  const code = normalizeCardCode(codeInput);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (code) {
      navigate(buildReceivedCardPath(code));
    }
  };

  return (
    <Box bg={'bg.page'} minH={'100vh'} isolation={'isolate'} display={'flex'} flexDirection={'column'}>
      <SiteHeader contentMaxW={CONTENT_MAX_W} />
      <Container maxW={CARD_MAX_W} px={'4'} pt={{ base: '6', md: '10' }} pb={'12'} flex={'1'}>
        <PageIntro title={'もらったカード'} />
        <Stack as={'main'} mt={'5'} spacing={'6'}>
          {cards.length === 0 ? (
            <EmptyStateBox mx={'0'}>まだありません</EmptyStateBox>
          ) : (
            <Stack as={'ul'} listStyleType={'none'} m={'0'} spacing={'2'}>
              {cards.map((card) => (
                <LinkBox as={'li'}
                         key={card.code}
                         bg={'bg.surface'}
                         border={'1px solid'}
                         borderColor={'border.default'}
                         borderRadius={'xl'}
                         p={'3'}
                         _hover={{ borderColor: 'border.strong', boxShadow: 'sm' }}
                         >
                  <Flex gap={'3'} align={'center'}>
                    <IntroCardAvatar name={card.name ?? ''} imageSrc={avatars.get(card.code) ?? null} size={10} />
                    <Box flex={'1'} minW={0}>
                      <LinkOverlay href={buildReceivedCardPath(card.code)} fontWeight={'bold'} color={'fg.default'} textDecoration={'none'} noOfLines={1}>
                        {card.name || 'なまえなし'}
                      </LinkOverlay>
                      <Text fontSize={'xs'} color={'fg.muted'} noOfLines={1}>
                        {formatReceivedAt(card.receivedAt)}{card.placeTitle && `・${card.placeTitle} の会場で`}
                      </Text>
                    </Box>
                  </Flex>
                </LinkBox>
              ))}
            </Stack>
          )}

          <HStack as={'form'} onSubmit={submit} spacing={'2'}>
            <Input value={codeInput}
                   onChange={(e) => setCodeInput(e.target.value)}
                   placeholder={'コード'}
                   aria-label={'カードのコード'}
                   autoCapitalize={'characters'}
                   autoComplete={'off'}
                   maxLength={8}
                   bg={'bg.surface'}
                   borderColor={'border.strong'}
                   letterSpacing={'0.2em'}
                   />
            <Button type={'submit'} variant={'primary'} isDisabled={!code} flexShrink={0}>開く</Button>
          </HStack>
        </Stack>
      </Container>
      <SiteFooter />
    </Box>
  );
}

export default Cards;
