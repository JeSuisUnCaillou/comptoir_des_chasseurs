"use client";

import { Plus, Settings } from "lucide-react";
import { startTransition, useActionState, useState, type FormEvent } from "react";
import { addMap, deleteMap, editMap, type MapState } from "@/app/[boutique]/carte/actions";
import { shrinkImage } from "@/components/shrink-image";
import { MAP_MAX_BYTES, MAP_MAX_SIDE, MAP_NAME_MAX } from "@/lib/shop-map";

type Chosen = { blob: Blob; width: number; height: number };

export function Status({ state }: { state: MapState }) {
  if (!state) return null;
  return (
    <p className={`small ${state.ok ? "plus" : "minus"}`} role={state.ok ? "status" : "alert"} style={{ margin: "6px 0 0" }}>
      {state.message}
    </p>
  );
}

/** A panel whose content shows once its title is pressed (not a <details>: its hidden content would still take room). */
export function Disclosure({ title, open: initial = false, children }: { title: React.ReactNode; open?: boolean; children: React.ReactNode }) {
  const [open, setOpen] = useState(initial);
  return (
    <section className="panel map-tools">
      <button className="link-button map-tools-toggle" type="button" aria-expanded={open} onClick={() => setOpen(!open)}>
        {title}
      </button>
      {open && <div className="map-tools-body">{children}</div>}
    </section>
  );
}

/** An image field whose file the page shrinks to a JPEG before it is sent. */
function ImageField({ id, label, onChosen }: { id: string; label: string; onChosen: (chosen: Chosen | null) => void }) {
  const [reading, setReading] = useState(false);
  const [ready, setReady] = useState<Chosen | null>(null);
  const [unreadable, setUnreadable] = useState(false);

  async function choose(file: File | undefined) {
    setUnreadable(false);
    setReady(null);
    onChosen(null);
    if (!file) return;
    setReading(true);
    try {
      const chosen = await shrinkImage(file, { maxSide: MAP_MAX_SIDE, type: "image/jpeg", qualities: [0.85, 0.7, 0.55], maxBytes: MAP_MAX_BYTES });
      setReady(chosen);
      onChosen(chosen);
    } catch {
      setUnreadable(true);
    } finally {
      setReading(false);
    }
  }

  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input id={id} type="file" accept="image/*" onChange={(event) => void choose(event.target.files?.[0])} aria-describedby={`${id}-hint`} />
      <span id={`${id}-hint`} className="small muted">
        {reading
          ? "Lecture de l'image…"
          : ready
            ? `Prête : ${ready.width} × ${ready.height} pixels.`
            : `Réduite à ${MAP_MAX_SIDE} pixels de côté au plus.`}
      </span>
      {unreadable && (
        <span className="small minus" role="alert">
          Ce fichier n&apos;est pas une image que le navigateur sait lire.
        </span>
      )}
    </div>
  );
}

/** The form's fields, with the shrunk image if one was chosen. */
function withImage(form: HTMLFormElement, chosen: Chosen | null) {
  const formData = new FormData(form);
  if (chosen) {
    formData.set("image", chosen.blob, "carte.jpg");
    formData.set("width", String(chosen.width));
    formData.set("height", String(chosen.height));
  }
  return formData;
}

/** « Nouvelle carte »: a name and an image, then the new map opens. */
export function NewMapForm({ open = false }: { open?: boolean }) {
  const [state, action, pending] = useActionState(addMap, null);
  const [chosen, setChosen] = useState<Chosen | null>(null);
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = withImage(event.currentTarget, chosen);
    startTransition(() => action(formData));
  }
  return (
    <Disclosure
      open={open}
      title={
        <>
          <Plus size={16} style={{ verticalAlign: "-3px" }} /> Nouvelle carte
        </>
      }
    >
      <form onSubmit={submit}>
        <div className="field">
          <label htmlFor="new-map-name">Nom de la carte</label>
          <input id="new-map-name" name="name" required maxLength={MAP_NAME_MAX} autoComplete="off" placeholder="Bruma" />
        </div>
        <ImageField id="new-map-image" label="Image de la carte" onChosen={setChosen} />
        <button className="btn" type="submit" disabled={!chosen || pending}>
          Ajouter la carte
        </button>
        <Status state={state} />
      </form>
    </Disclosure>
  );
}

/** « Réglages de la carte »: rename it, give it another image, or remove it with its points. */
export function MapSettings({ id, name, points }: { id: number; name: string; points: number }) {
  const [state, action, pending] = useActionState(editMap, null);
  const [chosen, setChosen] = useState<Chosen | null>(null);
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = withImage(event.currentTarget, chosen);
    startTransition(() => action(formData));
  }
  return (
    <Disclosure
      title={
        <>
          <Settings size={16} style={{ verticalAlign: "-3px" }} /> Réglages de la carte
        </>
      }
    >
      <form onSubmit={submit} key={`${id}-${name}`}>
        <input type="hidden" name="id" value={id} />
        <div className="field">
          <label htmlFor="map-name">Nom de la carte</label>
          <input id="map-name" name="name" defaultValue={name} required maxLength={MAP_NAME_MAX} autoComplete="off" />
        </div>
        <ImageField id="map-image" label="Nouvelle image (facultative)" onChosen={setChosen} />
        <p className="small muted">Les points gardent leur place sur une image aux mêmes proportions.</p>
        <button className="btn" type="submit" disabled={pending}>
          Enregistrer la carte
        </button>
        <Status state={state} />
      </form>
      <form
        action={deleteMap}
        className="map-delete"
        onSubmit={(event) => {
          const what = points ? `« ${name} » et ses ${points} point${points > 1 ? "s" : ""}` : `« ${name} »`;
          if (!window.confirm(`Supprimer la carte ${what} ?`)) event.preventDefault();
        }}
      >
        <input type="hidden" name="id" value={id} />
        <button className="btn minus" type="submit">
          Supprimer la carte
        </button>
      </form>
    </Disclosure>
  );
}
