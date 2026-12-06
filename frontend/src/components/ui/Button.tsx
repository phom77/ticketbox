import { Loader2 } from 'lucide-react';
import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { Link, type LinkProps } from 'react-router-dom';

export type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'warning' | 'ghost';
export type ButtonSize = 'md' | 'sm';

type Look = {
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** Icon before the label (decorative; the label names the action). */
  icon?: ReactNode;
  iconEnd?: ReactNode;
  children: ReactNode;
};

function classes(variant: ButtonVariant, size: ButtonSize, extra?: string) {
  return ['tb-button', `tb-button-${variant}`, size === 'sm' ? 'tb-button-sm' : '', extra]
    .filter(Boolean)
    .join(' ');
}

/** The one button. Primary for the main action of a view, secondary for the rest, danger/warning as tonal pills. */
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
      {loading ? <Loader2 className="tb-spin" size={16} aria-hidden="true" /> : icon}
      <span>{children}</span>
      {iconEnd}
    </button>
  );
});

/** A link that looks like a button, for navigation actions such as "Create event". */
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

/** A round icon-only button. The label is required: it is the accessible name and the tooltip. */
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
      className={['tb-icon-button', `tb-icon-button-${variant}`, className]
        .filter(Boolean)
        .join(' ')}
    >
      {icon}
    </button>
  );
}
