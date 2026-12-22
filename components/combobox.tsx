"use client";

import { Fragment, useEffect, useRef, useState, type ReactNode } from "react";

import { ChoiceMark } from "@/components/choice-mark";
import { matchesSearch } from "@/lib/product-search";

/**
 * `aliases`: other names the typed text may find it by (a merchandise's game names).
 * `mark`: shown before `label` in the list (an emoji, a symbol), in a slot as wide
 * for every choice; the field still shows `name` once picked.
 */
export type Choice<T> = {
  id: T;
  name: string;
  group?: string;
  aliases?: readonly string[];
  mark?: ReactNode;
  label?: string;
};

type Common<T> = {
  id: string;
  choices: Choice<T>[];
  /** Accessible name of the list, e.g. "Marchandises". */
  listLabel: string;
  name?: string;
  required?: boolean;
  placeholder?: string;
  maxLength?: number;
  multiple?: false;
};

/** The field's value is one of the choices, sent by id in a hidden field. */
type Picked<T> = Common<T> & {
  free?: false;
  /** Stay at the end of the list whatever is typed (e.g. "Autre article"). */
  extras?: Choice<T>[];
  /** The extra that Enter or Tab picks when the typed text matches nothing (e.g. "Autre article"). */
  fallback?: T;
  value: T | null;
  /** `typed`: the text the member had typed to find the choice, empty when they typed nothing. */
  onChange: (id: T, typed: string) => void;
  /** Shown when the typed text matches nothing. */
  emptyText: string;
  /** Why the form is refused when Tab left a text that matches nothing. */
  strayText?: string;
};

/** The field's value is the text itself; the choices only suggest names. */
type Typed<T> = Common<T> & {
  free: true;
  value: string;
  onChange: (text: string) => void;
};

/**
 * The field's value is any number of the choices, ticked in its list (a
 * filter): the field shows `summary` until something is typed.
 */
type Many<T> = Omit<Common<T>, "name" | "required" | "maxLength" | "multiple"> & {
  multiple: true;
  value: T[];
  onChange: (ids: T[]) => void;
  summary: string;
  /** Shown when the typed text matches nothing. */
  emptyText: string;
  /** The last line of the list, which unticks everything (e.g. "Tout montrer"), while something is ticked. */
  clearText: string;
};

// Set by focusCombobox for the focus it gives: the list stays closed until the member types.
let quietFocus = false;

/**
 * Puts the cursor in a combobox without opening its list, which would cover
 * what is below it (e.g. the button that has just added the line).
 */
export function focusCombobox(id: string) {
  quietFocus = true;
  document.getElementById(id)?.focus();
  quietFocus = false;
}

/**
 * A field you can type into, with a list below it that the text filters as
 * you type: a click, or the arrows then Enter, picks a choice. Choices that
 * carry a `group` are listed under its heading.
 *
 * Two kinds. By default the value must be one of the choices: Escape or
 * leaving the field keeps the one already chosen; after typing, Tab picks the
 * highlighted match and moves on, or, in a field sent with a form, keeps a
 * text that matches nothing (the form is then refused until a choice is
 * picked); with a `fallback`, Enter or Tab on such a text picks it instead,
 * and `required` refuses the
 * form while nothing is chosen. With `free`, any text is a value: the
 * choices are suggestions, nothing is highlighted until the arrows move, so
 * Enter on a new name submits the form like a plain field. With `multiple`,
 * a click or Enter ticks or unticks a choice and the list stays open.
 */
export function Combobox<T extends number | string>(props: Picked<T> | Typed<T>): ReactNode;
export function Combobox<T extends number | string>(props: Many<T>): ReactNode;
export function Combobox<T extends number | string>(props: Picked<T> | Typed<T> | Many<T>) {
  if (props.multiple) return <ManyCombobox {...props} />;
  return <OneCombobox {...props} />;
}

