import * as Popover from "@radix-ui/react-popover";
import {
  Children,
  Fragment,
  isValidElement,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import type { KeyboardEvent, ReactElement, ReactNode } from "react";

const cx = (...parts: (string | false | undefined)[]) => parts.filter(Boolean).join(" ");

export interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

/** What onChange receives: the part of a native change event that call sites read. */
export interface SelectChangeEvent {
  target: { name: string; value: string };
  currentTarget: { name: string; value: string };
}

export type SelectSize = "sm" | "md" | "lg";

export interface SelectProps {
  id?: string;
  name?: string;
  /** Controlled value. Omit it, with defaultValue, to leave the select uncontrolled. */
  value?: string;
  defaultValue?: string;
  onChange?: (event: SelectChangeEvent) => void;
  disabled?: boolean;
  required?: boolean;
  size?: SelectSize;
  className?: string;
  title?: string;
  /** Id of the element that names the popup list. Defaults to the trigger itself. */
  listLabelledBy?: string;
  /** Options as data. Use this or `<option>` children. */
  options?: SelectOption[];
  /** `<option>` children, as for a native select. */
  children?: ReactNode;
  /** Shown when nothing matches the value. Without one, the first option shows, as in a native select. */
  placeholder?: string;
  /** Lists longer than this get a search box. Default 15. */
  searchThreshold?: number;
  searchLabel?: string;
  emptyText?: string;
  "aria-label"?: string;
  "aria-describedby"?: string;
  "aria-invalid"?: true | boolean;
  "aria-required"?: true | boolean;
}

export const DEFAULT_SEARCH_THRESHOLD = 15;

const textOf = (node: ReactNode): string => {
  if (node === null || node === undefined || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(textOf).join("");
  if (isValidElement(node)) return textOf((node.props as { children?: ReactNode }).children);
  return "";
};

/** Reads `<option>` elements, through fragments and arrays, into data. */
export function optionsFromChildren(children: ReactNode): SelectOption[] {
  const out: SelectOption[] = [];
  const walk = (nodes: ReactNode) => {
    Children.forEach(nodes, (child) => {
      if (!isValidElement(child)) return;
      const el = child as ReactElement<{
        value?: string | number;
        disabled?: boolean;
        children?: ReactNode;
      }>;
      if (el.type === Fragment || el.type === "optgroup") {
        walk(el.props.children);
      } else if (el.type === "option") {
        const label = textOf(el.props.children);
        out.push({
          value: el.props.value === undefined ? label : String(el.props.value),
          label,
          disabled: el.props.disabled,
        });
      }
    });
  };
  walk(children);
  return out;
}

/** Wraps the matched part of a label in <mark>. */
function Highlight({ text, query }: { text: string; query: string }) {
  const at = query ? text.toLowerCase().indexOf(query.toLowerCase()) : -1;
  if (at < 0) return <>{text}</>;
  return (
    <>
      {text.slice(0, at)}
      <mark className="kc-select__mark">{text.slice(at, at + query.length)}</mark>
      {text.slice(at + query.length)}
    </>
  );
}

const TYPEAHEAD_MS = 600;

/**
 * Custom select on the Radix popover. Lists above `searchThreshold` options get a search
 * box; shorter ones are a plain listbox. A hidden input carries name and value into forms.
 * Focus stays on the trigger for a plain listbox and moves to the search box otherwise;
 * the highlighted option is exposed with aria-activedescendant either way.
 */
export function Select({
  id: idProp,
  name,
  value: valueProp,
  defaultValue = "",
  onChange,
  disabled,
  required,
  size = "md",
  className,
  options: optionsProp,
  children,
  placeholder,
  searchThreshold = DEFAULT_SEARCH_THRESHOLD,
  listLabelledBy,
  searchLabel = "Search",
  emptyText = "No matches",
  ...aria
}: SelectProps) {
  const autoId = useId();
  const id = idProp ?? autoId;
  const listId = `${id}-list`;
  const optionId = (i: number) => `${id}-opt-${i}`;

  const options = useMemo(
    () => optionsProp ?? optionsFromChildren(children),
    [optionsProp, children],
  );
  const searchable = options.length > searchThreshold;

  const [inner, setInner] = useState(defaultValue);
  const value = valueProp ?? inner;
  // Like a native select, an unmatched value shows the first option unless a placeholder is given.
  const selected =
    options.find((o) => o.value === value) ?? (placeholder === undefined ? options[0] : undefined);
  const current = selected?.value ?? value;

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(-1);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const typed = useRef({ text: "", at: 0 });

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? options.filter((o) => o.label.toLowerCase().includes(q)) : options;
  }, [options, query]);

  const enabled = (i: number) => visible[i] !== undefined && !visible[i].disabled;
  const step = (from: number, dir: 1 | -1) => {
    for (let i = from + dir; i >= 0 && i < visible.length; i += dir) if (enabled(i)) return i;
    return from;
  };
  const edge = (dir: 1 | -1) => step(dir === 1 ? -1 : visible.length, dir);

  const openList = (at?: "first" | "last") => {
    if (disabled) return;
    setQuery("");
    const i = options.findIndex((o) => o.value === current && !o.disabled);
    setActive(at === "first" ? 0 : at === "last" ? options.length - 1 : i);
    setOpen(true);
  };

  const close = (refocus = true) => {
    setOpen(false);
    setQuery("");
    if (refocus) triggerRef.current?.focus();
  };

  const choose = (i: number) => {
    const option = visible[i];
    if (!option || option.disabled) return;
    if (valueProp === undefined) setInner(option.value);
    const target = { name: name ?? "", value: option.value };
    onChange?.({ target, currentTarget: target });
    close();
  };

  // Keep the highlighted option in view.
  useEffect(() => {
    if (!open) return;
    if (active >= 0)
      document.getElementById(optionId(active))?.scrollIntoView?.({ block: "nearest" });
  }, [open, active]);

  const typeahead = (key: string) => {
    const now = Date.now();
    const t = typed.current;
    t.text = now - t.at > TYPEAHEAD_MS ? key : t.text + key;
    t.at = now;
    const q = t.text.toLowerCase();
    const same = q.split("").every((c) => c === q[0]);
    const from = same ? active : active - 1;
    const order = [...visible.keys()];
    const rotated = [...order.slice(from + 1), ...order.slice(0, from + 1)];
    const needle = same ? q[0]! : q;
    const hit = rotated.find(
      (i) => enabled(i) && visible[i]!.label.toLowerCase().startsWith(needle),
    );
    if (hit !== undefined) setActive(hit);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const inSearch = e.currentTarget === inputRef.current;
    switch (e.key) {
      case "ArrowDown":
        e.preventDefault();
        if (!open) openList();
        else setActive((a) => (a < 0 ? edge(1) : step(a, 1)));
        return;
      case "ArrowUp":
        e.preventDefault();
        if (!open) openList();
        else setActive((a) => (a < 0 ? edge(-1) : step(a, -1)));
        return;
      case "Home":
        if (inSearch) return;
        e.preventDefault();
        if (!open) openList("first");
        setActive(edge(1));
        return;
      case "End":
        if (inSearch) return;
        e.preventDefault();
        if (!open) openList("last");
        setActive(edge(-1));
        return;
      case "PageDown":
      case "PageUp":
        if (!open) return;
        e.preventDefault();
        setActive((a) => {
          let n = a < 0 ? (e.key === "PageDown" ? -1 : visible.length) : a;
          for (let k = 0; k < 8; k += 1) n = step(n, e.key === "PageDown" ? 1 : -1);
          return n;
        });
        return;
      case "Enter":
        e.preventDefault();
        if (!open) openList();
        else if (active >= 0) choose(active);
        return;
      case " ":
        if (inSearch) return;
        e.preventDefault();
        if (!open) openList();
        else if (typed.current.text && Date.now() - typed.current.at < TYPEAHEAD_MS) typeahead(" ");
        else if (active >= 0) choose(active);
        return;
      case "Tab":
        if (open) close(false);
        return;
      default:
        if (e.key.length === 1 && !inSearch) {
          e.preventDefault();
          if (!open) openList();
          typeahead(e.key);
        }
    }
  };

  const listbox = (
    <>
      <ul
        id={listId}
        ref={listRef}
        role="listbox"
        aria-label={listLabelledBy ? undefined : aria["aria-label"]}
        aria-labelledby={listLabelledBy ?? (aria["aria-label"] ? undefined : id)}
        className="kc-select__list"
        hidden={visible.length === 0}
      >
        {visible.map((o, i) => (
          <li
            key={o.value}
            id={optionId(i)}
            role="option"
            data-value={o.value}
            aria-selected={o.value === current}
            aria-disabled={o.disabled || undefined}
            data-active={i === active || undefined}
            className="kc-select__option"
            onMouseMove={() => !o.disabled && i !== active && setActive(i)}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => choose(i)}
          >
            <span className="kc-select__label">
              <Highlight text={o.label} query={searchable ? query.trim() : ""} />
            </span>
          </li>
        ))}
      </ul>
      {visible.length === 0 && (
        <p className="kc-select__empty" role="status">
          {emptyText}
        </p>
      )}
    </>
  );

  return (
    <Popover.Root
      open={open}
      onOpenChange={(next) => {
        if (!next) close(false);
      }}
    >
      <Popover.Anchor asChild>
        <div className={cx("kc-select", className)}>
          <button
            {...aria}
            ref={triggerRef}
            id={id}
            type="button"
            role="combobox"
            aria-haspopup="listbox"
            aria-expanded={open}
            aria-controls={open ? listId : undefined}
            aria-activedescendant={
              open && !searchable && active >= 0 ? optionId(active) : undefined
            }
            disabled={disabled}
            className={cx(
              "kc-select__control",
              size !== "md" && `kc-select__control--${size}`,
              !selected && "kc-select__control--placeholder",
            )}
            onClick={() => (open ? close(false) : openList())}
            onKeyDown={onKeyDown}
          >
            <span className="kc-select__value">
              {selected ? selected.label : (placeholder ?? "")}
            </span>
          </button>
          {name !== undefined && (
            <input type="hidden" name={name} value={current} disabled={disabled} />
          )}
          {required && (
            <input
              tabIndex={-1}
              aria-hidden="true"
              className="kc-select__required"
              required
              value={current}
              onChange={() => {}}
              disabled={disabled}
            />
          )}
        </div>
      </Popover.Anchor>
      <Popover.Portal>
        <Popover.Content
          className="kc-select__popup"
          role="presentation"
          align="start"
          sideOffset={4}
          collisionPadding={8}
          onOpenAutoFocus={(e) => {
            e.preventDefault();
            if (searchable) inputRef.current?.focus();
          }}
          onCloseAutoFocus={(e) => e.preventDefault()}
          onEscapeKeyDown={(e) => {
            e.preventDefault();
            close();
          }}
          onInteractOutside={(e) => {
            if (triggerRef.current?.contains(e.target as Node)) e.preventDefault();
          }}
        >
          {searchable && (
            <div className="kc-select__search">
              <input
                ref={inputRef}
                type="text"
                role="combobox"
                aria-label={searchLabel}
                aria-expanded="true"
                aria-controls={listId}
                aria-autocomplete="list"
                aria-activedescendant={
                  active >= 0 && active < visible.length ? optionId(active) : undefined
                }
                autoComplete="off"
                spellCheck={false}
                placeholder={searchLabel}
                className="kc-input kc-input--sm"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setActive(e.target.value.trim() ? 0 : -1);
                }}
                onKeyDown={onKeyDown}
              />
            </div>
          )}
          {listbox}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
