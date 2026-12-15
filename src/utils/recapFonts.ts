const GOOGLE_FONTS_CSS_URL = 'https://fonts.googleapis.com/css2';
const JAPANESE_FAMILY = 'Noto Sans JP';
const JAPANESE_WEIGHTS = [500, 700, 900];
const ROBOTO_WEIGHTS = [500, 700, 900];
const FONT_LOAD_TIMEOUT_MS = 3000;

export type ParsedFontFace = {
  url: string;
  weight: number;
};

export function parseGoogleFontsCss(css: string): ParsedFontFace[] {
  const faces: ParsedFontFace[] = [];
  for (const block of css.match(/@font-face\s*{[^}]*}/g) ?? []) {
    const weight = /font-weight:\s*(\d+)/.exec(block);
    const url = /src:\s*url\(([^)]+)\)/.exec(block);
    if (weight && url) {
      faces.push({ url: url[1].replace(/^['"]|['"]$/g, ''), weight: Number(weight[1]) });
    }
  }
  return faces;
}

export function groupFontFacesByUrl(faces: ParsedFontFace[]): { url: string; weight: string }[] {
  const weightsByUrl = new Map<string, number[]>();
  for (const face of faces) {
    weightsByUrl.set(face.url, [...(weightsByUrl.get(face.url) ?? []), face.weight]);
  }
  return [...weightsByUrl.entries()].map(([url, weights]) => {
    const min = Math.min(...weights);
    const max = Math.max(...weights);
    return { url, weight: min === max ? String(min) : `${min} ${max}` };
  });
}

export function collectFontText(texts: string[]): string {
  return [...new Set(texts.join(''))].filter((char) => char.trim() !== '').sort().join('');
}

function hashText(text: string): string {
  let hash = 0;
  for (let i = 0; i < text.length; i++) {
    hash = (hash * 31 + text.charCodeAt(i)) >>> 0;
  }
  return hash.toString(36);
}

const loadedFamilies = new Map<string, Promise<string | null>>();

async function loadJapaneseSubset(text: string): Promise<string | null> {
  const params = new URLSearchParams({
    family: `${JAPANESE_FAMILY}:wght@${JAPANESE_WEIGHTS.join(';')}`,
    text,
    display: 'block',
  });
  const response = await fetch(`${GOOGLE_FONTS_CSS_URL}?${params.toString()}`);
  if (!response.ok) {
    return null;
  }
  const faces = groupFontFacesByUrl(parseGoogleFontsCss(await response.text()));
  if (faces.length === 0) {
    return null;
  }
  const family = `Recap Noto Sans JP ${hashText(text)}`;
  const loaded = await Promise.all(faces.map(({ url, weight }) => new FontFace(family, `url(${url})`, { weight }).load()));
  loaded.forEach((face) => document.fonts.add(face));
  return family;
}

function withTimeout<T>(promise: Promise<T>, fallback: T): Promise<T> {
  return Promise.race([
    promise.catch(() => fallback),
    new Promise<T>((resolve) => window.setTimeout(() => resolve(fallback), FONT_LOAD_TIMEOUT_MS)),
  ]);
}

export async function loadRecapFonts(texts: string[]): Promise<string | null> {
  const text = collectFontText(texts);
  let japanese = loadedFamilies.get(text);
  if (!japanese) {
    japanese = loadJapaneseSubset(text).catch(() => null);
    loadedFamilies.set(text, japanese);
  }
  const roboto = Promise.all(ROBOTO_WEIGHTS.map((weight) => document.fonts.load(`${weight} 100px Roboto`))).then(() => null);
  const [family] = await withTimeout(Promise.all([japanese, roboto]), [null, null] as [string | null, null]);
  return family;
}
