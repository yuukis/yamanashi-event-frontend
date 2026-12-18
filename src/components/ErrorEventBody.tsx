import { Stack, Text } from '@chakra-ui/react';
import { ExclamationTriangleFill } from '@chakra-icons/bootstrap';

// イベント情報の取得に失敗したときの表示。message があれば理由として添える。
export function ErrorEventBody({ message }: { message?: string | null }) {
  return (
    <Stack direction={'row'} p={{ base: '4', md: '2' }} spacing={'4'} color={'impact.500'}>
      <ExclamationTriangleFill boxSize={'2rem'} />
      <Stack>
        <Text fontSize={'sm'} fontWeight={'bold'}>イベント情報の取得に失敗しました</Text>
        {message && (
          <Text fontSize={'sm'}>{message}</Text>
        )}
      </Stack>
    </Stack>
  );
}
