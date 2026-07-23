import bcrypt from "bcryptjs";

export class PasswordService {
  private readonly dummyHash: string;

  constructor(private readonly rounds: number) {
    this.dummyHash = bcrypt.hashSync("not-a-real-user-password", rounds);
  }

  hash(password: string): Promise<string> {
    return bcrypt.hash(password, this.rounds);
  }

  verify(password: string, hash: string): Promise<boolean> {
    return bcrypt.compare(password, hash);
  }

  verifyForUnknownUser(password: string): Promise<boolean> {
    return bcrypt.compare(password, this.dummyHash);
  }
}
