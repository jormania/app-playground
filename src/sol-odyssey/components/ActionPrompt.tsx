import { ArrowRight, type LucideIcon } from 'lucide-react'

/** "There's something to do elsewhere", said calmly: a line between two rules, with the way there
 *  at its end. Never a warning. */
export function ActionPrompt({
  icon: Icon,
  children,
  cta,
  onAction,
}: {
  icon: LucideIcon
  children: React.ReactNode
  cta: string
  onAction: () => void
}) {
  return (
    <button type="button" onClick={onAction} className="so-prompt">
      <Icon size={20} aria-hidden />
      <span>{children}</span>
      <span className="so-prompt-cta">
        {cta}
        <ArrowRight size={16} aria-hidden />
      </span>
    </button>
  )
}
