import { parseGroupOgpFile } from '../../../shared/groupOgp';
import { createOgpImageHandlers } from '../../../shared/ogpImageFunction';

// コミュニティのページの共有カードの画像。画像を作るサーバーが応答しないときはサイト共通の画像にする
// (ロゴは正方形で、大きなカードにすると切れてしまうため)。
export const { onRequestGet, onRequestHead } = createOgpImageHandlers({
  kind: 'group',
  parse: parseGroupOgpFile,
});
