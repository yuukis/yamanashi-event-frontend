import { useRef, useState } from 'react';
import { Box, Flex, IconButton, Image, VisuallyHidden } from '@chakra-ui/react';
import { FiCamera, FiX } from 'react-icons/fi';
import { PersonFill } from '@chakra-icons/bootstrap';
import { VOICE_HEADING_PROPS } from '../voiceText';
import { createAvatarDataUrl } from '../utils/avatarImage';
import { getAvatarBgToken, getAvatarInitial } from '../utils/introCardAvatar';

type IntroCardAvatarProps = {
  name: string;
  // 本人が選んだ画像(data: URL)
  imageSrc?: string | null;
  // Chakra の大きさの段階(7・10・12・14・16・20)。段階にない数は px になってしまう。7 はトップページの入口の小さな顔
  size?: 7 | 10 | 12 | 14 | 16 | 20;
};

// 自己紹介カードのアイコン。画像があれば丸の中に出し、無いときと読めなかったときは
// 頭文字(なまえが無いときは人の形の印)
export function IntroCardAvatar({ name, imageSrc = null, size = 14 }: IntroCardAvatarProps) {
  const initial = getAvatarInitial(name);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const showImage = Boolean(imageSrc) && imageSrc !== failedSrc;
  return (
    <Flex boxSize={size}
          flexShrink={0}
          position={'relative'}
          overflow={'hidden'}
          borderRadius={'full'}
          bg={initial ? getAvatarBgToken(name) : 'bg.muted'}
          color={initial ? 'fg.default' : 'fg.muted'}
          align={'center'}
          justify={'center'}
          fontSize={size >= 14 ? '2xl' : size >= 10 ? 'lg' : 'xs'}
          {...VOICE_HEADING_PROPS}
          aria-hidden
          >
      {initial ?? <PersonFill boxSize={'55%'} />}
      {showImage && imageSrc && (
        <Box position={'absolute'} inset={'0'}>
          <Image src={imageSrc} alt={''} boxSize={'full'} objectFit={'cover'} onError={() => setFailedSrc(imageSrc)} />
        </Box>
      )}
    </Flex>
  );
}

type AvatarPickerProps = {
  name: string;
  imageSrc: string;
  onChange: (dataUrl: string) => void;
};

// 作る画面のアイコン。押すと画像を選べ、選んだ画像は端末の中で小さくしてからカードに入れる。
// 画像があるときは、右下の×で外せる
export function IntroCardAvatarPicker({ name, imageSrc, onChange }: AvatarPickerProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [hasError, setHasError] = useState(false);

  const pick = async (file: File | undefined) => {
    if (!file) {
      return;
    }
    setIsProcessing(true);
    setHasError(false);
    try {
      onChange(await createAvatarDataUrl(file));
    } catch {
      setHasError(true);
    } finally {
      setIsProcessing(false);
      if (inputRef.current) {
        inputRef.current.value = '';
      }
    }
  };

  return (
    <Box position={'relative'} flexShrink={0}>
      <Box as={'button'}
           type={'button'}
           display={'block'}
           borderRadius={'full'}
           aria-label={imageSrc ? 'アイコンの画像を変える' : 'アイコンの画像を選ぶ'}
           onClick={() => inputRef.current?.click()}
           disabled={isProcessing}
           opacity={isProcessing ? 0.5 : 1}
           outline={hasError ? '2px solid' : undefined}
           outlineColor={'fg.error'}
           _focusVisible={{ boxShadow: 'outline' }}
           >
        <IntroCardAvatar name={name} imageSrc={imageSrc || null} />
        {!imageSrc && (
          <Flex position={'absolute'} right={'-1'} bottom={'-1'} boxSize={'6'} borderRadius={'full'} bg={'#5b3fd1'} color={'white'} align={'center'} justify={'center'} border={'2px solid'} borderColor={'bg.surface'} aria-hidden>
            <FiCamera size={12} />
          </Flex>
        )}
      </Box>
      {imageSrc && (
        <IconButton aria-label={'アイコンの画像を外す'}
                    icon={<FiX />}
                    size={'xs'}
                    position={'absolute'}
                    right={'-2'}
                    bottom={'-2'}
                    borderRadius={'full'}
                    variant={'tool'}
                    minW={'6'}
                    h={'6'}
                    onClick={() => onChange('')}
                    />
      )}
      <VisuallyHidden>
        <input ref={inputRef} type={'file'} accept={'image/*'} tabIndex={-1} aria-hidden onChange={(e) => void pick(e.target.files?.[0])} />
      </VisuallyHidden>
      {hasError && <VisuallyHidden role={'alert'}>この画像は使えませんでした</VisuallyHidden>}
    </Box>
  );
}
