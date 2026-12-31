import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { FiArrowRight, FiSmartphone } from 'react-icons/fi';
import { Box, Button, Flex, HStack, Input, LinkBox, LinkOverlay, SimpleGrid, Stack, Text } from '@chakra-ui/react';
import { IntroCardAvatar } from '../components/IntroCardAvatar';
import { CardStackIcon, IntroCardStage, PaperCard, StageHeading, StageNote } from '../components/IntroCardStage';
import { VOICE_HEADING_PROPS, VOICE_TEXT_PROPS } from '../voiceText';
import '../style.css';
import { buildReceivedCardPath, formatCardDay, formatReceivedAt, loadReceivedCards, normalizeCardCode, receivedCardKey } from '../utils/introCardReceived';
import { useNoIndex } from '../utils/useNoIndex';
import { INTRO_CARD_PATH } from '../utils/introCardShare';
import { loadIntroCard } from '../utils/introCardStore';
import { getReceivedAvatars } from '../utils/receivedAvatarStore';
import { SITE_NAME, SYNC_PATH } from '../utils/site';
import { SYNC_API_ORIGIN } from '../utils/syncOrigin';

// もらったカードの一覧(Issue #224)。もらった時刻の新しい順。
// 場所の名前は、カードを開いたときに覚えた名前を出す
function Cards() {
  useNoIndex();
  document.title = `もらった名刺 - ${SITE_NAME}`;
  const navigate = useNavigate();
  const [cards] = useState(() => loadReceivedCards());
  const [hasMadeCard] = useState(() => loadIntroCard() !== null);
  const [avatars, setAvatars] = useState<Map<string, string>>(new Map());

  useEffect(() => {
    let cancelled = false;
    getReceivedAvatars(cards.map(receivedCardKey)).then((loaded) => {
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
      // 手で入れるのはコードだけ。日付は今日として開く(サーバーにはコードだけで聞くので、日をまたいでも読める)
      navigate(buildReceivedCardPath(formatCardDay(new Date()), code));
    }
  };

  return (
    <IntroCardStage>
      <Stack as={'main'} spacing={'7'}>
        <Stack spacing={'2'}>
          <StageHeading>もらった名刺</StageHeading>
          {cards.length > 0 && <StageNote>{cards.length}枚</StageNote>}
        </Stack>

        {cards.length === 0 ? (
          <Flex className={'ic-rise'} direction={'column'} align={'center'} justify={'center'} gap={'3'} minH={'12rem'} borderRadius={'2xl'} border={'2px dashed'} borderColor={'whiteAlpha.400'} bg={'whiteAlpha.50'}>
            <Box color={'whiteAlpha.600'}><CardStackIcon size={40} /></Box>
            <Text fontSize={'md'} {...VOICE_HEADING_PROPS} color={'white'}>まだありません</Text>
          </Flex>
        ) : (
          <SimpleGrid as={'ul'} listStyleType={'none'} m={'0'} columns={2} spacing={'3'}>
            {cards.map((card, index) => (
              <LinkBox as={'li'}
                       key={receivedCardKey(card)}
                       className={'ic-rise'}
                       style={{ animationDelay: `${Math.min(index, 8) * 0.05}s` }}
                       transition={'transform 0.15s'}
                       _hover={{ transform: 'translateY(-3px) rotate(-0.6deg)' }}
                       >
                <PaperCard h={'full'} bandHeight={'8'} boxShadow={'0 12px 30px rgba(5, 4, 25, 0.45)'}>
                  <Stack spacing={'1.5'} mt={'-5'}>
                    <Box alignSelf={'flex-start'} borderRadius={'full'} border={'3px solid white'} bg={'white'}>
                      <IntroCardAvatar name={card.name ?? ''} imageSrc={avatars.get(receivedCardKey(card)) ?? null} size={10} />
                    </Box>
                    <LinkOverlay href={buildReceivedCardPath(card.issuedOn, card.code)} fontWeight={'bold'} color={'fg.default'} textDecoration={'none'} noOfLines={1}>
                      {card.name || 'なまえなし'}
                    </LinkOverlay>
                    <Text fontSize={'xs'} color={'fg.muted'} lineHeight={'short'} noOfLines={3}>
                      {formatReceivedAt(card.receivedAt)}{card.placeTitle && `・${card.placeTitle} の会場で`}
                    </Text>
                  </Stack>
                </PaperCard>
              </LinkBox>
            ))}
          </SimpleGrid>
        )}

        <Stack spacing={'2'}>
          <Text as={'label'} htmlFor={'card-code'} fontSize={'sm'} {...VOICE_TEXT_PROPS} fontWeight={'medium'} color={'whiteAlpha.800'}>コードで開く</Text>
          <HStack as={'form'} onSubmit={submit} spacing={'2'}>
            <Input id={'card-code'}
                   value={codeInput}
                   onChange={(e) => setCodeInput(e.target.value)}
                   placeholder={'ABC234'}
                   aria-label={'名刺のコード'}
                   autoCapitalize={'characters'}
                   autoComplete={'off'}
                   maxLength={8}
                   bg={'whiteAlpha.100'}
                   borderColor={'whiteAlpha.400'}
                   color={'white'}
                   _placeholder={{ color: 'whiteAlpha.500' }}
                   focusBorderColor={'#ff9a8b'}
                   letterSpacing={'0.2em'}
                   fontWeight={'bold'}
                   />
            <Button type={'submit'} variant={'stage'} isDisabled={!code} flexShrink={0}>開く</Button>
          </HStack>
        </Stack>

        {/* トップページの「◯枚」から来た人も、自分の名刺へ進めるように(作る画面の「もらった名刺」と対) */}
        <Flex justify={'center'}>
          <Button as={'a'} href={INTRO_CARD_PATH} variant={'ghost'} color={'whiteAlpha.900'} fontWeight={'normal'} borderRadius={'full'} rightIcon={<FiArrowRight aria-hidden />}>
            {hasMadeCard ? '自分の名刺' : '自分の名刺を作る'}
          </Button>
        </Flex>
        {/* もらった名刺は、コードの期限が切れると取り直せない。端末を替えるときに移せるように */}
        {SYNC_API_ORIGIN && (cards.length > 0 || hasMadeCard) && (
          <Flex justify={'center'} mt={'-4'}>
            <Button as={'a'} href={SYNC_PATH} variant={'ghost'} size={'sm'} color={'whiteAlpha.800'} fontWeight={'normal'} borderRadius={'full'} leftIcon={<FiSmartphone aria-hidden />}>
              別の端末に移す
            </Button>
          </Flex>
        )}
      </Stack>
    </IntroCardStage>
  );
}

export default Cards;
