// src/areas/governance/components/RecordBody.tsx
//
// Draws a stored record from its blocks (recordText.ts): headings as real
// headings, the bylaws' numbered provisions with their numbers set out, who
// holds what as a list of pairs, and the treasurer's sums as a ledger with
// its figures in one column. The words are the stored ones.
import type { RecordBlock } from '@/areas/governance/recordText'
import { cn } from '@/lib/utils'

/** The lists, links and quotes of markup drawn as it was written. */
const MARKUP = '[&_a]:underline [&_a]:underline-offset-2 [&_blockquote]:border-l-2 [&_blockquote]:border-border [&_blockquote]:pl-4 [&_h1]:mt-6 [&_h1]:font-bold [&_h2]:mt-6 [&_h2]:font-bold [&_h3]:mt-5 [&_h3]:font-semibold [&_li]:mb-3 [&_li]:pl-1 [&_ol]:list-decimal [&_ol]:pl-6 [&_p:not(:last-child)]:mb-3 [&_ul]:list-disc [&_ul]:pl-5'

const html = (words: string) => ({ dangerouslySetInnerHTML: { __html: words } })

function Block({ block, top }: { block: RecordBlock; top: 2 | 3 }) {
  switch (block.type) {
    case 'heading': {
      const H = `h${Math.min(top + block.level - 1, 6)}` as 'h2' | 'h3' | 'h4'
      const words = <>{block.mark && <><span className="text-gold-ink">{block.mark}</span>{' '}</>}<span {...html(block.html)} /></>
      return block.level === 1
        ? <H id={block.id} className="mt-7 scroll-mt-24 border-t border-border pt-5 text-[22px] leading-snug font-bold text-ink first:mt-0 first:border-0 first:pt-0 print:break-after-avoid">{words}</H>
        : <H id={block.id} className="mt-6 scroll-mt-24 text-base font-semibold text-ink first:mt-0 print:break-after-avoid">{words}</H>
    }
    case 'opening':
      return <div className="mb-5 font-medium text-ink-muted">{block.lines.map((line, i) => <p key={i} {...html(line)} />)}</div>
    case 'provision':
      return (
        <p className={cn('grid grid-cols-[1.75rem_minmax(0,1fr)]', block.depth === 2 && 'ml-7')}>
          <span className="font-semibold text-gold-ink">{block.mark}{' '}</span><span {...html(block.html)} />
        </p>
      )
    case 'under':
      return <p className="ml-7 border-l-2 border-border pl-3" {...html(block.html)} />
    case 'holders':
      return (
        <dl className="border-t border-border">
          {block.rows.map((row, i) => (
            <div key={i} className="grid grid-cols-[minmax(0,11fr)_minmax(0,9fr)] gap-3 border-b border-border py-2 leading-snug print:break-inside-avoid">
              <dt className="text-ink-muted" {...html(row.label)} />
              <dd className="font-semibold" {...html(row.value)} />
            </div>
          ))}
        </dl>
      )
    case 'ledger':
      return (
        <table className="w-full border-collapse text-left">
          <tbody>
            {block.rows.map((row, i) => (
              <tr key={i} className={cn('print:break-inside-avoid', row.total ? 'border-b-2 border-ink font-semibold' : 'border-b border-border')}>
                <th scope="row" className={cn('py-2 pr-3 leading-snug', row.total ? 'font-semibold' : 'font-normal')}>{row.label}</th>
                <td className="py-2 text-right align-bottom whitespace-nowrap tabular-nums">{row.amount}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )
    case 'resolutions':
      return <ul className="space-y-4">{block.items.map((item, i) => <li key={i} className={cn('border-l-[3px] border-lca-gold py-1 pl-4 print:break-inside-avoid', MARKUP)} {...html(item)} />)}</ul>
    case 'markup':
      return <div className={MARKUP} {...html(block.html)} />
    default:
      return <p className={MARKUP} {...html(block.html)} />
  }
}

/** `top` is the level of the record's own parts: 2 under a page whose title is the record's, 3 under a heading of its own. */
export function RecordBody({ blocks, top = 2 }: { blocks: readonly RecordBlock[]; top?: 2 | 3 }) {
  return <div data-slot="record-body" className="space-y-4 text-base leading-relaxed wrap-break-word text-ink">{blocks.map((block, i) => <Block key={i} block={block} top={top} />)}</div>
}
