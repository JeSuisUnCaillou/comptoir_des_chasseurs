import { redirect } from "next/navigation";
import { BARDES_PATH } from "@/lib/paths";

/**
 * /les-bardes-de-libreciel/invitation/<token>: the bards' invitation links
 * are gone (#668); one still shared somewhere leads to the bards' page.
 */
export default function BardInvitation() {
  redirect(BARDES_PATH);
}
