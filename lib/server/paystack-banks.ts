type PaystackBank = { id?: number; name?: string; code?: string; active?: boolean };

function getSecret() {
  const secret = process.env.PAYSTACK_SECRET_KEY?.trim();
  if (!secret) throw new Error("Paystack is not configured.");
  return secret;
}

export async function getNigerianBanks() {
  const response = await fetch(
    "https://api.paystack.co/bank?country=nigeria&currency=NGN&type=nuban&perPage=100",
    { headers: { Authorization: `Bearer ${getSecret()}` }, cache: "no-store", signal: AbortSignal.timeout(10_000) },
  );
  const payload = await response.json() as { status?: boolean; message?: string; data?: PaystackBank[] };
  if (!response.ok || !payload.status || !Array.isArray(payload.data)) {
    throw new Error(payload.message || "Could not load Nigerian banks from Paystack.");
  }
  return payload.data
    .filter((bank) => bank.active !== false && typeof bank.name === "string" && typeof bank.code === "string")
    .map((bank) => ({ id: bank.id ?? null, name: bank.name!, code: bank.code! }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export async function resolveNigerianAccount(accountNumber: string, bankCode: string) {
  const query = new URLSearchParams({ account_number: accountNumber, bank_code: bankCode });
  const response = await fetch(`https://api.paystack.co/bank/resolve?${query}`, {
    headers: { Authorization: `Bearer ${getSecret()}` },
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });
  const payload = await response.json() as {
    status?: boolean;
    message?: string;
    data?: { account_name?: string; account_number?: string };
  };
  if (!response.ok || !payload.status || payload.data?.account_number !== accountNumber || !payload.data.account_name) {
    throw new Error(payload.message || "Paystack could not verify this bank account.");
  }
  return { accountName: payload.data.account_name.trim(), accountNumber: payload.data.account_number };
}

export function maskAccountNumber(accountNumber: string) {
  return `${"•".repeat(Math.max(0, accountNumber.length - 4))}${accountNumber.slice(-4)}`;
}
