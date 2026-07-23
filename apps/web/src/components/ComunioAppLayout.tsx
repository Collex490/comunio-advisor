import { ComunioDataProvider } from "../comunio/ComunioDataContext";
import { Layout } from "./Layout";
import { ClubBrandingProvider } from "../club/ClubBrandingContext";
import { PlayerDetailDrawerProvider } from "./PlayerDetailDrawer";

export function ComunioAppLayout() {
  return <ClubBrandingProvider><ComunioDataProvider><PlayerDetailDrawerProvider><Layout showComunioStatus /></PlayerDetailDrawerProvider></ComunioDataProvider></ClubBrandingProvider>;
}
