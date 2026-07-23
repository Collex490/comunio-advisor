export type ComunioConnectionReference = {
  userId: string;
  teamId: string;
  provider: string;
  communityId: string;
  remoteUserId?: string;
};

export type ComunioConnectionStatus = {
  configured: boolean;
  active: boolean;
  message: string;
};

/**
 * Transportvertrag für eine spätere benutzerbezogene Comunio-Verbindung.
 * Implementierungen dürfen Anmeldedaten niemals an Browser-Clients zurückgeben.
 */
export interface ComunioClient {
  getStatus(connection: ComunioConnectionReference): Promise<ComunioConnectionStatus>;
  verifyConnection(connection: ComunioConnectionReference): Promise<void>;
}
