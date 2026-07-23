import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { AppError } from "../errors.js";

export class ExternalAccountEncryptionService {
  constructor(
    private readonly encodedKey: string,
    private readonly keyVersion: string
  ) {}

  encrypt(secret: string): string {
    const key = this.key();
    const iv = randomBytes(12);
    const cipher = createCipheriv("aes-256-gcm", key, iv);
    const ciphertext = Buffer.concat([cipher.update(secret, "utf8"), cipher.final()]);
    const tag = cipher.getAuthTag();
    return [
      "v1",
      this.keyVersion,
      iv.toString("base64url"),
      tag.toString("base64url"),
      ciphertext.toString("base64url")
    ].join(".");
  }

  decrypt(value: string): string {
    const [format, keyVersion, ivValue, tagValue, ciphertextValue] = value.split(".");
    if (format !== "v1" || keyVersion !== this.keyVersion || !ivValue || !tagValue || !ciphertextValue) {
      throw new AppError(500, "ENCRYPTED_SECRET_INVALID", "Gespeicherte Zugangsdaten können nicht gelesen werden.");
    }
    const key = this.key();
    try {
      const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(ivValue, "base64url"));
      decipher.setAuthTag(Buffer.from(tagValue, "base64url"));
      return Buffer.concat([
        decipher.update(Buffer.from(ciphertextValue, "base64url")),
        decipher.final()
      ]).toString("utf8");
    } catch {
      throw new AppError(500, "ENCRYPTED_SECRET_INVALID", "Gespeicherte Zugangsdaten können nicht gelesen werden.");
    }
  }

  private key(): Buffer {
    if (!this.encodedKey) {
      throw new AppError(
        503,
        "ENCRYPTION_NOT_CONFIGURED",
        "Die Verschlüsselung externer Konten ist nicht konfiguriert."
      );
    }
    const key = Buffer.from(this.encodedKey, "base64");
    if (key.length !== 32 || !this.keyVersion) {
      throw new AppError(500, "ENCRYPTION_CONFIGURATION_INVALID", "Die Verschlüsselungskonfiguration ist ungültig.");
    }
    return key;
  }
}
