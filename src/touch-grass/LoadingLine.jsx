// A thin sweep under a heading while words are in flight. Its animation lives in
// touch-grass.css, so the app's Motion setting and the OS preference both still it.
export default function LoadingLine() {
  return <div className="tg-loading" aria-hidden="true"><div className="tg-loading-sweep" /></div>
}
