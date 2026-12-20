/** The « Régularisation du stock » box of a stock movement, with what it changes written under it. */
export function RegularizationCheck({ defaultChecked, hint }: { defaultChecked?: boolean; hint: string }) {
  return (
    <div className="check-with-hint">
      <label className="check">
        <input
          type="checkbox"
          name="regularisation"
          defaultChecked={defaultChecked}
          aria-describedby="regularisation-hint"
        />{" "}
        Régularisation du stock
      </label>
      <p id="regularisation-hint" className="small muted">
        {hint}
      </p>
    </div>
  );
}
