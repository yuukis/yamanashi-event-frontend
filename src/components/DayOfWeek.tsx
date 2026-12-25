import { Text } from '@chakra-ui/react';
import { getDayOfWeekColor } from '../utils/dayOfWeek';

// カードや通知一覧の「日 13:30〜」の曜日。週末だけ色を付ける。太さはどの曜日もまわりの文字と同じ。
export function DayOfWeek({ dayOfWeek }: { dayOfWeek: string }) {
  const color = getDayOfWeekColor(dayOfWeek);
  return (
    <Text as={'span'} color={color}>
      {dayOfWeek}
    </Text>
  );
}
