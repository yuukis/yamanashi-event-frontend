import { Box, Card, CardBody, Heading, Stack, Text } from '@chakra-ui/react';
import { VOICE_HEADING_PROPS } from '../voiceText';

const DEFAULT_PEEK_HEIGHT = '140px';

type WidgetPickerCardProps = {
  title: string;
  description: string;
  previewPath: string;
  onClick: () => void;
  peekHeight?: string;
  showFadeOverlay?: boolean;
};

export function WidgetPickerCard({
  title,
  description,
  previewPath,
  onClick,
  peekHeight = DEFAULT_PEEK_HEIGHT,
  showFadeOverlay = true,
}: WidgetPickerCardProps) {
  return (
    <Card as={'button'}
          type={'button'}
          onClick={onClick}
          variant={'outline'}
          // 外側のカードで包まずにページの地へ直接置くので、ほかのカードと同じ地にする
          // (Chakra の標準はダークでページの地と同じ gray.900 になり、枠線だけでしか見分けられない)
          bg={'bg.surface'}
          borderRadius={'md'}
          textAlign={'left'}
          fontFamily={'inherit'}
          transition={'box-shadow 0.15s ease, border-color 0.15s ease'}
          _hover={{ borderColor: 'primary.300', shadow: 'sm' }}
          _focusVisible={{ boxShadow: 'outline' }}
          >
      <CardBody>
        <Stack spacing={'3'}>
          <Heading size={'sm'} {...VOICE_HEADING_PROPS} color={'fg.secondary'}>{ title }</Heading>
          <Text fontSize={'sm'} color={'fg.muted'} lineHeight={'1.8'} noOfLines={2}>{ description }</Text>
          {/* ブログパーツはいつもライト表示なので、明るい台紙にのせて「埋め込んだときの姿」として見せる
              (ダークで白い箱だけが浮かないようにする。WidgetPreviewCard と同じ) */}
          <Box bg={'bg.widgetStage'} p={'2.5'} borderRadius={'md'}>
          <Box position={'relative'}
               h={peekHeight}
               overflow={'hidden'}
               borderRadius={'md'}
               bg={'white'}
               shadow={'xs'}
               >
            <iframe src={previewPath}
                    title={`${title}のプレビュー`}
                    tabIndex={-1}
                    aria-hidden
                    loading={'lazy'}
                    scrolling={'no'}
                    style={{ width: '100%', height: peekHeight, border: 0, pointerEvents: 'none' }}
                    />
            {showFadeOverlay && (
              <Box position={'absolute'}
                   bottom={'0'} left={'0'} right={'0'}
                   h={'40px'}
                   bgGradient={'linear(to-t, white, transparent)'}
                   pointerEvents={'none'}
                   aria-hidden
                   />
            )}
          </Box>
          </Box>
        </Stack>
      </CardBody>
    </Card>
  );
}
