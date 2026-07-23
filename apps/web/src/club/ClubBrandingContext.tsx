import { ClubProfileResponseSchema, type ClubProfile } from "@comunio/contracts";
import { createContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { fetchApi } from "../api/client";

type BrandingState={profile:ClubProfile|null;refresh:()=>Promise<void>};
export const ClubBrandingContext=createContext<BrandingState|null>(null);
export function ClubBrandingProvider({children}:{children:ReactNode}){const [profile,setProfile]=useState<ClubProfile|null>(null); async function refresh(){try{setProfile((await fetchApi("/me/club-profile",ClubProfileResponseSchema)).profile);}catch{setProfile(null);}} useEffect(()=>{void refresh();},[]); const value=useMemo(()=>({profile,refresh}),[profile]); return <ClubBrandingContext.Provider value={value}><div style={profile?({"--club-primary":profile.primaryColor,"--club-secondary":profile.secondaryColor,"--club-accent":profile.accentColor??profile.primaryColor} as React.CSSProperties):undefined}>{children}</div></ClubBrandingContext.Provider>;}
