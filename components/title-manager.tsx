"use client";

import { Plus, Trash2 } from "lucide-react";
import { useActionState, useEffect, useState, type ReactNode } from "react";
import { saveTitle, saveTitleOrder, type TitleFormState } from "@/app/[boutique]/membres/actions";
import { SortableList } from "@/components/sortable-list";
import { keepValues } from "@/components/keep-values";
import { TITLE_COLORS, titleBadgeClass } from "@/lib/title-colors";

export type ManagedTitle = { id: number; name: string; color: string | null; members: number };

function Feedback({ state }: { state: TitleFormState }) {
  if (!state) return null;
  return "error" in state ? (
    <p className="small minus" role="alert">
      {state.error}
    </p>
  ) : (
    <p className="small muted" role="status">
      {state.ok}
    </p>
  );
}

/** One title: its handle to move it, its name to change, how many members hold it, and its deletion. */
function TitleRow({ title, maxLength, handle }: { title: ManagedTitle; maxLength: number; handle: ReactNode }) {
  const [state, action, pending] = useActionState<TitleFormState, FormData>(saveTitle, null);
  return (
    <div className="named-row" data-testid={`titre-${title.name}`}>
      {handle}
      <form onSubmit={keepValues(action)} className="inline-form">
        <input type="hidden" name="id" value={title.id} />
        <input
          name="name"
          required
          maxLength={maxLength}
          defaultValue={title.name}
          aria-label={`Nom du titre ${title.name}`}
        />
        <button className="btn btn-small" type="submit" disabled={pending}>
          Renommer
        </button>
        <button
          className="icon-btn"
          type="submit"
          name="intent"
          value="supprimer"
          formNoValidate
          disabled={pending}
          title={`Supprimer le titre ${title.name}`}
          aria-label={`Supprimer le titre ${title.name}`}
        >
          <Trash2 size={16} />
        </button>
      </form>
      <form action={action} className="title-colors" aria-label={`Couleur du titre ${title.name}`}>
        <input type="hidden" name="id" value={title.id} />
        <input type="hidden" name="intent" value="couleur" />
        <span className={titleBadgeClass(title.color)}>{title.name}</span>
        {[["", "Sans couleur"], ...Object.entries(TITLE_COLORS)].map(([key, label]) => (
          <button
            key={key}
            type="submit"
            name="color"
            value={key}
            disabled={pending}
            className={`title-swatch ${key ? `title-${key}` : "title-none"}`}
            aria-pressed={(title.color ?? "") === key}
            title={label}
            aria-label={label}
          />
        ))}
      </form>
      <p className="small muted">
        {title.members} membre{title.members > 1 ? "s" : ""}
      </p>
      <Feedback state={state} />
    </div>
  );
}

/** A new title, the form emptied once it is added. */
function AddTitle({ maxLength }: { maxLength: number }) {
  const [state, action, pending] = useActionState<TitleFormState, FormData>(saveTitle, null);
  const [key, setKey] = useState(0);
  useEffect(() => {
    if (state && "ok" in state) setKey((k) => k + 1);
  }, [state]);
  return (
    <>
      <form key={key} onSubmit={keepValues(action)} className="inline-form named-add">
        <input name="name" required maxLength={maxLength} aria-label="Nouveau titre" placeholder="Nouveau titre" />
        <button className="btn btn-small" type="submit" disabled={pending}>
          <Plus size={14} /> Ajouter
        </button>
      </form>
      <Feedback state={state} />
    </>
  );
}

/** The shop's titles on Gérer les titres, highest first: reorder, rename, add, delete. */
export function TitleManager({ titles, maxLength }: { titles: ManagedTitle[]; maxLength: number }) {
  return (
    <>
      {titles.length > 0 && (
        <SortableList items={titles} label="Titres de la boutique" className="named-list" save={saveTitleOrder}>
          {(t, handle) => <TitleRow title={t} maxLength={maxLength} handle={handle} />}
        </SortableList>
      )}
      <AddTitle maxLength={maxLength} />
    </>
  );
}