function OneCombobox<T extends number | string>(props: Picked<T> | Typed<T>) {
  const { id, choices, listLabel, name, required, placeholder, maxLength } = props;
  const extras = props.free ? [] : (props.extras ?? []);
  const fallback = props.free ? undefined : extras.find((c) => c.id === props.fallback);
  const all = [...choices, ...extras];
  const selected = props.free ? undefined : all.find((c) => c.id === props.value);
  const [pickedText, setPickedText] = useState(selected?.name ?? "");
  const text = props.free ? props.value : pickedText;
  const [editing, setEditing] = useState(false);
  const [open, setOpen] = useState(false);
  // -1: nothing highlighted (free fields start there).
  const [active, setActive] = useState(-1);
  // Tab left the field on a text that matches no choice: the text stays, and
  // the form is refused until a choice is picked.
  const [stray, setStray] = useState(false);
  // A choice made from outside (a button that sets several fields at once) shows at once.
  const [shownValue, setShownValue] = useState(props.value);
  if (!props.free && props.value !== shownValue) {
    setShownValue(props.value);
    setPickedText(selected?.name ?? "");
    setStray(false);
  }
  const field = useRef<HTMLInputElement>(null);
  // The blur that follows Tab, or a click on a choice, must not undo the choice.
  const chosen = useRef(false);
  const strayText = props.free ? "" : (props.strayText ?? "Choisis dans la liste.");
  useEffect(() => field.current?.setCustomValidity(stray ? strayText : ""), [stray, strayText]);
  const query = text.trim().toLocaleLowerCase("fr");
  const matches =
    editing && query ? choices.filter((c) => matchesSearch(query, c.name, c.aliases)) : choices;
  // A free field hides its list when nothing matches, or when the text is exactly a choice.
  const shown = props.free
    ? matches.filter((c) => c.name.toLocaleLowerCase("fr") !== query || matches.length > 1)
    : [...matches, ...extras];
  const listOpen = open && (!props.free || shown.length > 0);
  const listId = `${id}-list`;
  const optionId = (c: Choice<T>) => `${listId}-${c.id}`;

  function setText(value: string) {
    if (props.free) props.onChange(value);
    else setPickedText(value);
  }

  function choose(c: Choice<T>) {
    if (props.free) props.onChange(c.name);
    else {
      // The choice's own name, typed in full, is not a name of its own.
      const typed = editing ? pickedText.trim() : "";
      props.onChange(c.id, typed.toLocaleLowerCase("fr") === c.name.toLocaleLowerCase("fr") ? "" : typed);
      setPickedText(c.name);
      setStray(false);
    }
    setEditing(false);
    setOpen(false);
  }

  // A choice clicked leaves the field, so the next click on it opens the list again.
  function chooseAndLeave(c: Choice<T>) {
    choose(c);
    if (document.activeElement !== field.current) return;
    chosen.current = true;
    field.current?.blur();
  }

  function close() {
    if (chosen.current) {
      chosen.current = false;
      return;
    }
    if (!props.free) setPickedText(selected?.name ?? "");
    setStray(false);
    setEditing(false);
    setOpen(false);
  }

  return (
    <div className="combobox">
      {name && !props.free && <input type="hidden" name={name} value={props.value ?? ""} />}
      <input
        ref={field}
        id={id}
        name={props.free ? name : undefined}
        role="combobox"
        aria-expanded={listOpen}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={listOpen && shown[active] ? optionId(shown[active]) : undefined}
        autoComplete="off"
        required={required}
        placeholder={placeholder}
        maxLength={maxLength}
        value={text}
        onFocus={(e) => {
          e.target.select();
          setActive(props.free ? -1 : Math.max(0, shown.findIndex((c) => c.id === props.value)));
          if (!quietFocus) setOpen(true);
        }}
        // A click opens the list again after Escape closed it, the focus still in the field.
        onClick={() => setOpen(true)}
        onBlur={close}
        onChange={(e) => {
          setText(e.target.value);
          setEditing(true);
          setActive(props.free ? -1 : 0);
          setOpen(true);
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            if (!listOpen) return setOpen(true);
            const step = e.key === "ArrowDown" ? 1 : -1;
            setActive((i) => Math.min(Math.max(i + step, 0), Math.max(shown.length - 1, 0)));
          } else if (e.key === "Enter") {
            if (!listOpen) return;
            // A free field with nothing highlighted keeps its text, and Enter submits the form.
            if (props.free && !shown[active]) return setOpen(false);
            // While the list is open, Enter belongs to it and never submits the form.
            e.preventDefault();
            // A name that matches nothing does not fall through to the extras, except to the fallback.
            if (shown[active] && (matches.length > 0 || !(editing && query))) choose(shown[active]);
            else if (fallback) choose(fallback);
          } else if (e.key === "Tab" && !props.free && editing && query) {
            // Tab moves on with the highlighted match (the first one unless the
            // arrows moved), or the fallback, or keeps the typed text when nothing matches.
            chosen.current = true;
            const match = matches.length > 0 ? (shown[active] ?? matches[0]) : fallback;
            if (match) choose(match);
            // Only a field sent with a form keeps the text, which the form then refuses;
            // elsewhere the field shows its choice again.
            else if (name) {
              setStray(true);
              setEditing(false);
              setOpen(false);
            } else {
              chosen.current = false;
              close();
            }
          } else if (e.key === "Escape") {
            close();
          }
        }}
      />
      {listOpen && (
        <ul id={listId} role="listbox" className="combobox-list" aria-label={listLabel}>
          {!props.free && matches.length === 0 && <li className="muted">{props.emptyText}</li>}
          {shown.map((c, i) => (
            <Fragment key={c.id}>
              {c.group && c.group !== shown[i - 1]?.group && (
                <li role="presentation" className="combobox-group">
                  {c.group}
                </li>
              )}
              <li
                id={optionId(c)}
                role="option"
                aria-selected={i === active}
                // Keep the focus in the field, so its blur does not close the list before the click.
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => chooseAndLeave(c)}
                onMouseEnter={() => setActive(i)}
              >
                <ChoiceText c={c} />
              </li>
            </Fragment>
          ))}
        </ul>
      )}
    </div>
  );
}

