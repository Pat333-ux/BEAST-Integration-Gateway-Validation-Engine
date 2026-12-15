
import { consentRepository } from "../repositories/consentRepository.js";
import type {
  ConsentAuthorizationRequest,
  ConsentAuthorizationResult,
  ConsentGrant
} from "../types/consent.js";

export class ConsentValidationService {
  async authorize(
    request: ConsentAuthorizationRequest
  ): Promise<ConsentAuthorizationResult> {
    const now = request.requestedAt
      ? new Date(request.requestedAt)
      : new Date();

    if (Number.isNaN(now.getTime())) {
      return {
        authorized: false,
        reason: "Invalid authorization request timestamp."
      };
    }

    const grants =
      await consentRepository.findActiveForResident(
        request.residentId,
        request.recipientOrganizationId,
        request.purpose,
        now
      );

    if (grants.length === 0) {
      return {
        authorized: false,
        reason: "No active consent grant was found."
      };
    }

    const matchingGrant = grants.find((grant) =>
      this.coversRequestedCategories(
        grant,
        request.dataCategories
      )
    );

    if (!matchingGrant) {
      return {
        authorized: false,
        reason:
          "Consent does not cover every requested data category."
      };
    }

    return {
      authorized: true,
      consentId: matchingGrant.consentId
    };
  }

  private coversRequestedCategories(
    grant: ConsentGrant,
    requestedCategories: string[]
  ): boolean {
    if (requestedCategories.length === 0) {
      return false;
    }

    const authorizedCategories = new Set(
      grant.dataCategories
    );

    return requestedCategories.every((category) =>
      authorizedCategories.has(category)
    );
  }
}

export const consentValidationService =
  new ConsentValidationService();
