import { useEffect } from 'react';
import type { ReactNode } from 'react';
import {
  Accordion,
  AccordionButton,
  AccordionIcon,
  AccordionItem,
  AccordionPanel,
  Box,
  Button,
  Center,
  Container,
  Flex,
  Heading,
  HStack,
  Link,
  ListItem,
  OrderedList,
  SimpleGrid,
  Stack,
  Text,
  UnorderedList,
  Wrap,
} from '@chakra-ui/react';
import { ExternalLinkIcon } from '@chakra-ui/icons';
import { FaXTwitter } from 'react-icons/fa6';
import { PiIdentificationCardBold } from 'react-icons/pi';
import { FiArchive, FiArrowRight, FiBell, FiCalendar, FiGrid, FiMail, FiMonitor, FiSearch, FiSmartphone, FiStar } from 'react-icons/fi';
import { SiteHeader, SiteFooter } from '../components/Site';
import { useFixedHeaderBoundary } from '../utils/headerHooks';
import { PageBreadcrumb } from '../components/PageBreadcrumb';
import { PageIntro } from '../components/PageLayout';
import { SEARCH_PATH } from '../utils/siteSearch';
import { withMarkedFilterParam } from '../utils/markedFilter';
import '../style.css';
import { CONTENT_MAX_W } from '../utils/layout';
import { SLIDES_PATH } from '../utils/slides';
import { CUSTOMIZE_GUIDE_URL, GUIDE_SYNC_ANCHOR, ICAL_URL, NOTIFY_ORIGIN, OPERATOR_NAME, OPERATOR_PROFILE_URL, OPERATOR_X_URL, PREFECTURE_NAME, REGION_NAME, SITE_NAME, SOURCE_REPOSITORY_URL, SYNC_ORIGIN, SYNC_PATH, X_ACCOUNT, X_ACCOUNT_URL } from '../utils/site';
import { INTRO_CARD_PATH, isIntroCardShareAvailable } from '../utils/introCardShare';
import { VOICE_HEADING_PROPS } from '../voiceText';

// 押せる行を並べた一覧(よくある質問・使い方)。行を押せるので、枠線のある白い面にする
const CARD_PROPS = {
  bg: 'bg.surface',
  border: '1px solid',
  borderColor: 'border.default',
  borderRadius: 'xl',
} as const;

// 押せない読むための囲み(ステップ・運営している方へ・このサイトについて)。
// 枠は押せるものにだけ付ける決まりなので、枠線なしの淡い地にする
const TINT_PROPS = {
  bg: 'bg.tint',
  borderRadius: 'xl',
} as const;

// 新しいイベントの受け取り方。使わない機能(site.config.ts)の案内は出さない
const SUBSCRIBE_GUIDE_TEXT = [
  NOTIFY_ORIGIN && ICAL_URL
    ? '画面上部のベルからブラウザの通知を、その隣のカレンダーのボタンから Google・Apple・Outlook のカレンダーへの登録を設定できます。'
    : null,
  NOTIFY_ORIGIN && !ICAL_URL ? '画面上部のベルからブラウザの通知を設定できます。' : null,
  !NOTIFY_ORIGIN ? '画面上部のベルに、新しく登録されたイベントが出ます。' : null,
  !NOTIFY_ORIGIN && ICAL_URL ? 'カレンダーのボタンから Google・Apple・Outlook のカレンダーへの登録を設定できます。' : null,
  X_ACCOUNT ? 'X でもお知らせしています。' : null,
].filter(Boolean).join('');

type Faq = { question: string; answer: ReactNode };

