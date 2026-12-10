import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Les bardes de Libre-Ciel",
  description: "Les musiques des bardes de Libre-Ciel.",
};

/**
 * /les-bardes-de-libre-ciel: the bards' page, apart from the shops and open
 * to anyone, signed in or not. Its songs come in the next steps (#480-#482).
 */
export default function Bardes() {
  return (
    <main className="bardes">
      <h1>
        Les bardes de <span className="nowrap">Libre-Ciel</span>
      </h1>
      <p className="muted">Aucune musique pour l&apos;instant.</p>
    </main>
  );
}
