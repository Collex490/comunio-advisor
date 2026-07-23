import { ClubProfileInputSchema, type ClubProfileInput } from "@comunio/contracts";

export function buildClubProfilePayload(input: ClubProfileInput): ClubProfileInput { return ClubProfileInputSchema.parse(input); }
