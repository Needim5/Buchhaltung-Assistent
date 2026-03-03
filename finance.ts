export function calculateVatFromGross(grossAmount: number, vatRate: number): { netAmount: number; vatAmount: number } {
  const vatAmount = round(grossAmount - grossAmount / (1 + vatRate));
  const netAmount = round(grossAmount - vatAmount);
  return { netAmount, vatAmount };
}

export function aggregateMonthly(transactions: Array<{ type: "income" | "expense"; grossAmount: number }>): {
  incomeGross: number;
  expenseGross: number;
  balance: number;
} {
  const incomeGross = round(
    transactions.filter((entry) => entry.type === "income").reduce((acc, entry) => acc + entry.grossAmount, 0)
  );
  const expenseGross = round(
    transactions.filter((entry) => entry.type === "expense").reduce((acc, entry) => acc + entry.grossAmount, 0)
  );

  return {
    incomeGross,
    expenseGross,
    balance: round(incomeGross - expenseGross)
  };
}

function round(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}
