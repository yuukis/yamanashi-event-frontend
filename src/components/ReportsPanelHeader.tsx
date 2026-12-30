import { Heading, HStack, Link } from '@chakra-ui/react';
import { FiArrowRight } from 'react-icons/fi';
import { REPORTS_PATH } from '../utils/eventReports';
import { VOICE_HEADING_PROPS } from '../voiceText';

// 「開催レポート」の欄の見出しと、専用ページ(/reports)へのリンク。トップとコミュニティのページで共通。
export function ReportsPanelHeader() {
  return (
    <HStack justify={'space-between'} spacing={'3'} mb={'3'}>
      <Heading as={'h2'} size={'xs'} {...VOICE_HEADING_PROPS} color={'fg.secondary'}>開催レポート</Heading>
      <Link href={REPORTS_PATH}
            fontSize={'sm'}
            fontWeight={'bold'}
            color={'fg.primary'}
            textDecoration={'none'}
            display={'inline-flex'}
            alignItems={'center'}
            gap={'1'}
            aria-label={'開催レポートの一覧を見る'}
            >
        一覧を見る <FiArrowRight aria-hidden />
      </Link>
    </HStack>
  );
}
