import { PageHead } from "@/components/page-head";
import { WeekCard } from "@/components/week-card";
import { requireMember } from "@/lib/auth/session";
import { shopPath } from "@/lib/paths";
import { weekTills } from "@/lib/register";

export default async function Semaines() {
  const member = await requireMember();
  const weeks = await weekTills(member.shop);

  return (
    <>
      <PageHead title="Semaines" />
      <div className="week-list">
        {weeks.map((week) => (
          <WeekCard key={week.number} week={week} href={shopPath(member.shop.slug, `/achat-vente?semaine=${week.number}`)} />
        ))}
      </div>
    </>
  );
}
