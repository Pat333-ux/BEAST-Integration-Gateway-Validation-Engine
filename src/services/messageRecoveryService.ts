
import { messageRepository } from "../repositories/messageRepository.js";
import type { IntegrationMessage } from "../types/integration.js";

export interface RecoveryResult {
  messageId: string;
  recovered: boolean;
  nextAttemptAt?: string;
  reason?: string;
}

export interface RecoveryConfiguration {
  maxAttempts: number;
  initialDelayMs: number;
  maximumDelayMs: number;
}

const DEFAULT_CONFIGURATION: RecoveryConfiguration = {
  maxAttempts: 5,
  initialDelayMs: 5_000,
  maximumDelayMs: 15 * 60 * 1_000
};

export class MessageRecoveryService {
  constructor(
    private readonly configuration: RecoveryConfiguration =
      DEFAULT_CONFIGURATION
  ) {}

  async recover(
    message: IntegrationMessage,
    errorMessage: string
  ): Promise<RecoveryResult> {
    if (message.status === "delivered") {
      return {
        messageId: message.messageId,
        recovered: false,
        reason: "Delivered messages are not eligible for recovery."
      };
    }

    if (message.status === "dead_letter") {
      return {
        messageId: message.messageId,
        recovered: false,
        reason: "Message is already in dead-letter status."
      };
    }

    if (
      message.attemptCount >=
      this.configuration.maxAttempts
    ) {
      await messageRepository.updateStatus(
        message.messageId,
        "dead_letter",
        errorMessage
      );

      return {
        messageId: message.messageId,
        recovered: false,
        reason: "Maximum delivery attempts reached."
      };
    }

    const exponent = Math.max(message.attemptCount, 0);

    const delay = Math.min(
      this.configuration.initialDelayMs *
        Math.pow(2, exponent),
      this.configuration.maximumDelayMs
    );

    // Add up to 20% jitter to reduce synchronized retries.
    const jitter = Math.floor(Math.random() * delay * 0.2);
    const nextAttempt = new Date(Date.now() + delay + jitter);

    const updated = await messageRepository.scheduleRetry(
      message.messageId,
      nextAttempt,
      errorMessage
    );

    if (!updated) {
      return {
        messageId: message.messageId,
        recovered: false,
        reason: "Message could not be updated."
      };
    }

    return {
      messageId: message.messageId,
      recovered: true,
      nextAttemptAt: nextAttempt.toISOString()
    };
  }

  async recoverBatch(
    messages: IntegrationMessage[]
  ): Promise<RecoveryResult[]> {
    const results: RecoveryResult[] = [];

    for (const message of messages) {
      const result = await this.recover(
        message,
        message.lastError ?? "Delivery failed."
      );

      results.push(result);
    }

    return results;
  }
}

export const messageRecoveryService =
  new MessageRecoveryService();
