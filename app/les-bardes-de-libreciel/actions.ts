"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { currentBard, endBardSession } from "@/lib/auth/bard-session";
import { currentAccount } from "@/lib/auth/session";
import { createBardInvitation } from "@/lib/bards";
import { UserError, attempt } from "@/lib/errors";
import { optionalText } from "@/lib/forms";
import { BARDES_PATH, bardInvitationPath } from "@/lib/paths";
import { countPlay, editSong, finishSong, prepareSong, removeSong, type SongDraft } from "@/lib/songs";

export async function logoutBard() {
  await endBardSession();
  redirect(BARDES_PATH);
}

async function signedInBard() {
  const bard = await currentBard();
  if (!bard) throw new UserError("Connecte-toi avec Discord pour gérer tes musiques.");
  return bard;
}

/** First step of sending a song: where the browser sends the file, and the ticket for the second. */
export async function prepareSongAction(draft: SongDraft) {
  return attempt(async () =>
    prepareSong(await signedInBard(), {
      title: String(draft.title ?? ""),
      artist: String(draft.artist ?? ""),
      size: Number(draft.size),
      type: String(draft.type ?? ""),
    }),
  );
}

/** Second step, once the file is sent: the song joins the page. */
export async function finishSongAction(ticket: string) {
  const done = await attempt(async () => finishSong(await signedInBard(), String(ticket)));
  if (done.ok) revalidatePath(BARDES_PATH);
  return done;
}

/** A song was listened to: anyone may count it, no account needed to listen. */
export async function countPlayAction(songId: number) {
  await countPlay(Number(songId));
}

/** A bard renames one of their songs. */
export async function editSongAction(songId: number, draft: { title: string; artist: string }) {
  const done = await attempt(async () =>
    editSong(await signedInBard(), Number(songId), { title: String(draft.title ?? ""), artist: String(draft.artist ?? "") }),
  );
  if (done.ok) revalidatePath(BARDES_PATH);
  return done;
}

/** A bard takes one of their songs off the album. */
export async function removeSongAction(songId: number) {
  const done = await attempt(async () => removeSong(await signedInBard(), Number(songId)));
  if (done.ok) revalidatePath(BARDES_PATH);
  return done;
}

export type BardInvitationState = { ok: true; link: string; name: string | null } | { ok: false; message: string } | null;

/** The super admin, signed in to the shops, makes a link that lets someone send songs. */
export async function inviteBard(_prev: BardInvitationState, formData: FormData): Promise<BardInvitationState> {
  const account = await currentAccount();
  const name = optionalText(formData, "name", 60);
  const made = await attempt(async () => {
    if (!account) throw new UserError("Seul le super admin peut inviter un barde.");
    return createBardInvitation(account, name);
  });
  if (!made.ok) return { ok: false, message: made.message };
  revalidatePath(BARDES_PATH);
  return { ok: true, link: bardInvitationPath(made.value), name };
}
