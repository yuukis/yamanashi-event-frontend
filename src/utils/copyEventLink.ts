import type { useToast } from '@chakra-ui/react';

export function copyEventLink(url: string, toast: ReturnType<typeof useToast>, onAfterAction?: () => void): void {
  if (!navigator.clipboard?.writeText) {
    toast({ title: 'コピーに失敗しました', status: 'error', duration: 2000, isClosable: true });
    onAfterAction?.();
    return;
  }

  navigator.clipboard.writeText(url)
    .then(() => {
      toast({ title: 'リンクをコピーしました', status: 'success', duration: 2000, isClosable: true });
    })
    .catch(() => {
      toast({ title: 'コピーに失敗しました', status: 'error', duration: 2000, isClosable: true });
    })
    .finally(() => {
      onAfterAction?.();
    });
}
