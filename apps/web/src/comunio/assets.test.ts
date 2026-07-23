import { describe, expect, it } from "vitest";
import { getComunioClubLogoUrl, getComunioPlayerPhotoUrl } from "./assets";

describe("Comunio asset URLs", () => {
  it("builds the verified player photo URL and supports sizes", () => {
    expect(getComunioPlayerPhotoUrl("12345")).toBe("https://www.comunio.co.uk/api/players/12345/photo?size=b");
    expect(getComunioPlayerPhotoUrl("12345", "s")).toBe("https://www.comunio.co.uk/api/players/12345/photo?size=s");
  });

  it("builds the verified club logo URL and supports sizes", () => {
    expect(getComunioClubLogoUrl("77")).toBe("https://classic.comunio.co.uk/clubImg.phtml/77.gif?size=25");
    expect(getComunioClubLogoUrl("77", 50)).toBe("https://classic.comunio.co.uk/clubImg.phtml/77.gif?size=50");
  });

  it("rejects missing and malformed ids", () => {
    expect(getComunioPlayerPhotoUrl(null)).toBeNull();
    expect(getComunioPlayerPhotoUrl("../secret")).toBeNull();
    expect(getComunioClubLogoUrl(undefined)).toBeNull();
    expect(getComunioClubLogoUrl("club" as string)).toBeNull();
  });
});
