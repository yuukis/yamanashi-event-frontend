import { describe, it, expect, vi, afterEach } from 'vitest';
import { act, screen, waitFor } from '@testing-library/react';
import { Modal, ModalContent, ModalOverlay } from '@chakra-ui/react';
import { renderWithChakra } from './test-utils';

// setup.ts で置き換えた requestAnimationFrame が、偽のタイマーを使うテストと
// 混ざってもアニメーションを止めないことを確かめる。
function Dialog({ isOpen }: { isOpen: boolean }) {
  return (
    <Modal isOpen={isOpen} onClose={() => {}}>
      <ModalOverlay />
      <ModalContent aria-label={'ダイアログ'}>中身</ModalContent>
    </Modal>
  );
}

// framer-motion は読み込んだ時点の requestAnimationFrame を持ち続ける。素の
// vi.useFakeTimers() は window.requestAnimationFrame も偽物に差し替えるので、
// 同じように、差し替えられる前の関数を持っておいて呼ぶ。
const requestFrame = window.requestAnimationFrame;

afterEach(() => {
  vi.useRealTimers();
});

describe('テストでのアニメーションのコマ', () => {
  it('偽のタイマーを使っている間に頼まれたコマも、本物に戻したあとで走る', async () => {
    vi.useFakeTimers();
    const callback = vi.fn();
    requestFrame(callback);
    vi.useRealTimers();
    await waitFor(() => expect(callback).toHaveBeenCalledTimes(1));
  });

  it('偽のタイマーを使っている間に頼まれたコマは、偽の時計を進めても走り、1回だけ呼ばれる', async () => {
    vi.useFakeTimers();
    const callback = vi.fn();
    requestFrame(callback);
    vi.advanceTimersByTime(20);
    expect(callback).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
    await new Promise((resolve) => setTimeout(resolve, 40));
    expect(callback).toHaveBeenCalledTimes(1);
  });

  it('時計ごと偽物にしたテストでも、偽の時計を進めればダイアログの閉じるアニメーションが終わる', async () => {
    vi.useFakeTimers();
    const { rerender } = renderWithChakra(<Dialog isOpen />);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000);
    });
    expect(screen.getByRole('dialog', { name: 'ダイアログ' })).toBeInTheDocument();
    rerender(<Dialog isOpen={false} />);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000);
    });
    expect(screen.queryByRole('dialog', { name: 'ダイアログ' })).not.toBeInTheDocument();
  });

  it('開くアニメーションの途中で偽のタイマーをやめても、閉じるアニメーションは本物の時間で終わる', async () => {
    vi.useFakeTimers();
    const { rerender } = renderWithChakra(<Dialog isOpen />);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    vi.useRealTimers();
    rerender(<Dialog isOpen={false} />);
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'ダイアログ' })).not.toBeInTheDocument());
  });
});
