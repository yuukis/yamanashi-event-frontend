import { useState } from 'react';
import { LinkBox, LinkOverlay, Flex, Box, Text } from '@chakra-ui/react';
import { FiArrowRight } from 'react-icons/fi';
import { buildRecapPath, getRecapSeasonYear } from '../utils/recap';

export function RecapBanner() {
  const [seasonYear] = useState(() => getRecapSeasonYear(new Date()));

  if (seasonYear === null) {
    return null;
  }

  return (
    <LinkBox as={'aside'}
             mx={{base: '4', md: '0'}}
             borderRadius={'lg'}
             bgGradient={'linear(to-r, impact.500, primary.600)'}
             color={'white'}
             shadow={'sm'}
             _hover={{ shadow: 'md' }}
             transition={'box-shadow 120ms ease-out'}
             >
      <Flex align={'center'} gap={'4'} px={{base: '4', md: '6'}} py={'3'}>
        <Text fontSize={{base: '2xl', md: '3xl'}} fontWeight={'100'} lineHeight={1}>{seasonYear}</Text>
        <Box flex={1} minW={0}>
          <LinkOverlay href={buildRecapPath(seasonYear)} textDecoration={'none'} _hover={{ textDecoration: 'none' }}>
            <Text fontWeight={'bold'} fontSize={{base: 'sm', md: 'md'}}>あなたの{seasonYear}年をふりかえろう</Text>
          </LinkOverlay>
          {/* opacity で薄くすると文字が LinkOverlay より手前に重なり、クリックできなくなる */}
          <Text fontSize={'xs'} color={'whiteAlpha.900'}>参加したイベントに★をつけると、1年の記録を画像にしてシェアできます</Text>
        </Box>
        <FiArrowRight aria-hidden={'true'} />
      </Flex>
    </LinkBox>
  );
}
