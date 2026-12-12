// test/shared/richTextSamples.ts
//
// What the governance document cleaners are tested with, in the browser's
// (test/unit/safe-html.test.ts) and in the Workers runtime's
// (test/integration/governance-documents-clean.test.ts): documents as the
// site's editor writes them, which must come through byte for byte, and
// attacks, which must come through with nothing live in them. Every input
// is made up.
import { parseFragment } from 'parse5'
import { KEPT_ATTRIBUTES, KEPT_TAGS, keptAttributeValue } from '../../domain/richtext/allowlist'

/** Output of the editor (tiptap's starter kit and link extension), as it writes it; each must pass unchanged. */
export const EDITOR_OUTPUT: Record<string, string> = {
  everything:
    '<h1>T</h1><h2>Art &amp; 1</h2><p><strong>b</strong> <em>i</em> <u>u</u> <s>s</s> <code>c</code> a&lt;b<br>x ' +
    '<a target="_blank" rel="noopener noreferrer nofollow" href="https://example.com/a?b=1&amp;c=2">l</a> ' +
    '<a target="_blank" rel="noopener noreferrer nofollow" href="mailto:a@b.org">m</a></p>' +
    '<ul><li><p>one</p></li></ul><ol start="4"><li><p>four</p></li></ol><blockquote><p>q</p></blockquote><hr>' +
    '<pre><code class="language-js">x</code></pre>',
  bylaws: '<h2>Article 1</h2><p>A made-up article for tests.</p>',
  minutes: '<p>Made-up minutes for tests. The meeting opened at 7:00 PM.</p>',
  headings: '<h1>One</h1><h2>Two</h2><h3>Three</h3><h4>Four</h4><h5>Five</h5><h6>Six</h6>',
  lists: '<ol><li><p>a</p><ul><li><p>nested</p></li></ul></li><li><p>b</p></li></ol>',
  entities: '<p>5 &lt; 6 &amp;&amp; 7 &gt; 3 "quoted" café &nbsp;x</p>',
  plainLink: '<p><a target="_blank" rel="noopener noreferrer nofollow" href="https://www.louisianachess.org/about">site</a></p>',
}

/** The governance documents the repo's own seed fixtures hold. */
export function seedDocuments(sql: string): string[] {
  const block = /INSERT INTO governance_documents[\s\S]*?ON CONFLICT/.exec(sql)?.[0] ?? ''
  return [...block.matchAll(/'(<[^']*)'/g)].map((m) => m[1])
}

export const ATTACKS: Record<string, string> = {
  script: '<p>a</p><script>alert(1)</script><p>b</p>',
  scriptUpper: '<SCRIPT SRC=//evil.example/x.js></SCRIPT>',
  imgOnerror: '<p><img src=x onerror=alert(1)></p>',
  imgInText: '<p>hello<img src="https://evil.example/p.png"></p>',
  onclick: '<p onclick="alert(1)" onmouseover="alert(2)">x</p>',
  jsLink: '<p><a href="javascript:alert(1)">x</a></p>',
  jsLinkCase: '<p><a href=" JaVaScRiPt:alert(1)">x</a></p>',
  jsLinkTab: '<p><a href="java\tscript:alert(1)">x</a></p>',
  jsLinkEntity: '<p><a href="&#106;avascript:alert(1)">x</a></p>',
  jsLinkEntityNamed: '<p><a href="javascript&colon;alert(1)">x</a></p>',
  dataLink: '<p><a href="data:text/html,<script>alert(1)</script>">x</a></p>',
  vbLink: '<p><a href="vbscript:msgbox(1)">x</a></p>',
  protocolRelative: '<p><a href="//evil.example/x">x</a></p>',
  svgOnload: '<svg onload=alert(1)><circle r=5 /></svg><p>after</p>',
  svgScript: '<svg><script>alert(1)</script></svg>',
  mathTrick: '<math><mtext><table><mglyph><style><img src=x onerror=alert(1)>',
  styleExpr: '<p style="width:expression(alert(1));background:url(javascript:alert(1))">x</p>',
  styleTag: '<style>@import "https://evil.example/x.css"; p{color:red}</style><p>x</p>',
  iframe: '<iframe src="https://evil.example"></iframe><iframe srcdoc="<script>alert(1)</script>"></iframe>',
  object: '<object data="x.swf"></object><embed src="x.swf">',
  form: '<form action="https://evil.example"><input name=pw><button>go</button></form>',
  base: '<base href="https://evil.example/"><p>x</p>',
  meta: '<meta http-equiv="refresh" content="0;url=https://evil.example"><p>x</p>',
  comment: '<p>a</p><!-- <script>alert(1)</script> --><p>b</p>',
  conditional: '<!--[if IE]><script>alert(1)</script><![endif]-->',
  textarea: '<textarea></textarea><img src=x onerror=alert(1)></textarea>',
  titleRaw: '<title></title><img src=x onerror=alert(1)>',
  noscript: '<noscript><p title="</noscript><img src=x onerror=alert(1)>"></noscript>',
  xmp: '<xmp><img src=x onerror=alert(1)></xmp>',
  plaintext: '<plaintext><img src=x onerror=alert(1)>',
  nestedSplit: '<scr<script>ipt>alert(1)</scr</script>ipt>',
  nestedBracket: '<<script>script>alert(1)<</script>/script>',
  unwrapJoin: '<p>&lt;<span>img src=x onerror=alert(1)></span></p>',
  unwrapJoin2: '<<div>img src=x onerror=alert(1)>',
  attrBreak: '<p><a href="https://example.com/&quot; onmouseover=&quot;alert(1)">x</a></p>',
  relTarget: '<a href="https://example.com" target="_top" rel="opener">x</a>',
  nullBytes: '<scr\u0000ipt>alert(1)</scr\u0000ipt><p>x</p>',
  detailsToggle: '<details open ontoggle=alert(1)><summary>x</summary></details>',
  formaction: '<button formaction="javascript:alert(1)">x</button>',
  linkRel: '<link rel="stylesheet" href="https://evil.example/x.css">',
  styleInA: '<a href="https://example.com" style="position:fixed;top:0;left:0;width:100%;height:100%">x</a>',
  deepNest: '<p>'.repeat(3000) + 'x',
}

/**
 * What is live in cleaned markup, read as a browser reads it: an element or an attribute the editor never writes,
 * or an address, rel or target that is not the cleaner's own. An empty list is clean.
 */
export function liveProblems(html: string): string[] {
  const problems: string[] = []
  type N = { nodeName: string; attrs?: { name: string; value: string }[]; childNodes?: N[]; content?: N }
  const walk = (node: N) => {
    const tag = node.nodeName
    if (tag === '#comment') problems.push('comment')
    if (node.attrs) {
      if (!KEPT_TAGS.has(tag)) problems.push(`element ${tag}`)
      for (const { name, value } of node.attrs) {
        const kept = tag === 'a' && name === 'rel'
          ? /^noopener noreferrer(?: nofollow)?$/.test(value)
          : (KEPT_ATTRIBUTES[tag] ?? []).includes(name) && keptAttributeValue(tag, name, value) === value
        if (!kept) problems.push(`attribute ${name} on ${tag}`)
      }
    }
    for (const child of node.childNodes ?? []) walk(child)
    if (node.content) walk(node.content)
  }
  walk(parseFragment(html) as unknown as N)
  return problems
}
