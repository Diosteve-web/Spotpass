declare module "@paystack/inline-js" {
  export type PaystackTransactionResult = {
    id: number;
    reference: string;
    message: string;
  };

  export type PaystackResumeCallbacks = {
    onSuccess?: (transaction: PaystackTransactionResult) => void;
    onCancel?: () => void;
    onError?: (error: { message: string }) => void;
    onLoad?: (transaction: { id: number; accessCode: string }) => void;
  };

  export default class Paystack {
    resumeTransaction(
      accessCode: string,
      callbacks?: PaystackResumeCallbacks,
    ): unknown;
  }
}
