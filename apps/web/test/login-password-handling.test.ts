import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";

const loginSource = fs.readFileSync(path.resolve("apps/web/src/pages/LoginPage.tsx"), "utf8");

describe("Login Passwortbehandlung", () => {
  it("sendet das Passwort unverändert aus einem einzelnen State-Feld", () => {
    expect(loginSource).toContain("const [password, setPassword] = useState(\"\")");
    expect(loginSource).toContain("LoginRequestSchema.safeParse({ email, password })");
    expect(loginSource).not.toContain("password.trim()");
    expect(loginSource).not.toContain("password + password");
    expect(loginSource).not.toContain("`${password}${password}`");
  });

  it("unterstützt Passwortmanager und verhindert Mehrfach-Submit", () => {
    expect(loginSource).toContain('autoComplete="username"');
    expect(loginSource).toContain('autoComplete="current-password"');
    expect(loginSource).toContain("if (submitting) return");
    expect(loginSource).toContain("disabled={submitting}");
  });
});
