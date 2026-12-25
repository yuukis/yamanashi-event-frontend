import { describe, expect, it } from 'vitest';
import { getGroupInitial, getInitialFontSize, getLogoPadding, getLogoRadius } from './communityLogo';

describe('getGroupInitial', () => {
  it('前後の空白を除いた先頭の1文字を返す', () => {
    expect(getGroupInitial('  甲斐国もくもく会')).toBe('甲');
    expect(getGroupInitial('Kofu.rb')).toBe('K');
  });

  it('サロゲートペアの文字を分けない', () => {
    expect(getGroupInitial('𠮷田会')).toBe('𠮷');
  });

  it('空の名前では ? を返す', () => {
    expect(getGroupInitial('   ')).toBe('?');
  });

  it('頭の「山梨」を飛ばす', () => {
    expect(getGroupInitial('山梨Web勉強会')).toBe('W');
    expect(getGroupInitial('山梨IT同好会(仮)')).toBe('I');
    expect(getGroupInitial('山梨 ウェブ研究会')).toBe('ウ');
  });

  it('「山梨県」も飛ばす', () => {
    expect(getGroupInitial('山梨県Python勉強会')).toBe('P');
  });

  it('「山梨」に続く区切りの記号も飛ばす', () => {
    expect(getGroupInitial('山梨・甲府もくもく会')).toBe('甲');
    expect(getGroupInitial('山梨-Rust')).toBe('R');
    expect(getGroupInitial('山梨県 ／ AI 部')).toBe('A');
  });

  it('「山梨」が頭でなければ飛ばさない', () => {
    expect(getGroupInitial('JAWS-UG山梨')).toBe('J');
  });

  it('飛ばすと何も残らない名前はそのまま', () => {
    expect(getGroupInitial('山梨')).toBe('山');
    expect(getGroupInitial('山梨県・')).toBe('山');
  });
});

describe('getLogoRadius / getLogoPadding', () => {
  it('28px までは角丸 md・余白 0.5', () => {
    expect(getLogoRadius(24)).toBe('md');
    expect(getLogoRadius(28)).toBe('md');
    expect(getLogoPadding(28)).toBe('0.5');
  });

  it('32〜48px は角丸 lg・余白 0.5', () => {
    expect(getLogoRadius(32)).toBe('lg');
    expect(getLogoRadius(48)).toBe('lg');
    expect(getLogoPadding(48)).toBe('0.5');
  });

  it('64px 以上は角丸 xl・余白 1', () => {
    expect(getLogoRadius(64)).toBe('xl');
    expect(getLogoPadding(96)).toBe('1');
  });
});

describe('getInitialFontSize', () => {
  it('枠の4割ほどの大きさ', () => {
    expect(getInitialFontSize(40)).toBe('17px');
  });
});
