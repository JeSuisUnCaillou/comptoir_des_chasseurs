import { PageHead } from "@/components/page-head";
import { WeekCard } from "@/components/week-card";
import { requireMember } from "@/lib/auth/session";
import { weekTills } from "@/lib/register";

export default async function Semaines() {
  const member = await requireMember();
  const weeks = await weekTills(member.shop);

  return (
    <>
      <PageHead title="Semaines">Les chiffres de chaque semaine, entre deux fins de semaine déclarées.</PageHead>
      <div className="week-grid">
        {weeks.map((week) => (
          <WeekCard key={week.number} week={week} />
        ))}
      </div>
    </>
  );
}
