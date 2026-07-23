import type { UserSummary } from "@comunio/contracts";

declare global {
  namespace Express {
    interface Request {
      user?: UserSummary;
      sessionToken?: string;
    }
  }
}

export {};
