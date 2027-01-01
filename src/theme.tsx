import { extendTheme, theme as chakraTheme, type StyleFunctionProps } from '@chakra-ui/react'
import { fixedColorMode } from './utils/colorMode'

const theme = extendTheme({
  config: {
    initialColorMode: fixedColorMode ?? 'system',
    useSystemColorMode: fixedColorMode === null,
    disableTransitionOnChange: true,
  },
  fonts: {
    heading: 'Roboto,sans-serif,-apple-system,BlinkMacSystemFont,"Segoe UI",Helvetica,Arial,sans-serif,"Apple Color Emoji","Segoe UI Emoji","Segoe UI Symbol"',
    body: 'Roboto, sans-serif,-apple-system,BlinkMacSystemFont,"Segoe UI",Helvetica,Arial,sans-serif,"Apple Color Emoji","Segoe UI Emoji","Segoe UI Symbol"',
    // 丸ゴシック。直接指定せず、src/voiceText.ts の VOICE_TEXT_PROPS(案内文など)を通して使う。
    voice: '"Zen Maru Gothic","Hiragino Maru Gothic ProN",-apple-system,BlinkMacSystemFont,"Segoe UI",Helvetica,Arial,sans-serif',
    // 見出し用。英数字は Nunito、日本語は Zen Maru Gothic で表示する。
    // Zen Maru Gothic の数字は細く縦長で、見出しの字間を詰めると窮屈になり、カードの日付(Nunito)とも形が揃わないため。
    voiceHeading: 'Nunito,"Zen Maru Gothic","Hiragino Maru Gothic ProN",-apple-system,BlinkMacSystemFont,"Segoe UI",Helvetica,Arial,sans-serif',
    // イベントカードと、同じ組み方の通知一覧の大きい日付(月/日)だけに使う。
    // コミュニティの棚の日付には使わない。
    // Nunito は太字しか読み込まないので、月と日の間の細い「/」は body(Roboto)のままにする。
    date: 'Nunito,Roboto,sans-serif',
  },
  colors: {
    impact: {
      100: '#ffa299',
      200: '#ff938a',
      300: '#ff8c80',
      400: '#ff7c70',
      500: '#ff6e61',
      600: '#e1594c',
      700: '#c4463b',
      800: '#aa362c',
      900: '#922a20',
    },
    primary: {
      100: '#87d5ed',
      200: '#7ad1eb',
      300: '#68cbe8',
      400: '#56c4e6',
      500: '#4abfe3',
      600: '#3bacce',
      700: '#2e97b8',
      800: '#23829f',
      900: '#1b6f88',
    },
    secondary: {
      100: '#caecbb',
      200: '#c0e9af',
      300: '#b7e5a4',
      400: '#aee298',
      500: '#a5de8c',
      600: '#8ac770',
      700: '#74b25c',
      800: '#609e47',
      900: '#4c8835',
    },
  },
  // ダークモードで値が変わる色。コンポーネントでは gray.800 や white を
  // 直接書かずにこちらを使う。
  semanticTokens: {
    colors: {
      'chakra-body-bg': { default: 'white', _dark: 'gray.900' },
      'chakra-body-text': { default: 'gray.800', _dark: 'gray.100' },
      'chakra-border-color': { default: 'gray.200', _dark: 'whiteAlpha.200' },
      bg: {
        // ページ全体の地。ライトはほぼ白に近い生成り(開催中のカードの淡いベージュ impactSubtle と区別がつく濃さに留める)
        page: { default: '#f7f5f0', _dark: 'gray.900' },
        // カード・パネルなど、地の上に載る面
        surface: { default: 'white', _dark: '#1f2430' },
        // 押せない読むための囲み。枠線を付けず、ページの地より一段沈めた色で囲む
        // (枠線と白い面は押せるカードだけに使う)。ダークも白い面より暗くして、カードと見分けられるようにする
        tint: { default: '#efebe3', _dark: '#12141a' },
        // ブログパーツの見本をのせる台紙。ブログパーツはいつもライト表示なので、ダークでも
        // 明るいままにして「明るいページに埋め込んだときの姿」として見せる(ライトの tint と同じ色)
        widgetStage: { default: '#efebe3', _dark: '#efebe3' },
        // 色を変えられない他社のロゴをのせる台紙。ダークでだけ敷き、ロゴの色が沈まないようにする
        logoStage: { default: 'transparent', _dark: '#f7f5f0' },
        // 白い面(surface)のボタンのホバー・押下。半透明だとボタンの地が消えて下の地が透けるので、
        // 透けない色で surface から一段ずつ濃く(ダークは明るく)する
        surfaceHover: { default: 'gray.100', _dark: '#323a4c' },
        surfaceActive: { default: 'gray.200', _dark: '#3d475b' },
        // 面の中で少しだけ沈ませる部分
        subtle: { default: 'gray.50', _dark: '#252b38' },
        // チップ・ホバーなど、面の中でもう一段濃くする部分
        muted: { default: 'gray.100', _dark: 'whiteAlpha.100' },
        emphasized: { default: 'gray.200', _dark: 'whiteAlpha.200' },
        strong: { default: 'gray.300', _dark: 'whiteAlpha.300' },
        // キーワードのチップ
        chip: { default: 'blackAlpha.100', _dark: 'whiteAlpha.100' },
        // 文字だけのボタン(ghost)のホバー・押下。下の地を少し暗く(ダークは明るく)する半透明にして、
        // 白い面の上でも淡い地(tint)の上でも見えるようにする。Chakra 標準の gray.100 は tint とほぼ同じ明るさ
        ghostHover: { default: 'blackAlpha.100', _dark: 'whiteAlpha.200' },
        ghostActive: { default: 'blackAlpha.200', _dark: 'whiteAlpha.300' },
        // 選択中のチップなど、反転させる部分
        inverted: { default: 'gray.800', _dark: 'gray.100' },
        invertedHover: { default: 'gray.700', _dark: 'gray.300' },
        invertedSoft: { default: 'gray.600', _dark: 'gray.300' },
        invertedSoftHover: { default: 'gray.700', _dark: 'gray.200' },
        // 色付きの淡い地(バッジ・強調カードなど)
        impactSubtle: { default: '#f9f1e8', _dark: 'rgba(255, 110, 97, 0.12)' },
        impactSubtleHover: { default: '#f3e6d3', _dark: 'rgba(255, 110, 97, 0.2)' },
        impactMuted: { default: 'impact.100', _dark: 'rgba(255, 110, 97, 0.22)' },
        primarySubtle: { default: '#eaf6fb', _dark: 'rgba(74, 191, 227, 0.14)' },
        // 検索に当たった文字の地。primaryMuted だと、並んだときに文字より地が目立つ
        highlight: { default: '#d3eef8', _dark: 'rgba(74, 191, 227, 0.24)' },
        primaryMuted: { default: 'primary.100', _dark: 'rgba(74, 191, 227, 0.24)' },
        secondarySubtle: { default: '#eefaea', _dark: 'rgba(165, 222, 140, 0.12)' },
        secondaryMuted: { default: 'secondary.100', _dark: 'rgba(165, 222, 140, 0.22)' },
        // 淡い地(bg.tint)の上に置く secondaryMuted。ライトでは secondary.100 が淡い地と
        // ほぼ同じ明るさになるので一段濃くする。ダークは差が残るので secondaryMuted と同じ。
        secondaryOnTint: { default: 'secondary.400', _dark: 'rgba(165, 222, 140, 0.22)' },
        purpleSubtle: { default: '#f3e8fb', _dark: 'rgba(183, 148, 244, 0.16)' },
        purpleMuted: { default: 'purple.100', _dark: 'rgba(183, 148, 244, 0.24)' },
        // 星の絞り込みのバッジ。カードの星と同じ黄色
        yellowSubtle: { default: 'yellow.50', _dark: 'rgba(250, 240, 137, 0.12)' },
        yellowMuted: { default: 'yellow.100', _dark: 'rgba(250, 240, 137, 0.22)' },
        // カレンダーで、星を付けたイベントのある日の角に付けるしおり。緑のマスの上でも分かる黄色
        markRibbon: { default: 'yellow.500', _dark: 'yellow.300' },
      },
      fg: {
        strong: { default: 'gray.900', _dark: 'white' },
        default: { default: 'gray.800', _dark: 'gray.100' },
        secondary: { default: 'gray.700', _dark: 'gray.200' },
        muted: { default: 'gray.600', _dark: 'gray.400' },
        subtle: { default: 'gray.500', _dark: 'gray.400' },
        faint: { default: 'gray.400', _dark: 'gray.500' },
        inverted: { default: 'white', _dark: 'gray.900' },
        primary: { default: 'primary.900', _dark: 'primary.300' },
        primarySoft: { default: 'primary.800', _dark: 'primary.400' },
        impact: { default: 'impact.700', _dark: 'impact.300' },
        impactStrong: { default: 'impact.900', _dark: 'impact.200' },
        // 淡い地用の緑(bg.secondaryOnTint)の上に置く今日の数字。impact.700 では緑との差が足りない
        impactOnGreen: { default: 'impact.800', _dark: 'impact.300' },
        green: { default: 'secondary.900', _dark: 'secondary.300' },
        purple: { default: 'purple.700', _dark: 'purple.200' },
        yellow: { default: 'yellow.800', _dark: 'yellow.200' },
        teal: { default: 'teal.700', _dark: 'teal.200' },
        error: { default: 'red.600', _dark: 'red.300' },
        // 元に戻せない操作のボタンの文字。red.600 は白い地で文字のコントラストが足りないので一段濃くする
        danger: { default: 'red.700', _dark: 'red.300' },
      },
      // 月ごとの開催状況のマス目と棒グラフ。ダークモードでは、多い月ほど
      // 少しだけ明るくする。1回の月も、開催なしのマス目とはっきり分かる明るさにする
      activity: {
        pastLow: { default: 'teal.300', _dark: 'teal.400' },
        pastHigh: { default: 'teal.600', _dark: 'teal.300' },
        upcomingLow: { default: 'impact.300', _dark: 'impact.500' },
        upcomingHigh: { default: 'impact.600', _dark: 'impact.300' },
        bar: { default: 'teal.400', _dark: 'teal.400' },
        barHover: { default: 'teal.600', _dark: 'teal.200' },
        // 年別ページの草(1日1マス)。1件・2件・3件以上の3段階で、多い日ほど
        // ライトでは濃く、ダークでは明るくする。開催予定を含む日は impact 系
        dayEmpty: { default: 'gray.100', _dark: 'whiteAlpha.100' },
        // 絞り込みで一覧から外れたイベントだけがある日
        dayHidden: { default: 'gray.200', _dark: 'whiteAlpha.200' },
        dayPast1: { default: 'teal.200', _dark: 'teal.700' },
        dayPast2: { default: 'teal.400', _dark: 'teal.500' },
        dayPast3: { default: 'teal.600', _dark: 'teal.300' },
        dayUpcoming1: { default: 'impact.300', _dark: 'impact.700' },
        dayUpcoming2: { default: 'impact.600', _dark: 'impact.600' },
        dayUpcoming3: { default: 'impact.700', _dark: 'impact.300' },
      },
      // フッターの富士山の影絵。ライトはページの地(生成り)と同じ温度にそろえる
      fuji: {
        mountain: { default: '#e9e4da', _dark: '#232936' },
        snow: { default: '#fcfbf8', _dark: '#2c3342' },
      },
      border: {
        subtle: { default: 'gray.100', _dark: 'whiteAlpha.100' },
        default: { default: 'gray.200', _dark: 'whiteAlpha.200' },
        strong: { default: 'gray.300', _dark: 'whiteAlpha.300' },
        emphasized: { default: 'gray.400', _dark: 'whiteAlpha.400' },
        // ふきだしの外枠。生成りのページや白いカードの上でも境目が分かる濃さにする
        popover: { default: 'gray.300', _dark: 'whiteAlpha.400' },
      },
    },
    shadows: {
      // ふきだしの影。ページから浮いて見えるよう Chakra 標準(sm)より強くする。
      // ダークは暗い地の上でも落ちて見えるよう濃くする
      popover: {
        default: '0 12px 32px rgba(0, 0, 0, 0.16), 0 2px 6px rgba(0, 0, 0, 0.08)',
        _dark: '0 12px 32px rgba(0, 0, 0, 0.6), 0 2px 6px rgba(0, 0, 0, 0.4)',
      },
      // キーボードで開いたときのフォーカスの輪(Chakra 標準の outline)と影を重ねたもの
      popoverFocus: {
        default: '0 0 0 3px rgba(66, 153, 225, 0.6), 0 12px 32px rgba(0, 0, 0, 0.16), 0 2px 6px rgba(0, 0, 0, 0.08)',
        _dark: '0 0 0 3px rgba(66, 153, 225, 0.6), 0 12px 32px rgba(0, 0, 0, 0.6), 0 2px 6px rgba(0, 0, 0, 0.4)',
      },
    },
  },
  styles: {
    global: {
      a: {
        textDecoration: 'underline',
        _hover: {
          textDecoration: 'none',
        },
      }
    }
  },
  components: {
    // ふきだしは白い面がページや白いカードに重なるので、はっきりした枠と影で境目を付ける
    Popover: {
      baseStyle: {
        content: {
          // 地はサイトの白い面にそろえる(Chakra 標準はダークで gray.700)。中のホバーや
          // 道具ボタンは bg.surface から一段ずつ変える前提なので、地が違うと見えなくなる
          '--popper-bg': 'var(--chakra-colors-bg-surface)',
          borderColor: 'border.popover',
          // 矢印の縁も外枠と同じ色にする
          '--popper-arrow-shadow-color': 'var(--chakra-colors-border-popover)',
          boxShadow: 'popover',
          _focusVisible: { outline: 0, boxShadow: 'popoverFocus' },
          // Chakra 標準のダークの指定の方が強く効くので、ダークでも同じ値を指定し直す
          _dark: {
            '--popper-bg': 'var(--chakra-colors-bg-surface)',
            '--popper-arrow-shadow-color': 'var(--chakra-colors-border-popover)',
          },
        },
      },
    },
    // @chakra-icons/bootstrap のアイコンは path に fill が無く、既定の黒で
    // 描かれてしまう。color(文字色)に合わせて塗り、ダークモードでも見えるようにする。
    Icon: {
      baseStyle: {
        fill: 'currentColor',
      },
    },
    Link: {
      baseStyle: {
        textDecoration: 'underline',
        _hover: {
          textDecoration: 'none',
        },
      },
    },
    Button: {
      baseStyle: {
        // Button as={'a'}だとグローバルのa{textDecoration:underline}を継承してしまうため
        textDecoration: 'none',
      },
      // ボタンは役割で型を選ぶ。形にも意味を持たせ、ピル型は「選ぶ・進む・主な操作」、
      // 角丸四角は「その場の小さな道具」に使う。色や角丸を各ページで直接指定しない。
      variants: {
        // サイト共通のリンクの見た目(下線あり)に合わせるため
        link: {
          textDecoration: 'underline',
          _hover: {
            textDecoration: 'none',
          },
        },
        // 主ボタン: そのページでいちばんしてほしい操作。1画面に1つだけ
        primary: {
          bg: 'primary.900',
          color: 'white',
          borderRadius: 'full',
          _hover: { bg: 'primary.800', _disabled: { bg: 'primary.900' } },
          _active: { bg: 'primary.900' },
        },
        // 誘導ボタン: ほかのページ・サイトへ進む
        guide: {
          border: '1px solid',
          borderColor: 'fg.primary',
          color: 'fg.primary',
          bg: 'bg.surface',
          borderRadius: 'full',
          _hover: { bg: 'bg.subtle' },
          _active: { bg: 'bg.muted' },
        },
        // 誘導ボタンの控えめ版: 一覧の下で、その場で続きを出す
        more: {
          border: '1px solid',
          borderColor: 'border.default',
          bg: 'bg.surface',
          borderRadius: 'full',
          fontWeight: 'normal',
          _hover: { bg: 'bg.subtle' },
          _active: { bg: 'bg.muted' },
        },
        // 道具ボタン: 登録・フォロー・コピーなどの小さな操作。枠線と白い地で押せるものと分かるようにし、
        // 淡い地(tint)やページの地の上でもホバー・押下が見えるよう、透けない色で白い面から一段ずつ濃くする
        tool: (props: StyleFunctionProps) => ({
          ...chakraTheme.components.Button.variants?.outline(props),
          fontWeight: 'normal',
          bg: 'bg.surface',
          _hover: { bg: 'bg.surfaceHover', _disabled: { bg: 'bg.surface' } },
          _active: { bg: 'bg.surfaceActive' },
        }),
        // 危ない道具ボタン: 消すなど元に戻せない操作。道具ボタンの形のまま文字だけ赤くする。
        // 目立たせすぎないよう地は塗らず、地まで赤いボタンは確認の窓の最後の一押しだけに使う
        danger: (props: StyleFunctionProps) => ({
          ...chakraTheme.components.Button.variants?.outline(props),
          fontWeight: 'normal',
          color: 'fg.danger',
          bg: 'bg.surface',
          _hover: { bg: 'bg.surfaceHover', _disabled: { bg: 'bg.surface' } },
          _active: { bg: 'bg.surfaceActive' },
        }),
        // 自己紹介カードの舞台(夜空の色、src/introCard.css)での主ボタン。primary の濃い青は夜空に沈むので、
        // 白いピル型に濃い紫の文字にし、まわりに淡い光を付ける。1画面に1つだけ
        stage: {
          bg: 'white',
          color: '#2a1f5c',
          borderRadius: 'full',
          fontWeight: 'bold',
          boxShadow: '0 0 0 4px rgba(255, 255, 255, 0.14), 0 10px 28px rgba(255, 126, 179, 0.45)',
          _hover: { bg: '#fff1f4', _disabled: { bg: 'white' } },
          _active: { bg: '#ffe3ea' },
        },
      },
    },
  },
})

const AppTheme = extendTheme(theme)

export default AppTheme