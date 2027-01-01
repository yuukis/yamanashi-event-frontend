import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent, type ReactNode } from 'react';
import {
  AlertDialog,
  AlertDialogBody,
  AlertDialogContent,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogOverlay,
  Box,
  Button,
  Checkbox,
  Container,
  Heading,
  HStack,
  IconButton,
  Input,
  Stack,
  Text,
  useToast,
} from '@chakra-ui/react';
import { QRCodeSVG } from 'qrcode.react';
import { FiCheck, FiCopy, FiStar } from 'react-icons/fi';
import { PiIdentificationCardBold } from 'react-icons/pi';
import { SiteFooter, SiteHeader } from '../components/Site';
import { PageBreadcrumb } from '../components/PageBreadcrumb';
import { PageIntro } from '../components/PageLayout';
import { CardStackIcon } from '../components/IntroCardStage';
import { useFixedHeaderBoundary } from '../utils/headerHooks';
import { CONTENT_MAX_W } from '../utils/layout';
import { getMarkedEventsSnapshot, isLocalStorageAvailable, MARKED_EVENTS_STORAGE_KEY, subscribeMarkedEvents } from '../utils/markedEventsStore';
import { INTRO_CARD_STORAGE_KEY, loadIntroCard } from '../utils/introCardStore';
import { loadReceivedCards, RECEIVED_CARDS_STORAGE_KEY } from '../utils/introCardReceived';
import { SITE_NAME, SITE_URL, SYNC_PATH } from '../utils/site';
import { SYNC_API_ORIGIN } from '../utils/syncOrigin';
import { createSyncCode, fetchSyncData, mergeSyncDataAndNotify, SYNC_QUERY_PARAM, type SyncIssueResult } from '../utils/sync';
import { buildSyncCardsPayload } from '../utils/syncCards';
import { useNoIndex } from '../utils/useNoIndex';
import { clearDeviceData, hasDeviceDataBesides, takeDeviceClearedFlag } from '../utils/clearDeviceData';
import { VOICE_HEADING_PROPS } from '../voiceText';
import '../style.css';

type SendKey = 'marked' | 'card' | 'received';
type SendItem = { key: SendKey; icon: ReactNode; label: string; value: string };

// 送る一覧に並ぶ記録の置き場所(中身があるかは一覧で分かる)
const SEND_LIST_STORAGE_KEYS = [MARKED_EVENTS_STORAGE_KEY, INTRO_CARD_STORAGE_KEY, RECEIVED_CARDS_STORAGE_KEY];

// 名刺は localStorage を直接読むので、取り込んだあとに読み直す
function readCards() {
  const card = loadIntroCard();
  return { cardName: card ? (card.name || 'なまえなし') : null, receivedCount: loadReceivedCards().length };
}

function SectionHeading({ children }: { children: ReactNode }) {
  return <Heading as={'h2'} size={'md'} {...VOICE_HEADING_PROPS} color={'fg.default'}>{children}</Heading>;
}

function ErrorText({ children }: { children: ReactNode }) {
  return <Text fontSize={'sm'} color={'red.600'} _dark={{ color: 'red.300' }} role={'alert'}>{children}</Text>;
}

