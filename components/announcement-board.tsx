import { Pencil, X } from "lucide-react";
import Link from "@/components/link";
import { takeDownAnnouncement } from "@/app/[boutique]/annonces/actions";
import { MasonryList } from "@/components/masonry-list";
import { ParchmentBody } from "@/components/parchment-body";
import { PinIcon } from "@/components/pins";
import { PINS } from "@/lib/announcement-rules";
import { canActOn, canEditAnnouncement } from "@/lib/policies";
import type { AnnouncementEntry } from "@/lib/announcements";
import type { ShopMember } from "@/lib/auth/session";
import { shopPath } from "@/lib/paths";

const dateTime = new Intl.DateTimeFormat("fr-FR", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Europe/Paris",
});

// A slight, stable tilt per parchment, so the board looks hand-pinned yet reads easily.
const TILTS = [-0.9, 0.6, -0.4, 0.8, -0.6, 0.4];

/** The wooden board with its parchments; `back` is the page showing it, where editing one comes back to. */
export function AnnouncementBoard({
  announcements,
  member,
  back,
}: {
  announcements: AnnouncementEntry[];
  member: ShopMember;
  back: string;
}) {
  return (
    <div className="board">
      <div className="board-banner">✦ Les paroles demeurent ✦</div>
      {announcements.length === 0 ? (
        <p className="board-empty">Le tableau est vide. Accroche le premier parchemin !</p>
      ) : (
        <MasonryList className="board-notes">
          {announcements.map((a) => (
            <li key={a.id}>
              <article
                className="parchment"
                aria-labelledby={`annonce-${a.id}`}
                style={{ rotate: `${TILTS[a.id % TILTS.length]}deg` }}
              >
                <span className="parchment-pin" title={PINS.find((p) => p.value === a.pin)?.label}>
                  <PinIcon pin={a.pin} size={52} />
                </span>
                {canEditAnnouncement(member, a) && (
                  <div className="parchment-actions">
                    <Link
                      href={shopPath(member.shop.slug, `/annonces/${a.id}/modifier?retour=${encodeURIComponent(back)}`)}
                      className="icon-btn"
                      aria-label={`Modifier « ${a.title} »`}
                      title="Modifier"
                    >
                      <Pencil size={16} />
                    </Link>
                    {canActOn(member, a) && (
                      <form action={takeDownAnnouncement}>
                        <input type="hidden" name="id" value={a.id} />
                        <button type="submit" className="icon-btn" aria-label={`Décrocher « ${a.title} »`} title="Décrocher">
                          <X size={16} />
                        </button>
                      </form>
                    )}
                  </div>
                )}
                <div className="parchment-flourish" aria-hidden="true">
                  ❦
                </div>
                <h3 id={`annonce-${a.id}`}>{a.title}</h3>
                <div className="parchment-rule" aria-hidden="true">
                  ——— ✦ ———
                </div>
                <ParchmentBody text={a.body} title={a.title} />
                <footer className="parchment-foot">
                  <em>Par {a.author}</em>
                  <time dateTime={a.createdAt.toISOString()}>{dateTime.format(a.createdAt)}</time>
                </footer>
              </article>
            </li>
          ))}
        </MasonryList>
      )}
      <div className="board-banner board-banner-foot">⚔ {member.shop.name} ⚔</div>
    </div>
  );
}
