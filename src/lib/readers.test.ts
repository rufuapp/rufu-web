import { CERTIFICATIONS } from '@/content/certifications';
import { EXAM_POINT_SETS } from '@/content/exam-points';
import { fromKanjiNumber, getReader, getReaderCertIds, parseReader, toKanjiNumber } from './readers';

describe('漢数字', () => {
  it.each([
    [1, '一'],
    [9, '九'],
    [10, '十'],
    [11, '十一'],
    [20, '二十'],
    [99, '九十九'],
  ])('%i ⇔ %s', (n, kanji) => {
    expect(toKanjiNumber(n)).toBe(kanji);
    expect(fromKanjiNumber(kanji)).toBe(n);
  });

  it('範囲の外や読めない文字列', () => {
    expect(toKanjiNumber(0)).toBe('0');
    expect(toKanjiNumber(100)).toBe('100');
    expect(fromKanjiNumber('')).toBeNaN();
    expect(fromKanjiNumber('一十')).toBeNaN();
  });
});

describe('読本の組み立て', () => {
  const source = [
    '---',
    'title: テストの読本',
    'summary: 概要',
    'checkedOn: 2026年12月1日',
    '---',
    '序文です。',
    '',
    '## 最初の章',
    '',
    '章の導入。',
    '',
    '### 一つめの節',
    '',
    '本文と[仕様](https://example.com/spec)。',
    '',
    '### 二つめの節',
    '',
    '- 箇条書き',
    '',
    '### この章のまとめ',
    '',
    '- まとめ',
    '',
    '### 公式の情報',
    '',
    '- [公式の文書](https://example.com/docs)',
    '',
    '## 次の章',
    '',
    '### 節',
    '',
    '本文。',
  ].join('\n');

  const reader = parseReader('test-cert', source);

  it('メタ情報と序文を読む', () => {
    expect(reader).toMatchObject({ certId: 'test-cert', title: 'テストの読本', summary: '概要', checkedOn: '2026年12月1日' });
    expect(reader.introHtml).toBe('<p>序文です。</p>');
  });

  it('## を章、### を節に分け、番号と id を付ける', () => {
    expect(reader.chapters.map((c) => [c.id, c.num, c.title])).toEqual([
      ['ch1', '第一章', '最初の章'],
      ['ch2', '第二章', '次の章'],
    ]);
    expect(reader.chapters[0].introHtml).toBe('<p>章の導入。</p>');
    expect(reader.chapters[0].sections.map((s) => [s.id, s.num, s.title])).toEqual([
      ['ch1-1', '一', '一つめの節'],
      ['ch1-2', '二', '二つめの節'],
    ]);
  });

  it('「この章のまとめ」と「公式の情報」は節にせず、章のまとめとリンクの一覧にする', () => {
    expect(reader.chapters[0].summaryHtml).toContain('<li>まとめ</li>');
    expect(reader.chapters[0].summaryHtml).not.toContain('公式の文書');
    expect(reader.chapters[0].resourcesHtml).toContain('<a href="https://example.com/docs" target="_blank" rel="noopener noreferrer">公式の文書</a>');
    expect(reader.chapters[0].sections.map((s) => s.title)).toEqual(['一つめの節', '二つめの節']);
    expect(reader.chapters[1].summaryHtml).toBe('');
    expect(reader.chapters[1].resourcesHtml).toBe('');
  });

  it('外部リンクは新しいタブで開く', () => {
    expect(reader.chapters[0].sections[0].html).toContain('<a href="https://example.com/spec" target="_blank" rel="noopener noreferrer"');
  });
});

describe('公開している読本', () => {
  const ids = getReaderCertIds();

  it('読本が1つ以上あり、どれも実在する資格のもの', () => {
    expect(ids.length).toBeGreaterThan(0);
    for (const id of ids) expect(CERTIFICATIONS.map((c) => c.id)).toContain(id);
  });

  it('一覧にない id は読まない', () => {
    expect(getReader('../articles/databricks-a2a')).toBeUndefined();
    expect(getReader('no-such-cert')).toBeUndefined();
  });

  it.each(ids)('%s: どの章にも、公式の情報へのリンクがある', (id) => {
    for (const c of getReader(id)!.chapters) {
      const urls = [...c.resourcesHtml.matchAll(/href="([^"]+)"/g)].map((m) => m[1]);
      expect(urls.length).toBeGreaterThan(0);
      for (const u of urls) expect(u).toMatch(/^https:\/\//);
    }
  });

  it.each(ids)('%s: 章と節がそろい、どの章にもまとめがある', (id) => {
    const reader = getReader(id)!;
    expect(reader.title.length).toBeGreaterThan(0);
    expect(reader.summary.length).toBeGreaterThan(0);
    expect(reader.checkedOn).toMatch(/^\d{4}年\d{1,2}月\d{1,2}日$/);
    expect(reader.introHtml.length).toBeGreaterThan(0);
    expect(reader.chapters.length).toBeGreaterThan(0);
    for (const c of reader.chapters) {
      expect(c.sections.length).toBeGreaterThan(0);
      expect(c.summaryHtml).toContain('<li>');
      // 見出しは目次にそのまま出すので、書式になる Markdown の記号を入れない（tool_use のような語中の _ は書式にならない）
      for (const title of [c.title, ...c.sections.map((s) => s.title)]) expect(title).not.toMatch(/[`*[\]]|(^|\s)_|_(\s|$)/);
      for (const s of c.sections) expect(s.html.length).toBeGreaterThan(0);
    }
    const sectionIds = reader.chapters.flatMap((c) => c.sections.map((s) => s.id));
    expect(new Set(sectionIds).size).toBe(sectionIds.length);
  });

  it.each(ids)('%s: 本文の「第〇章」は、実在する章を指す', (id) => {
    const reader = getReader(id)!;
    const html = [reader.introHtml, ...reader.chapters.flatMap((c) => [c.introHtml, c.summaryHtml, ...c.sections.map((s) => s.html)])].join('\n');
    const refs = [...html.matchAll(/第([一二三四五六七八九十]+)章/g)].map((m) => fromKanjiNumber(m[1]));
    expect(refs.length).toBeGreaterThan(0);
    for (const n of refs) {
      expect(n).toBeGreaterThanOrEqual(1);
      expect(n).toBeLessThanOrEqual(reader.chapters.length);
    }
  });

  it.each(ids)('%s: サイト内のリンクの先が存在する', (id) => {
    const reader = getReader(id)!;
    const html = [reader.introHtml, ...reader.chapters.flatMap((c) => [c.introHtml, c.summaryHtml, ...c.sections.map((s) => s.html)])].join('\n');
    const internal = [...html.matchAll(/href="(\/[^"]*)"/g)].map((m) => m[1]);
    const pages = new Set([
      ...CERTIFICATIONS.map((c) => `/certifications/${c.id}`),
      ...EXAM_POINT_SETS.map((s) => `/certifications/${s.certId}/points`),
      ...ids.map((r) => `/certifications/${r}/reader`),
    ]);
    for (const href of internal) expect(pages.has(href)).toBe(true);
  });
});
