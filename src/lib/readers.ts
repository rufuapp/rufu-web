import fs from 'node:fs';
import path from 'node:path';
import { marked, type Token } from 'marked';
import { parseFrontmatter } from './articles';

// 資格ごとの読本は src/content/readers/<資格の id>.md に、先頭のメタ情報（--- で囲む）付きの Markdown で書く。
// 最初の ## より前が序文、## が章、### が節。章の中の「### この章のまとめ」と「### 公式の情報」は、
// 節ではなく、章のまとめと、章で参照した公式の情報（リンクの箇条書き）として扱う。
// 章と節の番号は、並び順から自動で付ける（第一章、一、二…）。

export type ReaderSection = { id: string; num: string; title: string; html: string };

export type ReaderChapter = {
  id: string;
  /** 第一章 など */
  num: string;
  title: string;
  /** 最初の節より前の、章の導入 */
  introHtml: string;
  sections: ReaderSection[];
  summaryHtml: string;
  /** 公式の情報へのリンクの箇条書き */
  resourcesHtml: string;
};

export type Reader = {
  certId: string;
  title: string;
  summary: string;
  /** 内容を公式ドキュメントで確かめた日 */
  checkedOn: string;
  introHtml: string;
  chapters: ReaderChapter[];
};

export const SUMMARY_HEADING = 'この章のまとめ';
export const RESOURCES_HEADING = '公式の情報';

const DIR = path.join(process.cwd(), 'src/content/readers');
const KANJI_DIGITS = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九'];

/** 1〜99 を漢数字にする（11 → 十一、20 → 二十）。範囲の外はそのまま数字で返す */
export function toKanjiNumber(n: number): string {
  if (!Number.isInteger(n) || n < 1 || n > 99) return String(n);
  const tens = Math.floor(n / 10);
  const ones = n % 10;
  const tensPart = tens === 0 ? '' : tens === 1 ? '十' : `${KANJI_DIGITS[tens]}十`;
  return `${tensPart}${KANJI_DIGITS[ones]}`;
}

/** 漢数字（一〜九十九）を数にする。読めないときは NaN */
export function fromKanjiNumber(s: string): number {
  const m = s.match(/^(?:([二三四五六七八九])?(十))?([一二三四五六七八九])?$/);
  if (!m || s === '') return NaN;
  const [, tensDigit, ten, ones] = m;
  const tens = ten ? (tensDigit ? KANJI_DIGITS.indexOf(tensDigit) : 1) : 0;
  return tens * 10 + (ones ? KANJI_DIGITS.indexOf(ones) : 0);
}

/** トークンを HTML にし、外部リンクは新しいタブで開く */
function toHtml(tokens: Token[]): string {
  const html = marked.parser(tokens);
  return html.replace(/<a href="(https?:\/\/[^"]+)"/g, '<a href="$1" target="_blank" rel="noopener noreferrer"').trim();
}

type Draft = { title: string; intro: Token[]; sections: { title: string; tokens: Token[] }[]; summary: Token[]; resources: Token[] };

export function parseReader(certId: string, source: string): Reader {
  const { data, body } = parseFrontmatter(source);
  const intro: Token[] = [];
  const chapters: Draft[] = [];
  let target = intro;

  for (const t of marked.lexer(body)) {
    if (t.type === 'heading' && t.depth === 2) {
      const chapter: Draft = { title: t.text, intro: [], sections: [], summary: [], resources: [] };
      chapters.push(chapter);
      target = chapter.intro;
    } else if (t.type === 'heading' && t.depth === 3 && chapters.length > 0) {
      const chapter = chapters[chapters.length - 1];
      if (t.text === SUMMARY_HEADING) {
        target = chapter.summary;
      } else if (t.text === RESOURCES_HEADING) {
        target = chapter.resources;
      } else {
        const section = { title: t.text, tokens: [] as Token[] };
        chapter.sections.push(section);
        target = section.tokens;
      }
    } else {
      target.push(t);
    }
  }

  return {
    certId,
    title: data.title ?? '',
    summary: data.summary ?? '',
    checkedOn: data.checkedOn ?? '',
    introHtml: toHtml(intro),
    chapters: chapters.map((c, i) => ({
      id: `ch${i + 1}`,
      num: `第${toKanjiNumber(i + 1)}章`,
      title: c.title,
      introHtml: toHtml(c.intro),
      sections: c.sections.map((s, j) => ({
        id: `ch${i + 1}-${j + 1}`,
        num: toKanjiNumber(j + 1),
        title: s.title,
        html: toHtml(s.tokens),
      })),
      summaryHtml: toHtml(c.summary),
      resourcesHtml: toHtml(c.resources),
    })),
  };
}

/** 読本がある資格の id */
export function getReaderCertIds(): string[] {
  if (!fs.existsSync(DIR)) return [];
  return fs
    .readdirSync(DIR)
    .filter((f) => f.endsWith('.md'))
    .map((f) => f.replace(/\.md$/, ''))
    .sort();
}

export function getReader(certId: string): Reader | undefined {
  // 一覧にある id だけを読む（パスの組み立てに外からの値をそのまま使わない）
  if (!getReaderCertIds().includes(certId)) return undefined;
  return parseReader(certId, fs.readFileSync(path.join(DIR, `${certId}.md`), 'utf8'));
}
