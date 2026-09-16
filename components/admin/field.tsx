import { cn } from "@/lib/utils";

/** Campo de formulário com rótulo acessível e mensagem de erro. */
export function Field({
  label,
  htmlFor,
  hint,
  error,
  className,
  children,
}: {
  label: string;
  htmlFor: string;
  hint?: string;
  error?: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={className}>
      <label htmlFor={htmlFor} className="block text-xs font-bold uppercase tracking-wide text-ink-soft">
        {label}
      </label>
      {children}
      {hint && !error && <p className="mt-1 text-[11px] text-ink-faint">{hint}</p>}
      {error && (
        <p role="alert" className="mt-1 text-xs font-semibold text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

const inputClasses =
  "mt-1 block w-full rounded-lg border border-line bg-background px-3 py-2 text-sm text-ink placeholder:text-ink-faint focus:border-primary focus:outline-2 focus:outline-offset-1 focus:outline-primary disabled:bg-surface disabled:text-ink-faint";

export function TextInput(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={cn(inputClasses, props.className)} />;
}

export function TextArea(props: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea {...props} className={cn(inputClasses, "font-mono text-xs", props.className)} />;
}

export function SelectInput({
  className,
  children,
  ...props
}: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select {...props} className={cn(inputClasses, "h-10", className)}>
      {children}
    </select>
  );
}
