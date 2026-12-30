import { Flex } from '@chakra-ui/react';
import { PersonFill } from '@chakra-icons/bootstrap';
import { VOICE_HEADING_PROPS } from '../voiceText';
import { getAvatarBgToken, getAvatarInitial } from '../utils/introCardAvatar';

// 自己紹介カードのアイコン。いまは頭文字だけ(プロフィールの画像は後の変更で足す)。
// なまえが無いときは人の形の印
export function IntroCardAvatar({ name, size = 13 }: { name: string; size?: number }) {
  const initial = getAvatarInitial(name);
  return (
    <Flex boxSize={size}
          flexShrink={0}
          borderRadius={'full'}
          bg={initial ? getAvatarBgToken(name) : 'bg.muted'}
          color={initial ? 'fg.default' : 'fg.muted'}
          align={'center'}
          justify={'center'}
          fontSize={'2xl'}
          {...VOICE_HEADING_PROPS}
          aria-hidden
          >
      {initial ?? <PersonFill boxSize={'55%'} />}
    </Flex>
  );
}
