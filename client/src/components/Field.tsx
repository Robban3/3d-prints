import type { InputHTMLAttributes, ReactNode, TextareaHTMLAttributes } from 'react';

interface BaseProps {
  label: string;
  name: string;
  error?: string;
  hint?: ReactNode;
  showRequiredIndicator?: boolean;
}

export function TextField({
  label,
  name,
  error,
  hint,
  showRequiredIndicator,
  ...rest
}: BaseProps & InputHTMLAttributes<HTMLInputElement>) {
  const markedRequired = showRequiredIndicator && rest.required;
  const describedBy = [rest['aria-describedby'], markedRequired ? `${name}-required` : undefined].filter(Boolean).join(' ') || undefined;
  return (
    <div className="field">
      <label htmlFor={name}>{label}{markedRequired && <span className="field-required-star" aria-hidden="true"> *</span>}</label>
      <input id={name} name={name} aria-invalid={error ? 'true' : undefined} {...rest} aria-describedby={describedBy} />
      {markedRequired && <span id={`${name}-required`} className="field-hint">Obligatoriskt</span>}
      {hint && !error && <span className="field-hint">{hint}</span>}
      {error && <span className="error">{error}</span>}
    </div>
  );
}

export function TextAreaField({
  label,
  name,
  error,
  hint,
  showRequiredIndicator,
  ...rest
}: BaseProps & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const markedRequired = showRequiredIndicator && rest.required;
  const describedBy = [rest['aria-describedby'], markedRequired ? `${name}-required` : undefined].filter(Boolean).join(' ') || undefined;
  return (
    <div className="field">
      <label htmlFor={name}>{label}{markedRequired && <span className="field-required-star" aria-hidden="true"> *</span>}</label>
      <textarea id={name} name={name} aria-invalid={error ? 'true' : undefined} {...rest} aria-describedby={describedBy} />
      {markedRequired && <span id={`${name}-required`} className="field-hint">Obligatoriskt</span>}
      {hint && !error && <span className="field-hint">{hint}</span>}
      {error && <span className="error">{error}</span>}
    </div>
  );
}
