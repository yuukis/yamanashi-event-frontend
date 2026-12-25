import { LinkBox, LinkOverlay, Box, Text } from '@chakra-ui/react';
import { ChevronRightIcon } from '@chakra-ui/icons';
import { buildGroupPagePath } from '../utils/groupPage';
import { CommunityLogo } from './CommunityLogo';

const IMAGE_SIZE = 40;

type GroupMoreEventsLinkProps = {
  groupKey: string;
  groupName: string;
  imageUrl?: string | null;
};

export function GroupMoreEventsLink({ groupKey, groupName, imageUrl }: GroupMoreEventsLinkProps) {
  return (
    <LinkBox as={'div'}
             role={'group'}
             display={'flex'}
             alignItems={'center'}
             gap={'3'}
             w={'fit-content'}
             maxW={'100%'}
             borderRadius={'md'}
             border={'1px solid'}
             borderColor={'impact.500'}
             bg={'bg.impactSubtle'}
             px={'4'} py={'3'}
             mx={{base: '4', md: '0'}}
             mt={{base: '4', md: '2'}}
             mb={{base: '4', md: '0'}}
             _hover={{ borderColor: 'impact.600', shadow: 'sm' }}
             transition={'border-color 120ms ease-out, box-shadow 120ms ease-out'}
             >
      <CommunityLogo imageUrl={imageUrl} name={groupName} size={IMAGE_SIZE} alt={groupName} />
      <LinkOverlay href={buildGroupPagePath(groupKey)}
                   textDecoration={'none'}
                   display={'flex'}
                   alignItems={'center'}
                   gap={'2'}
                   minW={'0'}
                   >
        <Box minW={'0'}>
          <Text fontSize={'sm'} fontWeight={'bold'} color={'fg.impact'} noOfLines={1}>
            {groupName}
          </Text>
          <Text fontSize={'xs'} color={'fg.muted'}>
            全イベントを見る
          </Text>
        </Box>
        <ChevronRightIcon color={'fg.impact'}
                           flexShrink={0}
                           transition={'transform 120ms ease-out'}
                           _groupHover={{ transform: 'translateX(2px)' }}
                           />
      </LinkOverlay>
    </LinkBox>
  );
}
