/**
 * An open book that leads to the app's guide, in a new tab (a guide is outside the app's scope,
 * so opening it in place would leave an installed app). Bare on purpose: the app gives it the
 * class of the icon buttons it sits beside.
 */
export function GuideLink({ href, className, size = 20, label = 'Guide' }: { href: string; className?: string; size?: number; label?: string }) {
  return (
    <a className={className} href={href} target="_blank" rel="noopener" aria-label={label} title={label}>
      <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M12 6.8C9.5 5.6 6 5.6 3.5 6v11.6c2.5-.5 6-.3 8.5 1.3 2.5-1.6 6-1.8 8.5-1.3V6c-2.5-.4-6-.4-8.5.8Z" />
        <path d="M12 6.8v12.1" />
      </svg>
    </a>
  )
}
