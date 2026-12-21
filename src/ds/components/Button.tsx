import { forwardRef } from 'react'
import { cx } from '../lib/cx'
import styles from './Button.module.css'

export type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger'
export type ButtonSize = 'sm' | 'md'

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant
  size?: ButtonSize
}

/** The primary action primitive. Every colour/radius/motion comes from a ds/
 *  token (see Button.module.css) — never a raw value. Disabled is the native
 *  `disabled` attribute. `data-variant` is there for an app's own stylesheet to
 *  hook onto (WhereItWent raises its buttons with it); nothing here reads it. */
export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ variant = 'primary', size = 'md', type = 'button', className, ...props }, ref) => (
    <button
      ref={ref}
      type={type}
      data-variant={variant}
      className={cx(styles.button, styles[variant], styles[size], className)}
      {...props}
    />
  ),
)
Button.displayName = 'Button'
