/**
 * How far the stock is from what a contract asks for. Pure: the Contrats page
 * and its tests read the same numbers.
 */

export type ContractLineStock = { quantity: number; stock: number };

/** A merchandise a contract line (or a line of the État des stocks) takes, with its stock now. */
export type ContractLineChoice = {
  productId: number;
  name: string;
  unit: string;
  stock: number;
};

export type ContractLine = {
  id: number;
  /** Its own merchandise, the first of `choices`. */
  productId: number;
  quantity: number;
  /** The names of all it takes, « Smilodon ou Smilodon des Neiges ». */
  productName: string;
  unit: string;
  /** The stock of all it takes, added up. */
  stock: number;
  /** Every merchandise it takes, in the order they are taken. */
  choices: ContractLineChoice[];
};

/** A line taking `choices` (its own first): their names joined by « ou », their stock added up, its own unit. */
export function lineOf(id: number, quantity: number, [own, ...others]: [ContractLineChoice, ...ContractLineChoice[]]): ContractLine {
  const choices = [own, ...others].map(({ productId, name, unit, stock }) => ({ productId, name, unit, stock }));
  return {
    id,
    productId: own.productId,
    quantity,
    productName: choices.map((c) => c.name).join(" ou "),
    unit: own.unit,
    stock: choices.reduce((sum, c) => sum + c.stock, 0),
    choices,
  };
}

/** One line: how much of it the stock already holds (`ready`), what is missing, and its share from 0 to 1. */
export function lineProgress({ quantity, stock }: ContractLineStock) {
  const ready = Math.min(Math.max(stock, 0), quantity);
  const ratio = quantity > 0 ? ready / quantity : 1;
  return { ready, missing: quantity - ready, percent: Math.floor(ratio * 100), ratio, done: ready >= quantity };
}

/**
 * The whole contract: each line counts the same, whatever its quantity (12 000
 * cuirs weigh no more than 60 peaux de loup), so `percent` is the mean of the
 * lines' shares, rounded down so 100 % means every line is ready.
 */
export function contractProgress(lines: ContractLineStock[]) {
  const progress = lines.map(lineProgress);
  const ready = progress.filter((p) => p.done).length;
  const mean = progress.length === 0 ? 0 : progress.reduce((sum, p) => sum + p.ratio, 0) / progress.length;
  return { percent: Math.floor(mean * 100), ready, total: lines.length };
}

/**
 * What a contract's card says of it: every line in stock (« Prêt à livrer »,
 * never for a contract asking nothing), its merchandises taken out (`taken`),
 * out of the stock either way (`out`), and past its day while not delivered
 * (`today` is "YYYY-MM-DD" in Paris).
 */
export function contractStatus(
  contract: { lines: ContractLineStock[]; dueOn: string | null; delivered: boolean; takenBy: string | null },
  today: string,
) {
  const { ready, total } = contractProgress(contract.lines);
  // Taken out to be delivered: delivered or taken, the stock no longer says anything of its merchandises.
  const taken = !contract.delivered && contract.takenBy != null;
  return {
    allReady: total > 0 && ready === total,
    taken,
    out: contract.delivered || taken,
    late: !contract.delivered && contract.dueOn !== null && contract.dueOn < today,
  };
}
