import type { Metadata } from "next";
import Link from "next/link";
import { LogIn } from "lucide-react";
import { discordConfigured } from "@/lib/auth/discord";
import { isBardInvitationOpen } from "@/lib/bards";
import { SPENT } from "@/lib/invitations";
import { previewMetadata } from "@/lib/link-preview";
import { BARDES_LOGO } from "@/lib/logo";
import { BARDES_PREVIEW } from "@/lib/page-previews";
import { BARDES_PATH, bardInvitationPath } from "@/lib/paths";

export const dynamic = "force-dynamic";

/** Its tab and link preview are the bards' page's: nothing of the Codex. */
export async function generateMetadata({ params }: { params: Promise<{ token: string }> }): Promise<Metadata> {
  const token = (await params).token.slice(0, 100);
  return {
    title: BARDES_PREVIEW.title,
    icons: { icon: { url: BARDES_LOGO, type: "image/svg+xml" } },
    ...(await previewMetadata(BARDES_PREVIEW, bardInvitationPath(token))),
  };
}

/**
 * /les-bardes-de-libreciel/invitation/<token>: the link the super admin gave
 * someone to send songs. Taking it with Discord makes them a bard who sends.
 */
export default async function BardInvitation({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ discord?: string }>;
}) {
  const token = (await params).token.slice(0, 100);
  const [invited, { discord }] = await Promise.all([isBardInvitationOpen(token), searchParams]);

  return (
    <main className="gate">
      <div className="gate-card">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="brand-mark" src={BARDES_LOGO} alt="" />
        <h1>Les bardes de Libreciel</h1>
        {!invited ? (
          <p className="notice error" role="alert" style={{ textAlign: "left" }}>
            {SPENT}
          </p>
        ) : (
          <>
            <p>Tu es invité à envoyer tes musiques.</p>
            {discord === "erreur" && (
              <p className="notice error" role="alert" style={{ textAlign: "left" }}>
                La connexion avec Discord n&apos;a pas abouti. Réessaie.
              </p>
            )}
            {discordConfigured() && (
              <a
                className="btn btn-discord"
                href={`${BARDES_PATH}/connexion?invitation=${encodeURIComponent(token)}`}
              >
                <LogIn size={14} /> Se connecter avec Discord
              </a>
            )}
          </>
        )}
        <p className="small">
          <Link href={BARDES_PATH}>Écouter l&apos;album</Link>
        </p>
      </div>
    </main>
  );
}
