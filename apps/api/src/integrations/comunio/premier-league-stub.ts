import { AppError } from "../../errors.js";
import type {
  ComunioClient,
  ComunioConnectionReference,
  ComunioConnectionStatus
} from "./types.js";

export type PremierLeagueComunioConfig = {
  provider: string;
  baseUrl: string;
  loginUrl: string;
  apiBaseUrl: string;
  communityId: string;
};

/**
 * Bewusst inaktiver Adapter. Er führt weder Login noch HTTP-Anfragen aus.
 * Die tatsächlichen Premier-League-Adressen und Endpoints sind noch unbekannt.
 */
export class PremierLeagueComunioStub implements ComunioClient {
  constructor(private readonly config: PremierLeagueComunioConfig) {}

  async getStatus(connection: ComunioConnectionReference): Promise<ComunioConnectionStatus> {
    const missing = this.missingConfiguration(connection);
    return {
      configured: missing.length === 0,
      active: false,
      message: missing.length
        ? `Comunio-Integration ist unvollständig konfiguriert: ${missing.join(", ")}.`
        : "Comunio-Integration ist vorbereitet, aber in dieser Phase bewusst deaktiviert."
    };
  }

  async verifyConnection(connection: ComunioConnectionReference): Promise<void> {
    const missing = this.missingConfiguration(connection);
    if (missing.length) {
      throw new AppError(
        503,
        "COMUNIO_CONFIGURATION_INCOMPLETE",
        `Comunio-Integration ist unvollständig konfiguriert: ${missing.join(", ")}.`
      );
    }
    throw new AppError(
      501,
      "COMUNIO_INTEGRATION_DISABLED",
      "Die Premier-League-Comunio-Verbindung ist in dieser Entwicklungsphase noch nicht aktiv."
    );
  }

  private missingConfiguration(connection: ComunioConnectionReference): string[] {
    const values = {
      COMMUNIO_PROVIDER: this.config.provider,
      COMMUNIO_BASE_URL: this.config.baseUrl,
      COMMUNIO_LOGIN_URL: this.config.loginUrl,
      COMMUNIO_API_BASE_URL: this.config.apiBaseUrl,
      COMMUNIO_COMMUNITY_ID: connection.communityId || this.config.communityId
    };
    return Object.entries(values).filter(([, value]) => !value).map(([key]) => key);
  }
}
