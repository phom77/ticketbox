import { Loader2 } from 'lucide-react';
import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { Link, type LinkProps } from 'react-router-dom';

export type ButtonVariant = 'primary' | 'secondary' | 'dark' | 'danger' | 'warning' | 'ghost';
export type ButtonSize = 'md' | 'sm' | 'lg';

type Look = {
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** Icon before the label (decorative; the label names the action). */
  icon?: ReactNode;
  iconEnd?: ReactNode;
  children: ReactNode;
};

function classes(variant: ButtonVariant, size: ButtonSize, extra?: string) {
  return ['aud-button', `aud-button-${variant}`, size === 'md' ? '' : `aud-button-${size}`, extra]
    .filter(Boolean)
    .join(' ');
}

/** Primary (cobalt) for the main action of a view, secondary (outline) for the rest, dark for hero surfaces. */
export const Button = forwardRef<
  HTMLButtonElement,
  Look & { loading?: boolean } & ButtonHTMLAttributes<HTMLButtonElement>
>(function Button(
  {
    variant = 'secondary',
    size = 'md',
    icon,
    iconEnd,
    loading = false,
    disabled,
    className,
    children,
    type = 'button',
    ...props
  },
  ref,
) {
  return (
    <button
      {...props}
      ref={ref}
      type={type}
      className={classes(variant, size, className)}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
    >
      {loading ? <Loader2 className="aud-spin" size={16} aria-hidden="true" /> : icon}
      <span>{children}</span>
      {iconEnd}
    </button>
  );
});

/** A link that looks like a button, for navigation actions. */
export function ButtonLink({
  variant = 'secondary',
  size = 'md',
  icon,
  iconEnd,
  className,
  children,
  ...props
}: Look & LinkProps) {
  return (
    <Link {...props} className={classes(variant, size, className)}>
      {icon}
      <span>{children}</span>
      {iconEnd}
    </Link>
  );
}

/** A square icon-only button. The label is required: it is the accessible name and the tooltip. */
export function IconButton({
  label,
  icon,
  variant = 'outline',
  className,
  type = 'button',
  ...props
}: {
  label: string;
  icon: ReactNode;
  variant?: 'outline' | 'ghost';
} & Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'>) {
  return (
    <button
      {...props}
      type={type}
      aria-label={label}
      title={label}
      className={['aud-icon-button', `aud-icon-button-${variant}`, className]
        .filter(Boolean)
        .join(' ')}
    >
      {icon}
    </button>
  );
}