// 参加の条件や進め方は各コミュニティが決めているため、答えは言い切らず、イベントページや主催者の案内へつなぐ。
const FAQS: Faq[] = [
  {
    question: '初めてでも参加できますか？',
    answer: '参加できる人や前提となる知識は、イベントごとに主催のコミュニティが決めています。イベントページの説明や対象者の欄を確認してください。初めての人に向けたイベントもあります。',
  },
  {
    question: '話を聞くだけの参加でもいいですか？',
    answer: '発表を聞く会、各自が作業をする「もくもく会」、話し合う会など、進め方はイベントによってさまざまです。どう参加すればよいかは、イベントページの説明を見るか、主催のコミュニティに聞いてみてください。',
  },
  {
    question: '参加費はかかりますか？',
    answer: 'イベントごとに違います。参加費や支払い方法はイベントページで確認してください。',
  },
  {
    question: 'オンラインで参加できるイベントはありますか？',
    answer: 'あります。開催予定の一覧では、エリアの絞り込みで「オンライン」を選べます。開催方法の詳しい案内はイベントページで確認してください。',
  },
  {
    question: '申し込みや問い合わせはこのサイトでできますか？',
    answer: `できません。このサイトは、${REGION_NAME}のITイベントの情報を集めて紹介しているだけです。申し込み・キャンセル・問い合わせは、各イベントのページから主催のコミュニティへお願いします。`,
  },
];

function GuideSection({ id, title, description, children }: { id: string; title: string; description?: string; children: ReactNode }) {
  return (
    <Box as={'section'} aria-labelledby={id} px={{ base: '4', md: '0' }}>
      <Heading as={'h2'} id={id} size={{ base: 'md', md: 'lg' }} {...VOICE_HEADING_PROPS} color={'fg.default'}>{title}</Heading>
      {description && <Text fontSize={'sm'} color={'fg.muted'} mt={'1'}>{description}</Text>}
      <Box mt={'4'}>{children}</Box>
    </Box>
  );
}

function TextLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href}
          display={'inline-flex'}
          alignItems={'center'}
          gap={'1'}
          fontSize={'sm'}
          fontWeight={'bold'}
          color={'fg.primary'}
          textDecoration={'none'}
          whiteSpace={'nowrap'}
          >
      {children} <FiArrowRight aria-hidden />
    </Link>
  );
}

function ExternalTextLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} isExternal color={'fg.primary'}>
      {children}<ExternalLinkIcon mx={'2px'} aria-hidden />
    </Link>
  );
}

function Step({ number, title, children, action }: { number: number; title: string; children: ReactNode; action?: ReactNode }) {
  return (
    <ListItem {...TINT_PROPS} p={{ base: '4', md: '5' }} display={'flex'} flexDirection={'column'} gap={'2'}>
      <HStack spacing={'3'} align={'center'}>
        <Center boxSize={'7'} flexShrink={0} borderRadius={'full'} bg={'primary.900'} color={'white'} fontSize={'sm'} fontWeight={'bold'} aria-hidden>
          {number}
        </Center>
        <Heading as={'h3'} size={'sm'} {...VOICE_HEADING_PROPS} color={'fg.default'} lineHeight={'short'}>
          <Box as={'span'} position={'absolute'} w={'1px'} h={'1px'} overflow={'hidden'} clipPath={'inset(50%)'}>{`ステップ${number}: `}</Box>
          {title}
        </Heading>
      </HStack>
      <Text fontSize={'sm'} color={'fg.muted'} lineHeight={'tall'}>{children}</Text>
      {action && <Box mt={'auto'} pt={'1'}>{action}</Box>}
    </ListItem>
  );
}

function UsageRow({ id, icon, title, link, children, actions }: {
  id?: string;
  icon: ReactNode;
  title: string;
  link?: ReactNode;
  children: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <ListItem id={id}
              display={'flex'}
              gap={'4'}
              alignItems={'flex-start'}
              py={'4'}
              borderTop={'1px solid'}
              borderColor={'border.default'}
              _first={{ borderTop: 'none' }}
              scrollMarginTop={'24'}
              >
      <Center boxSize={'10'} flexShrink={0} borderRadius={'lg'} bg={'bg.primarySubtle'} color={'fg.primary'} aria-hidden>
        {icon}
      </Center>
      <Box flex={'1'} minW={0}>
        <Flex wrap={'wrap'} align={'baseline'} justify={'space-between'} columnGap={'4'} rowGap={'0.5'}>
          <Heading as={'h3'} size={'sm'} {...VOICE_HEADING_PROPS} color={'fg.default'}>{title}</Heading>
          {link}
        </Flex>
        <Text fontSize={'sm'} color={'fg.muted'} lineHeight={'tall'} mt={'1'}>{children}</Text>
        {actions && <Wrap spacing={'2'} mt={'3'} shouldWrapChildren>{actions}</Wrap>}
      </Box>
    </ListItem>
  );
}

