import {
  forwardRef,
  cloneElement,
  isValidElement,
  useId,
  type InputHTMLAttributes,
  type ReactElement,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react';

/**
 * Label above a control with an optional hint and error. The child control receives id,
 * aria-describedby and aria-invalid. Wrap TextInput, TextArea, Select or a picker.
 */
export function Field({
  label,
  hint,
  error,
  required,
  suffix,
  children,
}: {
  label: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  required?: boolean;
  /** A short unit after the control, for example "tickets". */
  suffix?: ReactNode;
  children: ReactElement<Record<string, unknown>>;
}) {
  const id = useId();
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(' ') || undefined;
  const control = isValidElement(children)
    ? cloneElement(children, {
        id: (children.props.id as string | undefined) ?? id,
        'aria-describedby':
          [children.props['aria-describedby'] as string | undefined, describedBy]
            .filter(Boolean)
            .join(' ') || undefined,
        'aria-invalid': error ? true : children.props['aria-invalid'],
        required: required ?? children.props.required,
      })
    : children;
  return (
    <div className="aud-field" data-invalid={error ? '' : undefined}>
      <label className="aud-field-label" htmlFor={(children.props.id as string | undefined) ?? id}>
        {label}
      </label>
      {suffix ? (
        <div className="aud-field-control">
          {control}
          <span className="aud-field-suffix">{suffix}</span>
        </div>
      ) : (
        control
      )}
      {hint ? (
        <p className="aud-field-hint" id={hintId}>
          {hint}
        </p>
      ) : null}
      {error ? (
        <p className="aud-field-error" id={errorId} role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export const TextInput = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(
  function TextInput({ className, ...props }, ref) {
    return (
      <input {...props} ref={ref} className={['aud-input', className].filter(Boolean).join(' ')} />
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
      className={['aud-input', 'aud-textarea', className].filter(Boolean).join(' ')}
    />
  );
});

export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement>>(
  function Select({ className, children, ...props }, ref) {
    return (
      <select
        {...props}
        ref={ref}
        className={['aud-input', 'aud-select', className].filter(Boolean).join(' ')}
      >
        {children}
      </select>
    );
  },
);

type ChoiceProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> & { label: ReactNode };

/** A checkbox with its label; the whole row is a 44px target. */
export const Checkbox = forwardRef<HTMLInputElement, ChoiceProps>(function Checkbox(
  { label, className, ...props },
  ref,
) {
  return (
    <label className={['aud-choice', className].filter(Boolean).join(' ')}>
      <input {...props} ref={ref} type="checkbox" />
      <span>{label}</span>
    </label>
  );
});

/** A radio with its label; group several under a fieldset with a legend. */
export const Radio = forwardRef<HTMLInputElement, ChoiceProps>(function Radio(
  { label, className, ...props },
  ref,
) {
  return (
    <label className={['aud-choice', className].filter(Boolean).join(' ')}>
      <input {...props} ref={ref} type="radio" />
      <span>{label}</span>
    </label>
  );
});
