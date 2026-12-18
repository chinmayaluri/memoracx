
import { HindsightClient } from "@vectorize-io/hindsight-client";

let hindsightClient: HindsightClient | null = null;

export function getHindsightClient(): HindsightClient {
  const apiKey = process.env.HINDSIGHT_API_KEY;
  const baseUrl = process.env.HINDSIGHT_BASE_URL;

  if (!apiKey || !baseUrl) {
    throw new Error(
      "Missing Hindsight API key or Base URL. Check your .env.local file."
    );
  }

  if (!hindsightClient) {
    hindsightClient = new HindsightClient({
      baseUrl,
      apiKey,
    });
  }

  return hindsightClient;
}

export function getHindsightBankId(): string {
  const bankId = process.env.HINDSIGHT_BANK_ID;

  if (!bankId) {
    throw new Error("HINDSIGHT_BANK_ID is missing from .env.local");
  }

  return bankId;
}

export function getCustomerBankId(customerId: string): string {
  const safeCustomerId = customerId
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, "-");

  if (!safeCustomerId) {
    throw new Error("Invalid customer ID.");
  }

  return `memoracx-customer-${safeCustomerId}`;
}