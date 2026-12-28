import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { siteConfig } from '../site.config';

const ROOT = resolve(__dirname, '..');
// 地域の名前が入っていてよいファイル: 地域のデータそのものと、全国の都道府県名の一覧
const ALLOWED = new Set(['src/data/eventReports.ts', 'src/utils/eventAreas.ts']);

function listSources(dir: string): string[] {
  return readdirSync(join(ROOT, dir), { recursive: true, encoding: 'utf8' })
    .filter((file) => /\.tsx?$/.test(file) && !/\.test\.tsx?$/.test(file))
    .map((file) => join(dir, file));
}

function stripComments(code: string): string {
  return code.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
}

describe('site.config.ts', () => {
  it('is the only place that has the region and site names, URLs and accounts', () => {
    const { site, region, apiOrigin, features } = siteConfig;
    const values = [site.name, region.name, new URL(site.url).host, new URL(apiOrigin).host, features.xAccount]
      .filter((value) => value !== null);

    const found = ['src', 'functions', 'shared', 'ogp/src'].flatMap(listSources)
      .filter((file) => !ALLOWED.has(file))
      .flatMap((file) => {
        const code = stripComments(readFileSync(join(ROOT, file), 'utf8'));
        return values.filter((value) => code.includes(value)).map((value) => `${file}: ${value}`);
      });

    expect(found).toEqual([]);
  });

  it('does not fetch the calendar from the site itself', () => {
    const { site, features } = siteConfig;

    if (features.icalSourceUrl) {
      expect(new URL(features.icalSourceUrl).host).not.toBe(new URL(site.url).host);
    }
  });

  it('has area keys that do not collide', () => {
    const keys = [...siteConfig.region.areas.map(({ key }) => key), 'online', 'other'];

    expect(new Set(keys).size).toBe(keys.length);
  });
});
