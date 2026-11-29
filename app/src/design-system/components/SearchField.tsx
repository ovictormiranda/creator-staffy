import { cn } from "@/lib/cn";

export interface SearchFieldProps extends React.InputHTMLAttributes<HTMLInputElement> {
  /** Dica de teclado no fim, ex.: "⌘K". */
  shortcut?: string;
}

export function SearchField({ shortcut, className, ...rest }: SearchFieldProps) {
  return (
    <label className={cn("cs-search", className)}>
      <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" aria-hidden>
        <circle cx={7} cy={7} r={4.5} />
        <path d="m10.5 10.5 3 3" />
      </svg>
      <input type="search" aria-label={rest.placeholder || "Search"} {...rest} />
      {shortcut ? <kbd className="cs-kbd">{shortcut}</kbd> : null}
    </label>
  );
}
