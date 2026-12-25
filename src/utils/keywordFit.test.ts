import { describe, it, expect } from 'vitest';
import { countFittingKeywords } from './keywordFit';

const base = { gap: 6, moreWidth: 30 };

describe('countFittingKeywords', () => {
  it('全部入るなら全部出し、「+N」の幅は取らない', () => {
    // 50 + 6 + 50 + 6 + 50 = 162
    expect(countFittingKeywords({ ...base, widths: [50, 50, 50], total: 3, available: 162 })).toBe(3);
  });

  it('残りがあるときは「+N」の幅も入る分だけ出す', () => {
    // 2つ: 50 + 6 + 50 + 6 + 30 = 142
    expect(countFittingKeywords({ ...base, widths: [50, 50, 50], total: 5, available: 142 })).toBe(2);
    expect(countFittingKeywords({ ...base, widths: [50, 50, 50], total: 5, available: 141 })).toBe(1);
  });

  it('最後の1つが入れば、「+N」の分を取らずに丸ごと出す', () => {
    // 3つ目まで入れると残りが無いので「+N」は要らない
    expect(countFittingKeywords({ ...base, widths: [50, 50, 50], total: 3, available: 170 })).toBe(3);
  });

  it('長いキーワードが入らなければ、その先は出さない(並び順は変えない)', () => {
    expect(countFittingKeywords({ ...base, widths: [50, 200, 20], total: 3, available: 150 })).toBe(1);
  });

  it('1つも入らなければ 0(「+N」だけになる)', () => {
    expect(countFittingKeywords({ ...base, widths: [120], total: 2, available: 100 })).toBe(0);
  });

  it('幅が測れない(0)ときは全部出す', () => {
    expect(countFittingKeywords({ ...base, widths: [0, 0, 0], total: 3, available: 0 })).toBe(3);
  });
});
