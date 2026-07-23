import { AppError } from "../../errors.js";

/** Server-side session seam. The real Comunio login flow remains disabled until manually verified. */
export interface ComunioSessionProvider {
  ensureSession(connectionKey: string): Promise<void>;
  clearSession(connectionKey: string): void;
}

export class UnverifiedComunioSessionProvider implements ComunioSessionProvider {
  async ensureSession(): Promise<void> {
    throw new AppError(503, "COMUNIO_LOGIN_FLOW_UNVERIFIED", "Der Comunio-Login-Ablauf ist noch nicht verifiziert.");
  }
  clearSession(): void {}
}
