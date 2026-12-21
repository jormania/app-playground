import { cn } from '../lib/cn'

/** The single affordance for lateral navigation between screens (Tracker → / ← Today). Buttons
 *  are reserved for actions; moving between pages always looks like this. */
export function PageLink({
  label,
  to,
  navigate,
  back = false,
  className,
}: {
  label: string
  to: string
  navigate: (to: string) => void
  back?: boolean
  className?: string
}) {
  return (
    <button
      onClick={() => navigate(to)}
      className={cn(
        'so-link min-h-[36px] text-sm',
        className,
      )}
    >
      {back ? '← ' : ''}
      {label}
      {back ? '' : ' →'}
    </button>
  )
}