// トップページの開催予定を、星を付けたイベントだけに絞り込んだもの
const MARKED_EVENTS_PATH = `/?${new URLSearchParams(withMarkedFilterParam({}, true))}`;

function Guide() {
  const headerBoundaryRef = useFixedHeaderBoundary<HTMLDivElement>();

  useEffect(() => {
    document.title = `はじめての方へ - ${SITE_NAME}`;
  }, []);

  return (
    <Box bg={'bg.page'} minH={'100vh'} isolation={'isolate'} display={'flex'} flexDirection={'column'}>
      <SiteHeader contentMaxW={CONTENT_MAX_W} />
      <PageBreadcrumb maxW={CONTENT_MAX_W} items={[{ label: 'はじめての方へ', href: '/guide' }]} />
      <Container maxW={CONTENT_MAX_W} px={'4'} pt={{ base: '3', md: '4' }}>
        <PageIntro title={'はじめての方へ'}
                   description={`${SITE_NAME} は、${PREFECTURE_NAME}内で開かれるIT勉強会や開発者向けイベントの情報を集めて紹介しているサイトです。イベントは、それぞれのコミュニティが企画・運営しています。`}
                   />
      </Container>

      <Container maxW={CONTENT_MAX_W} p={{ base: '0', md: '4' }} pt={{ base: '8', md: '8' }}>
        <Box ref={headerBoundaryRef} />
        <Stack as={'main'} spacing={{ base: '9', md: '12' }}>
          <GuideSection id={'guide-steps'} title={'イベントに参加するまで'}>
            <OrderedList styleType={'none'} m={'0'} display={'grid'} gridTemplateColumns={{ base: '1fr', md: 'repeat(3, minmax(0, 1fr))' }} gap={'3'}>
              <Step number={1} title={'イベントを探す'} action={<TextLink href={'/'}>開催予定を見る</TextLink>}>
                開催予定の一覧から、日付・エリア・コミュニティ・キーワードで絞り込めます。コミュニティから探すこともできます。
              </Step>
              <Step number={2} title={'イベントページで確認して申し込む'}>
                内容・対象・参加費・申し込み方法は、イベントごとに主催のコミュニティが決めています。各イベントのページ（connpass など）で確認してください。
              </Step>
              <Step number={3} title={'当日、参加する'}>
                持ち物や会場への入り方もイベントページに書かれています。分からないことは、主催のコミュニティに問い合わせてください。
              </Step>
            </OrderedList>
          </GuideSection>

          <GuideSection id={'guide-faq'}
                        title={'よくある質問'}
                        description={'参加の条件や進め方は、コミュニティやイベントごとに違います。迷ったときは、イベントページや主催のコミュニティの案内を優先してください。'}
                        >
            <Accordion allowMultiple defaultIndex={[0]} {...CARD_PROPS} px={{ base: '4', md: '5' }} py={'1'}>
              {FAQS.map((faq, index) => (
                <AccordionItem key={faq.question} borderTopWidth={index === 0 ? '0' : '1px'} borderBottomWidth={'0 !important'} borderColor={'border.default'}>
                  <AccordionButton px={'0'} py={'3.5'} gap={'3'} textAlign={'left'} _hover={{ bg: 'transparent' }}>
                    <Text as={'span'} flex={'1'} fontSize={'md'} fontWeight={'bold'} color={'fg.default'}>{faq.question}</Text>
                    <AccordionIcon color={'fg.subtle'} />
                  </AccordionButton>
                  <AccordionPanel px={'0'} pt={'0'} pb={'4'}>
                    <Text fontSize={'sm'} color={'fg.muted'} lineHeight={'tall'}>{faq.answer}</Text>
                  </AccordionPanel>
                </AccordionItem>
              ))}
            </Accordion>
          </GuideSection>

          <GuideSection id={'guide-usage'} title={'このサイトの使い方'}>
            <UnorderedList styleType={'none'} m={'0'} {...CARD_PROPS} px={{ base: '4', md: '5' }}>
              <UsageRow icon={<FiSearch size={20} />} title={'イベントを検索する'} link={<TextLink href={SEARCH_PATH}>検索</TextLink>}>
                イベント名・場所・コミュニティ・キーワードで、過去のイベントもまとめて探せます。画面上部の虫めがねからも開けます。
              </UsageRow>
              <UsageRow icon={<FiCalendar size={20} />} title={'開催予定を探す'} link={<TextLink href={'/'}>開催予定</TextLink>}>
                日付・エリア・コミュニティ・キーワードで絞り込めます。
              </UsageRow>
              <UsageRow icon={<FiGrid size={20} />} title={'コミュニティから探す'} link={<TextLink href={'/groups'}>コミュニティ</TextLink>}>
                最近の活動や次の予定から、雰囲気の合いそうなコミュニティを見つけられます。
              </UsageRow>
              <UsageRow icon={<FiStar size={20} />}
                        title={'気になるイベントに星を付ける'}
                        link={<TextLink href={MARKED_EVENTS_PATH}>星を付けたイベント</TextLink>}
                        >
                星を付けたイベントはあとでまとめて見られます。{!SYNC_ORIGIN && '星はこの端末のブラウザに保存されます。'}
              </UsageRow>
              {/* 名刺は★を付けた会から作るので、星の次に置く。名刺を見せられるサイトだけに出す */}
              {isIntroCardShareAvailable() && (
                <UsageRow icon={<PiIdentificationCardBold size={20} />} title={'行ったイベントを名刺にする'} link={<TextLink href={INTRO_CARD_PATH}>イベント名刺</TextLink>}>
                  星を付けて参加したイベントが、名刺に並びます。会場で QR コードを見せ合うと、相手の名刺を受け取れます。
                </UsageRow>
              )}
              {/* 引き継ぎは星と名刺の両方を運ぶので、その2つの次に置く。前の案内の /guide#sync もここに着く */}
              {SYNC_ORIGIN && (
                <UsageRow id={GUIDE_SYNC_ANCHOR}
                          icon={<FiSmartphone size={20} />}
                          title={'別の端末で使う'}
                          link={<TextLink href={SYNC_PATH}>端末の引き継ぎ</TextLink>}
                          >
                  {isIntroCardShareAvailable() ? '星とイベント名刺' : '星'}は、この端末のブラウザに保存されます。機種変更のときや、パソコンとスマホで使い分けるときは、QR コードで引き継げます。
                </UsageRow>
              )}
              <UsageRow icon={<FiBell size={20} />}
                        title={'新しいイベントを受け取る'}
                        actions={X_ACCOUNT_URL ? (
                          <Button as={'a'}
                                  href={X_ACCOUNT_URL}
                                  target={'_blank'}
                                  rel={'noopener'}
                                  size={'xs'}
                                  variant={'tool'}
                                  leftIcon={<FaXTwitter />}
                                  >
                            @{X_ACCOUNT}
                          </Button>
                        ) : undefined}
                        >
                {SUBSCRIBE_GUIDE_TEXT}
              </UsageRow>
              <UsageRow icon={<FiArchive size={20} />} title={'過去のイベントをたどる'} link={<TextLink href={'/events'}>イベントアーカイブ</TextLink>}>
                このサイトに記録のあるイベントを、年ごとにさかのぼれます。
              </UsageRow>
            </UnorderedList>
          </GuideSection>

          <GuideSection id={'guide-organizers'} title={'コミュニティを運営している方へ'}>
            <SimpleGrid columns={{ base: 1, md: 3 }} spacing={'3'}>
              <Stack {...TINT_PROPS} p={{ base: '4', md: '5' }} spacing={'2'}>
                <HStack spacing={'2'} color={'fg.primary'}>
                  <FiMail size={20} aria-hidden />
                  <Heading as={'h3'} size={'sm'} {...VOICE_HEADING_PROPS} color={'fg.default'}>掲載・情報の修正について</Heading>
                </HStack>
                <Text fontSize={'sm'} color={'fg.muted'} lineHeight={'tall'}>
                  コミュニティやイベントの掲載、情報の修正・削除の相談は、運営者まで個別にご連絡ください。
                </Text>
                <Button as={'a'}
                        href={OPERATOR_X_URL}
                        target={'_blank'}
                        rel={'noopener'}
                        alignSelf={'flex-start'}
                        mt={'1'}
                        variant={'primary'}
                        leftIcon={<FaXTwitter />}
                        >
                  運営者に連絡する
                </Button>
              </Stack>
              <Stack {...TINT_PROPS} p={{ base: '4', md: '5' }} spacing={'2'}>
                <HStack spacing={'2'} color={'fg.primary'}>
                  <FiGrid size={20} aria-hidden />
                  <Heading as={'h3'} size={'sm'} {...VOICE_HEADING_PROPS} color={'fg.default'}>ブログパーツ</Heading>
                </HStack>
                <Text fontSize={'sm'} color={'fg.muted'} lineHeight={'tall'}>
                  コミュニティのサイトやブログに、イベント一覧・カレンダー・次回の予定を埋め込めます。
                </Text>
                <Button as={'a'}
                        href={'/widgets'}
                        alignSelf={'flex-start'}
                        mt={'1'}
                        variant={'guide'}
                        rightIcon={<FiArrowRight />}
                        >
                  ブログパーツを見る
                </Button>
              </Stack>
              <Stack {...TINT_PROPS} p={{ base: '4', md: '5' }} spacing={'2'}>
                <HStack spacing={'2'} color={'fg.primary'}>
                  <FiMonitor size={20} aria-hidden />
                  <Heading as={'h3'} size={'sm'} {...VOICE_HEADING_PROPS} color={'fg.default'}>スライドモード</Heading>
                </HStack>
                <Text fontSize={'sm'} color={'fg.muted'} lineHeight={'tall'}>
                  勉強会の休憩中や終了後に、これからの{REGION_NAME}のイベントをプロジェクターで流せます。参加申込の QR コードも表示します。
                </Text>
                <Button as={'a'}
                        href={SLIDES_PATH}
                        target={'_blank'}
                        rel={'noopener'}
                        alignSelf={'flex-start'}
                        mt={'1'}
                        variant={'guide'}
                        rightIcon={<FiArrowRight />}
                        >
                  スライドモードを開く
                </Button>
              </Stack>
            </SimpleGrid>
          </GuideSection>

          <GuideSection id={'guide-about'} title={'このサイトについて'}>
            <Box as={'dl'}
                 {...TINT_PROPS}
                 p={{ base: '4', md: '5' }}
                 display={'grid'}
                 gridTemplateColumns={{ base: '1fr', md: '8em minmax(0, 1fr)' }}
                 columnGap={'5'}
                 rowGap={{ base: '1', md: '3' }}
                 fontSize={'sm'}
                 lineHeight={'tall'}
                 >
              <Text as={'dt'} fontWeight={'bold'} color={'fg.default'}>運営</Text>
              <Text as={'dd'} color={'fg.muted'} mb={{ base: '2', md: '0' }}>
                <ExternalTextLink href={OPERATOR_PROFILE_URL}>{OPERATOR_NAME}</ExternalTextLink> が個人で運営しています。
              </Text>
              <Text as={'dt'} fontWeight={'bold'} color={'fg.default'}>情報の集め方</Text>
              <Text as={'dd'} color={'fg.muted'} mb={{ base: '2', md: '0' }}>
                connpass や、各コミュニティが公開しているカレンダーなどから集めています。最新の内容は各イベントのページで確認してください。
              </Text>
              <Text as={'dt'} fontWeight={'bold'} color={'fg.default'}>ご意見・不具合</Text>
              <Text as={'dd'} color={'fg.muted'} mb={{ base: '2', md: '0' }}>
                <ExternalTextLink href={SOURCE_REPOSITORY_URL}>GitHub</ExternalTextLink> または <ExternalTextLink href={OPERATOR_X_URL}>X</ExternalTextLink> からどうぞ。
              </Text>
              <Text as={'dt'} fontWeight={'bold'} color={'fg.default'}>ほかの地域で使う</Text>
              <Text as={'dd'} color={'fg.muted'}>
                このサイトと API のプログラムは公開しています。ほかの地域で同じようなサイトを作りたい方は、<ExternalTextLink href={CUSTOMIZE_GUIDE_URL}>移植の手引き</ExternalTextLink> をご覧ください。
              </Text>
            </Box>
          </GuideSection>
        </Stack>
      </Container>
      <SiteFooter />
    </Box>
  );
}

export default Guide;
