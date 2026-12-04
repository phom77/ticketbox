import {
  forwardRef,
  cloneElement,
  isValidElement,
  useId,
  type InputHTMLAttributes,
  type ReactElement,
  type ReactNode,
  type TextareaHTMLAttributes,
} from 'react';

/**
 * Label above a control, with an optional hint and error. The child control receives id,
 * aria-describedby and aria-invalid. Use it around TextInput, TextArea, MoneyInput or a picker.
 */
export function Field({
  label,
  hint,
  error,
  required,
  children,
}: {
  label: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  required?: boolean;
  children: ReactElement<Record<string, unknown>>;
}) {
  const id = useId();
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(' ') || undefined;
  const control = isValidElement(children)
    ? cloneElement(children, {
        id: (children.props.id as string | undefined) ?? id,
        'aria-describedby': describedBy,
        'aria-invalid': error ? true : undefined,
        required,
      })
    : children;
  return (
    <div className="tb-field" data-invalid={error ? '' : undefined}>
      <label className="tb-field-label" htmlFor={(children.props.id as string | undefined) ?? id}>
        {label}
      </label>
      {control}
      {hint ? (
        <p className="tb-field-hint" id={hintId}>
          {hint}
        </p>
      ) : null}
      {error ? (
        <p className="tb-field-error" id={errorId}>
          {error}
        </p>
      ) : null}
    </div>
  );
}

export const TextInput = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(
  function TextInput({ className, ...props }, ref) {
    return (
      <input {...props} ref={ref} className={['tb-input', className].filter(Boolean).join(' ')} />
    );
  },
);

export const TextArea = forwardRef<
  HTMLTextAreaElement,
  TextareaHTMLAttributes<HTMLTextAreaElement>
>(function TextArea({ className, ...props }, ref) {
  return (
    <textarea
      {...props}
      ref={ref}
      className={['tb-input', 'tb-textarea', className].filter(Boolean).join(' ')}
    />
  );
});