function ChoiceText<T>({ c }: { c: Choice<T> }) {
  if (c.mark === undefined) return <>{c.name}</>;
  return (
    <>
      <ChoiceMark>{c.mark}</ChoiceMark> {c.label ?? c.name}
    </>
  );
}

function ManyCombobox<T extends number | string>({
  id,
  choices,
  listLabel,
  placeholder,
  value,
  onChange,
  summary,
  emptyText,
  clearText,
}: Many<T>) {
  const [text, setText] = useState("");
  const [editing, setEditing] = useState(false);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const matches = editing ? choices.filter((c) => matchesSearch(text, c.name, c.aliases)) : choices;
  const listId = `${id}-list`;
  const clearId = `${listId}-clear`;
  // The clearing line counts as the last of the list, for the arrows and Enter.
  const lines = matches.length + (value.length > 0 ? 1 : 0);
  const optionId = (c: Choice<T>) => `${listId}-${c.id}`;

  function toggle(c: Choice<T>) {
    onChange(value.includes(c.id) ? value.filter((v) => v !== c.id) : [...value, c.id]);
  }

  function pick(i: number) {
    if (matches[i]) toggle(matches[i]);
    else if (i === matches.length && value.length > 0) clear();
  }

  // The clearing line goes away with what it clears: the highlight goes back to the first line.
  function clear() {
    onChange([]);
    setActive(0);
  }

  function close() {
    setText("");
    setEditing(false);
    setOpen(false);
  }

  return (
    <div className="combobox">
      <input
        id={id}
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={
          open ? (matches[active] ? optionId(matches[active]) : active === matches.length ? clearId : undefined) : undefined
        }
        autoComplete="off"
        placeholder={placeholder}
        value={editing ? text : summary}
        onFocus={(e) => {
          e.target.select();
          setActive(0);
          if (!quietFocus) setOpen(true);
        }}
        // A click opens the list again after Escape closed it, the focus still in the field.
        onClick={() => setOpen(true)}
        onBlur={close}
        onChange={(e) => {
          setText(e.target.value);
          setEditing(true);
          setActive(0);
          setOpen(true);
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            if (!open) return setOpen(true);
            const step = e.key === "ArrowDown" ? 1 : -1;
            setActive((i) => Math.min(Math.max(i + step, 0), Math.max(lines - 1, 0)));
          } else if (e.key === "Enter") {
            if (!open) return;
            e.preventDefault();
            pick(active);
          } else if (e.key === "Escape") {
            close();
          }
        }}
      />
      {open && (
        <ul id={listId} role="listbox" aria-multiselectable="true" className="combobox-list" aria-label={listLabel}>
          {matches.length === 0 && <li className="muted">{emptyText}</li>}
          {matches.map((c, i) => (
            <li
              key={c.id}
              id={optionId(c)}
              role="option"
              aria-selected={value.includes(c.id)}
              className={i === active ? "combobox-active" : undefined}
              // Keep the focus in the field, so its blur does not close the list before the click.
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => toggle(c)}
              onMouseEnter={() => setActive(i)}
            >
              <span className="combobox-tick" aria-hidden="true" />
              <ChoiceText c={c} />
            </li>
          ))}
          {value.length > 0 && (
            <li
              id={clearId}
              role="option"
              aria-selected={false}
              className={`combobox-clear${active === matches.length ? " combobox-active" : ""}`}
              onMouseDown={(e) => e.preventDefault()}
              onClick={clear}
              onMouseEnter={() => setActive(matches.length)}
            >
              {clearText}
            </li>
          )}
        </ul>
      )}
    </div>
  );
}
