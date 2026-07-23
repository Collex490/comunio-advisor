import { useContext } from "react";
import { ClubBrandingContext } from "./ClubBrandingContext";

export function useClubBranding(){const value=useContext(ClubBrandingContext);if(!value)throw new Error("useClubBranding must be used inside ClubBrandingProvider");return value;}
export function useOptionalClubBranding(){return useContext(ClubBrandingContext);}