// 星とイベント名刺を、QR コードかコードで別の端末へ引き継ぐ(はじめての方へ・フッター・もらった名刺の一覧から入る)
function SyncPage() {
  useNoIndex();
  const headerBoundaryRef = useFixedHeaderBoundary<HTMLDivElement>();
  const toast = useToast();
  const [isStorageAvailable] = useState(isLocalStorageAvailable);
  // 消すのは引き継ぎのサーバーが無くてもできるので、送る・受け取るだけをこちらで分ける
  const isSyncAvailable = Boolean(SYNC_API_ORIGIN) && isStorageAvailable;
  const markedCount = Object.keys(useSyncExternalStore(subscribeMarkedEvents, getMarkedEventsSnapshot).records).length;
  const [cards, setCards] = useState(readCards);

  const [isIssuing, setIsIssuing] = useState(false);
  const [issued, setIssued] = useState<SyncIssueResult | null>(null);
  const [issueError, setIssueError] = useState('');
  const [isCodeCopied, setIsCodeCopied] = useState(false);
  const copyTimeoutRef = useRef<number | null>(null);

  // 送らないことにしたもの。はじめは全部送る
  const [unpicked, setUnpicked] = useState<ReadonlySet<SendKey>>(new Set());

  const [redeemInput, setRedeemInput] = useState('');
  const [isRedeeming, setIsRedeeming] = useState(false);
  const [redeemError, setRedeemError] = useState('');

  // 送る一覧に出ないもの(年まとめの設定など)が残っているか
  const [hasHiddenData, setHasHiddenData] = useState(() => hasDeviceDataBesides(SEND_LIST_STORAGE_KEYS));
  const [isClearOpen, setIsClearOpen] = useState(false);
  const [isClearing, setIsClearing] = useState(false);
  const cancelClearRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    document.title = `端末の引き継ぎ - ${SITE_NAME}`;
    return () => {
      if (copyTimeoutRef.current !== null) {
        window.clearTimeout(copyTimeoutRef.current);
      }
    };
  }, []);

  // 消したあとは読み込み直すので、知らせは読み込み直した画面で出す
  useEffect(() => {
    if (takeDeviceClearedFlag()) {
      toast({ title: 'この端末の記録を消しました', status: 'success', duration: 3000, isClosable: true });
    }
  }, [toast]);

  // 0件のものは並べない
  const items = ([
    markedCount > 0 ? { key: 'marked', icon: <FiStar size={18} />, label: '星', value: `${markedCount}件` } : null,
    cards.cardName !== null ? { key: 'card', icon: <PiIdentificationCardBold size={18} />, label: '自分の名刺', value: cards.cardName } : null,
    cards.receivedCount > 0 ? { key: 'received', icon: <CardStackIcon />, label: 'もらった名刺', value: `${cards.receivedCount}枚` } : null,
  ] as (SendItem | null)[]).filter((item): item is SendItem => item !== null);
  const pickedItems = items.filter((item) => !unpicked.has(item.key));

  const togglePicked = (key: SendKey) => {
    setUnpicked((previous) => {
      const next = new Set(previous);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }
      return next;
    });
    // 出しているコードの中身と、選んでいるものがずれないようにする
    setIssued(null);
  };

  const handleIssue = async () => {
    if (isRedeeming) {
      return;
    }
    setIsIssuing(true);
    setIssueError('');
    try {
      const isPicked = (key: SendKey) => pickedItems.some((item) => item.key === key);
      const uids = isPicked('marked') ? Object.keys(getMarkedEventsSnapshot().records) : [];
      setIssued(await createSyncCode(uids, await buildSyncCardsPayload({ card: isPicked('card'), received: isPicked('received') })));
    } catch (err) {
      setIssueError(err instanceof Error ? err.message : String(err));
    } finally {
      setIsIssuing(false);
    }
  };

  const handleCopyCode = () => {
    if (!issued || !navigator.clipboard?.writeText) {
      return;
    }
    navigator.clipboard.writeText(issued.code).then(() => {
      setIsCodeCopied(true);
      if (copyTimeoutRef.current !== null) {
        window.clearTimeout(copyTimeoutRef.current);
      }
      copyTimeoutRef.current = window.setTimeout(() => {
        setIsCodeCopied(false);
        copyTimeoutRef.current = null;
      }, 1500);
    }).catch(() => {});
  };

  const handleRedeem = async (e: FormEvent) => {
    e.preventDefault();
    const code = redeemInput.trim();
    // 発行の途中に取り込むと、届いたコードに取り込んだ分が入らない
    if (!code || isIssuing) {
      return;
    }
    setIsRedeeming(true);
    setRedeemError('');
    try {
      mergeSyncDataAndNotify(await fetchSyncData(code), toast);
      setRedeemInput('');
      setCards(readCards());
      setHasHiddenData(hasDeviceDataBesides(SEND_LIST_STORAGE_KEYS));
      // 中身が変わったので、出しているコードは古くなる
      setIssued(null);
    } catch (err) {
      setRedeemError(err instanceof Error ? err.message : String(err));
    } finally {
      setIsRedeeming(false);
    }
  };

  const handleClear = async () => {
    setIsClearing(true);
    try {
      await clearDeviceData();
    } catch {
      // 消せるものは消しているので、読み込み直して残ったものを見せる
    }
    // ★などは画面の中でも覚えているので、読み込み直してまっさらにする
    window.location.reload();
  };

  const syncUrl = issued ? `${SITE_URL}/?${SYNC_QUERY_PARAM}=${encodeURIComponent(issued.code)}` : '';

  return (
    <Box bg={'bg.page'} minH={'100vh'} isolation={'isolate'} display={'flex'} flexDirection={'column'}>
      <SiteHeader contentMaxW={CONTENT_MAX_W} />
      <PageBreadcrumb maxW={CONTENT_MAX_W} items={[{ label: '端末の引き継ぎ', href: SYNC_PATH }]} />
      <Container maxW={CONTENT_MAX_W} px={'4'} pt={{ base: '3', md: '4' }}>
        <PageIntro title={'端末の引き継ぎ'} description={'星とイベント名刺は、この端末のブラウザに保存されています。'} />
      </Container>
      <Container maxW={'40rem'} px={'4'} pt={'8'} pb={'16'} flex={'1'}>
        <Box ref={headerBoundaryRef} />
        {!isStorageAvailable ? (
          <Text as={'main'} color={'fg.muted'}>このブラウザでは記録を保存できないため、引き継ぎは使えません。</Text>
        ) : (
          <Stack as={'main'} spacing={'10'}>
            {!isSyncAvailable ? (
              <Text color={'fg.muted'}>いまは引き継ぎを使えません。</Text>
            ) : (
              <>
              <Stack as={'section'} spacing={'3'} aria-labelledby={'sync-send'}>
                <Box id={'sync-send'}><SectionHeading>この端末から送る</SectionHeading></Box>
                {items.length > 0 ? (
                  // 行ごとに送るかを選べる(押せる行なので、枠線のある白い面にする)
                  <Stack as={'ul'} listStyleType={'none'} m={'0'} spacing={'0'} bg={'bg.surface'} border={'1px solid'} borderColor={'border.default'} borderRadius={'xl'} px={'4'} py={'1'}>
                    {items.map((item, i) => (
                      <Box as={'li'} key={item.key} borderTop={i > 0 ? '1px solid' : undefined} borderColor={'border.default'}>
                        <Checkbox colorScheme={'primary'}
                                  size={'lg'}
                                  isChecked={!unpicked.has(item.key)}
                                  // 発行の途中で選び直すと、外したものが届いたコードに入ってしまう
                                  isDisabled={isIssuing}
                                  onChange={() => togglePicked(item.key)}
                                  w={'full'}
                                  py={'3'}
                                  sx={{
                                    '.chakra-checkbox__label': { flex: '1', minW: 0, ml: '3' },
                                    // 主ボタンと同じ濃い色にそろえる(colorScheme の 500 は淡すぎる)
                                    '.chakra-checkbox__control[data-checked], .chakra-checkbox__control[data-checked][data-hover]': { bg: 'fg.primary', borderColor: 'fg.primary', color: 'bg.surface' },
                                  }}
                                  >
                          {/* 送らない行は淡くして、送るものとの違いが一目で分かるようにする */}
                          <HStack spacing={'3'} opacity={unpicked.has(item.key) ? 0.45 : 1} transition={'opacity 0.15s'}>
                            <Box color={'fg.primary'} aria-hidden>{item.icon}</Box>
                            <Text flex={'1'} fontSize={'md'} color={'fg.default'}>{item.label}</Text>
                            <Text fontSize={'md'} fontWeight={'bold'} color={'fg.default'} noOfLines={1} maxW={'60%'}>{item.value}</Text>
                          </HStack>
                        </Checkbox>
                      </Box>
                    ))}
                  </Stack>
                ) : (
                  <Text color={'fg.muted'}>送る記録がありません</Text>
                )}
                {issueError && <ErrorText>{issueError}</ErrorText>}
                {issued ? (
                  <Stack spacing={'3'} align={'center'} pt={'2'}>
                    {/* 読み取りに要る明るい余白(クワイエットゾーン)を兼ねるので、ダークモードでも白のままにする */}
                    <Box bg={'white'} p={'3'} borderRadius={'md'} border={'1px solid'} borderColor={'border.default'}>
                      <QRCodeSVG value={syncUrl} size={176} />
                    </Box>
                    <HStack>
                      <Text fontSize={'2xl'} fontWeight={'bold'} letterSpacing={'widest'} color={'fg.default'} data-testid={'sync-code'}>{issued.code}</Text>
                      <IconButton aria-label={'コードをコピー'}
                                  icon={isCodeCopied ? <FiCheck /> : <FiCopy />}
                                  size={'sm'}
                                  variant={'tool'}
                                  onClick={handleCopyCode}
                                  />
                    </HStack>
                    <Text fontSize={'sm'} color={'fg.muted'} textAlign={'center'}>
                      別の端末のカメラで QR コードを読むか、このページでコードを入れると取り込まれます(10分間有効)
                    </Text>
                  </Stack>
                ) : (
                  <Button variant={'primary'} size={'lg'} onClick={() => void handleIssue()} isLoading={isIssuing} isDisabled={pickedItems.length === 0 || isRedeeming}>
                    QR コードを出す
                  </Button>
                )}
              </Stack>

              <Stack as={'section'} spacing={'3'} aria-labelledby={'sync-receive'}>
                <Box id={'sync-receive'}><SectionHeading>前の端末から受け取る</SectionHeading></Box>
                <Text fontSize={'sm'} color={'fg.muted'}>前の端末の QR コードをカメラで読むか、コードを入れます。</Text>
                {redeemError && <ErrorText>{redeemError}</ErrorText>}
                <HStack as={'form'} onSubmit={(e) => void handleRedeem(e)}>
                  <Input placeholder={'コード'}
                         aria-label={'コード'}
                         value={redeemInput}
                         onChange={(e) => setRedeemInput(e.target.value.toUpperCase())}
                         maxLength={6}
                         letterSpacing={'0.2em'}
                         autoComplete={'off'}
                         bg={'bg.surface'}
                         />
                  <Button type={'submit'} variant={'guide'} flexShrink={0} isLoading={isRedeeming} isDisabled={!redeemInput.trim() || isIssuing}>
                    取り込む
                  </Button>
                </HStack>
              </Stack>
              </>
            )}

            {/* 送る・受け取るとは働きが逆なので、区切り線で離して最後に置く */}
            <Stack as={'section'} spacing={'3'} aria-labelledby={'sync-clear'} borderTop={'1px solid'} borderColor={'border.default'} pt={'8'}>
              <Box id={'sync-clear'}><SectionHeading>この端末の記録を消す</SectionHeading></Box>
              <Text fontSize={'sm'} color={'fg.muted'}>端末を手放すときなどに、星・名刺・もらった名刺など、このサイトがこの端末に残した記録をすべて消します。</Text>
              <Box>
                <Button variant={'danger'} onClick={() => setIsClearOpen(true)} isDisabled={(items.length === 0 && !hasHiddenData) || isIssuing || isRedeeming}>
                  すべて消す
                </Button>
              </Box>
            </Stack>
          </Stack>
        )}
        <AlertDialog isOpen={isClearOpen} leastDestructiveRef={cancelClearRef} onClose={() => setIsClearOpen(false)} isCentered closeOnOverlayClick={!isClearing} closeOnEsc={!isClearing}>
          <AlertDialogOverlay />
          <AlertDialogContent mx={'4'} borderRadius={'2xl'}>
            <AlertDialogHeader fontSize={'lg'} {...VOICE_HEADING_PROPS}>この端末の記録をすべて消しますか？</AlertDialogHeader>
            <AlertDialogBody fontSize={'sm'} color={'fg.secondary'}>
              元に戻せません。残したいものは、先に別の端末へ送っておいてください。
            </AlertDialogBody>
            <AlertDialogFooter gap={'2'}>
              <Button ref={cancelClearRef} variant={'ghost'} borderRadius={'full'} onClick={() => setIsClearOpen(false)} isDisabled={isClearing}>やめる</Button>
              <Button colorScheme={'red'} borderRadius={'full'} onClick={() => void handleClear()} isLoading={isClearing}>消す</Button>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </Container>
      <SiteFooter />
    </Box>
  );
}

export default SyncPage;
