import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getCertification } from '@/content/certifications';
import { examPointsFor } from '@/content/exam-points';
import { SITE_NAME } from '@/content/site';
import { Breadcrumb } from '@/components/quiz/ui';
import { getReader, getReaderCertIds } from '@/lib/readers';

export function generateStaticParams() {
  return getReaderCertIds().map((id) => ({ id }));
}

export const dynamicParams = false;

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const cert = getCertification(id);
  const reader = getReader(id);
  if (!cert || !reader) return {};
  return {
    alternates: { canonical: `/certifications/${id}/reader` },
    title: reader.title,
    description: reader.summary,
    openGraph: { title: `${reader.title} | ${SITE_NAME}`, description: reader.summary, type: 'article', images: '/opengraph-image' },
    twitter: { card: 'summary_large_image', title: `${reader.title} | ${SITE_NAME}`, description: reader.summary, images: '/twitter-image' },
  };
}

export default async function ReaderPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const cert = getCertification(id);
  const reader = getReader(id);
  if (!cert || !reader) notFound();
  const points = examPointsFor(cert.id);

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      <Breadcrumb
        items={[
          { href: '/', label: 'トップ' },
          { href: '/exam#certifications', label: '資格一覧' },
          { href: `/certifications/${cert.id}`, label: cert.nameJa },
          { label: '読本' },
        ]}
      />
      <header className="mx-auto mt-6 max-w-3xl border-b border-line pb-6">
        <p className="text-xs font-bold tracking-[0.18em] text-muted">{cert.name}</p>
        <h1 className="mt-3 text-3xl leading-snug">{reader.title}</h1>
        <p className="mt-4 text-lg leading-relaxed">{reader.summary}</p>
        <p className="mt-3 text-sm text-muted">
          著者が試験対策の中で学んだことを、{reader.checkedOn}時点の公式ドキュメントで確かめて書いています。実際の試験問題や、市販の問題集の問題・選択肢は載せていません。
        </p>
        <p className="mt-2 text-xs text-muted">※ 整理と下書きに AI（Claude）の手を借りています。</p>
      </header>

      <div className="mx-auto mt-8 max-w-3xl">
        {/* 本文はリポジトリに置いた Markdown（src/content/readers）から作る */}
        <div className="article-body" dangerouslySetInnerHTML={{ __html: reader.introHtml }} />

        <nav aria-labelledby="reader-toc" className="box mt-10 scroll-mt-16 p-5" id="toc">
          <h2 id="reader-toc" className="border-b border-ink pb-1.5 text-base font-bold tracking-[0.2em]">
            目次
          </h2>
          <ol className="divide-y divide-line">
            {reader.chapters.map((c) => (
              <li key={c.id} className="grid grid-cols-[4.5rem_1fr] gap-x-2 py-3">
                <span className="pt-0.5 text-sm tracking-[0.1em] text-muted">{c.num}</span>
                <div>
                  <a href={`#${c.id}`} className="font-bold hover:text-brand hover:underline">
                    {c.title}
                  </a>
                  <ol className="mt-1 space-y-0.5 text-sm">
                    {c.sections.map((s) => (
                      <li key={s.id} className="flex gap-2">
                        <span className="w-7 shrink-0 text-muted">{s.num}</span>
                        <a href={`#${s.id}`} className="text-muted hover:text-ink hover:underline">
                          {s.title}
                        </a>
                      </li>
                    ))}
                  </ol>
                </div>
              </li>
            ))}
          </ol>
        </nav>

        {reader.chapters.map((c) => (
          <section key={c.id} id={c.id} aria-labelledby={`${c.id}-title`} className="scroll-mt-16 pt-16">
            <h2 id={`${c.id}-title`} className="border-b-2 border-ink pb-2 text-xl sm:text-2xl">
              <span className="mr-3 text-sm font-normal tracking-[0.2em] text-muted">{c.num}</span>
              {c.title}
            </h2>
            {c.introHtml && <div className="article-body mt-5" dangerouslySetInnerHTML={{ __html: c.introHtml }} />}

            {c.sections.map((s) => (
              <section key={s.id} id={s.id} aria-labelledby={`${s.id}-title`} className="scroll-mt-16">
                <h3 id={`${s.id}-title`} className="mt-10 border-l-4 border-ink pl-3 text-lg">
                  <span className="mr-2 font-normal text-muted">{s.num}</span>
                  {s.title}
                </h3>
                <div className="article-body mt-3" dangerouslySetInnerHTML={{ __html: s.html }} />
              </section>
            ))}

            {c.summaryHtml && (
              <aside aria-label={`${c.num}のまとめ`} className="box mt-10 p-5">
                <p className="text-sm font-bold tracking-[0.15em]">この章のまとめ</p>
                <div className="article-body mt-2 text-[0.95rem]" dangerouslySetInnerHTML={{ __html: c.summaryHtml }} />
              </aside>
            )}
            {c.resourcesHtml && (
              <div className="mt-6">
                <p className="text-sm font-bold tracking-[0.15em]">公式の情報</p>
                <div className="article-body mt-2 text-sm" dangerouslySetInnerHTML={{ __html: c.resourcesHtml }} />
              </div>
            )}
            <p className="mt-4 text-right text-sm">
              <a href="#toc" className="link">
                目次に戻る
              </a>
            </p>
          </section>
        ))}

        <div className="mt-14 space-y-2 border-t border-ink pt-4 text-sm">
          {points && (
            <p>
              <Link href={`/certifications/${cert.id}/points`} className="link">
                論点ごとに確かめる: {cert.nameJa}で押さえる論点（{points.points.length}）
              </Link>
            </p>
          )}
          <p>
            <Link href={`/certifications/${cert.id}`} className="link">
              ← {cert.nameJa}のページに戻る
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
