import { forwardRef, useId } from "react";
import type { InputHTMLAttributes, ReactNode, TextareaHTMLAttributes } from "react";
import { Select } from "./Select";
import type { SelectProps } from "./Select";

const cx = (...parts: (string | false | undefined)[]) => parts.filter(Boolean).join(" ");

export interface ControlProps {
  id: string;
  "aria-describedby": string | undefined;
  "aria-invalid": true | undefined;
  "aria-required": true | undefined;
}

export interface FieldProps {
  label: ReactNode;
  help?: ReactNode;
  /** Text between the label and the control, for instructions that must be read before typing. */
  intro?: ReactNode;
  error?: ReactNode;
  required?: boolean;
  /** Show an "(optional)" marker. Ignored when required. */
  optional?: boolean;
  className?: string;
  /** Receives the props that tie the control to its label, help and error. */
  children: (control: ControlProps) => ReactNode;
}

/** Label, control, help and error text, wired with label/for, aria-describedby and aria-invalid. */
export function Field({
  label,
  help,
  intro,
  error,
  required,
  optional,
  className,
  children,
}: FieldProps) {
  const id = useId();
  const introId = intro ? `${id}-intro` : undefined;
  const helpId = help ? `${id}-help` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [introId, helpId, errorId].filter(Boolean).join(" ") || undefined;
  return (
    <div className={cx("kc-field", className)}>
      <label className="kc-label" id={`${id}-label`} htmlFor={id}>
        {label}
        {required && <span aria-hidden="true"> *</span>}
        {!required && optional && <span className="kc-field__marker"> (optional)</span>}
      </label>
      {intro && (
        <p id={introId} className="kc-field__help">
          {intro}
        </p>
      )}
      {children({
        id,
        "aria-describedby": describedBy,
        "aria-invalid": error ? true : undefined,
        "aria-required": required ? true : undefined,
      })}
      {help && (
        <p id={helpId} className="kc-field__help">
          {help}
        </p>
      )}
      {error && (
        <p id={errorId} className="kc-field__error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

type FieldChrome = Pick<FieldProps, "label" | "help" | "intro" | "error" | "optional">;

export type ControlSize = "sm" | "md" | "lg";

export type TextFieldProps = FieldChrome &
  Omit<InputHTMLAttributes<HTMLInputElement>, "size"> & { size?: ControlSize };

export function TextField({
  label,
  help,
  intro,
  error,
  optional,
  className,
  required,
  size = "md",
  ...rest
}: TextFieldProps) {
  return (
    <Field
      label={label}
      help={help}
      intro={intro}
      error={error}
      optional={optional}
      required={required}
      className={className}
    >
      {(control) => (
        <input
          type="text"
          {...rest}
          {...control}
          required={required}
          className={cx("kc-input", size !== "md" && `kc-input--${size}`)}
        />
      )}
    </Field>
  );
}

export type TextareaFieldProps = FieldChrome & TextareaHTMLAttributes<HTMLTextAreaElement>;

export function TextareaField({
  label,
  help,
  intro,
  error,
  optional,
  className,
  required,
  ...rest
}: TextareaFieldProps) {
  return (
    <Field
      label={label}
      help={help}
      intro={intro}
      error={error}
      optional={optional}
      required={required}
      className={className}
    >
      {(control) => <textarea {...rest} {...control} required={required} className="kc-textarea" />}
    </Field>
  );
}

export type SelectFieldProps = FieldChrome &
  Omit<SelectProps, "id" | "aria-describedby" | "aria-invalid" | "aria-required">;

/** Labelled custom select. Lists above the search threshold become searchable. */
export function SelectField({
  label,
  help,
  intro,
  error,
  optional,
  className,
  required,
  ...rest
}: SelectFieldProps) {
  return (
    <Field
      label={label}
      help={help}
      intro={intro}
      error={error}
      optional={optional}
      required={required}
      className={className}
    >
      {(control) => (
        <Select {...rest} {...control} listLabelledBy={`${control.id}-label`} required={required} />
      )}
    </Field>
  );
}

export interface ChoiceProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "type"> {
  label: ReactNode;
  pill?: boolean;
}

export const Checkbox = forwardRef<HTMLInputElement, ChoiceProps>(function Checkbox(
  { label, pill, className, ...rest },
  ref,
) {
  return (
    <label className={cx("kc-choice", pill && "kc-choice--pill", className)}>
      <input {...rest} ref={ref} type="checkbox" />
      <span>{label}</span>
    </label>
  );
});

export function Radio({ label, pill, className, ...rest }: ChoiceProps) {
  return (
    <label className={cx("kc-choice", pill && "kc-choice--pill", className)}>
      <input {...rest} type="radio" />
      <span>{label}</span>
    </label>
  );
}

export interface FieldsetProps {
  legend: ReactNode;
  help?: ReactNode;
  error?: ReactNode;
  className?: string;
  children: ReactNode;
}

/** Group of radios or checkboxes with a legend and an announced error. */
export function Fieldset({ legend, help, error, className, children }: FieldsetProps) {
  const id = useId();
  const helpId = help ? `${id}-help` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [helpId, errorId].filter(Boolean).join(" ") || undefined;
  return (
    <fieldset className={cx("kc-fieldset", className)} aria-describedby={describedBy}>
      <legend>{legend}</legend>
      {children}
      {help && (
        <p id={helpId} className="kc-field__help">
          {help}
        </p>
      )}
      {error && (
        <p id={errorId} className="kc-field__error" role="alert">
          {error}
        </p>
      )}
    </fieldset>
  );
}
