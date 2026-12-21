import { forwardRef } from 'react'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '../lib/cn'

// All colours/radii reference tokens via the mapped Tailwind names
// (see tailwind.config.js) — never raw hex.
const button = cva(
  'inline-flex items-center justify-center gap-2 rounded-md text-center font-sans font-medium leading-tight ' +
    'transition-colors duration-base disabled:cursor-not-allowed disabled:opacity-60 ' +
    'focus-visible:outline-none',
  {
    variants: {
      variant: {
        primary: 'bg-accent text-accent-contrast hover:bg-accent-hover',
        secondary:
          'bg-transparent text-text-primary border border-primary hover:bg-background-secondary',
        ghost: 'bg-transparent text-accent hover:bg-accent-soft',
      },
      size: {
        sm: 'min-h-10 px-3 py-1.5 text-sm',
        md: 'min-h-11 px-5 py-2 text-base',
      },
    },
    defaultVariants: { variant: 'primary', size: 'md' },
  },
)

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof button> {}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, type = 'button', ...props }, ref) => (
    <button ref={ref} type={type} className={cn(button({ variant, size }), className)} {...props} />
  ),
)
Button.displayName = 'Button'
