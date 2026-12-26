export function ArticlePostscript({ note }: { note: string }) {
  return <details className="c97-postscript">
    <summary aria-label="-30-, open director's commentary" title="There is a postscript under the end mark">-30-</summary>
    <aside aria-label="Director's commentary"><p>{note}</p><p className="c97-postscript-by">A note from the build · Isaac</p></aside>
  </details>;
}
