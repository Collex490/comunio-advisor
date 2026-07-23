import request from "supertest";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createTestApplication } from "./helpers.js";

let context: ReturnType<typeof createTestApplication>;
beforeEach(()=>{context=createTestApplication();});
afterEach(()=>context.cleanup());
async function login(email="cono@example.invalid",password="Cono-Dev-2026!"){const agent=request.agent(context.app);await agent.post("/api/v1/auth/login").send({email,password});return agent;}
const base={clubName:"Squadra Castello Calcio 2",shortName:"Squadra Castello",primaryColor:"#0B0B0B",secondaryColor:"#D4AF37",brandingEnabled:false,description:"Test 3",foundedYear:2026,motto:"Vivi, Lotta, Vinci",publicDescription:"Test 4",publicFoundedYearEnabled:true,publicHallOfFameEnabled:true,publicMottoEnabled:true,publicProfileEnabled:true,publicSquadEnabled:true,publicStadiumEnabled:true,publicTrainerEnabled:true,stadiumName:"Il Colosseo",trainerName:"Gennaro Gattuso",trainerPreferencesEnabled:false};
describe("club profile save",()=>{
 it("reproduces the reported payload and normalizes slug",async()=>{const agent=await login();const response=await agent.put("/api/v1/me/club-profile").send({...base,accentColor:null,publicSlug:"  Sqaudra--Castelloe!! "});expect(response.status).toBe(200);expect(response.body.profile.publicSlug).toBe("sqaudra-castelloe");});
 it("accepts null and omitted accentColor",async()=>{const agent=await login();expect((await agent.put("/api/v1/me/club-profile").send({...base,publicProfileEnabled:false,publicSlug:null,accentColor:null})).status).toBe(200);expect((await agent.put("/api/v1/me/club-profile").send({...base,publicProfileEnabled:false,publicSlug:null})).status).toBe(200);});
 it("requires slug for public profile and allows private profile without one",async()=>{const agent=await login();const privateResponse=await agent.put("/api/v1/me/club-profile").send({...base,publicProfileEnabled:false,publicSlug:null});expect(privateResponse.status).toBe(200);const missing=await agent.put("/api/v1/me/club-profile").send({...base,publicProfileEnabled:true,publicSlug:null});expect(missing.status).toBe(400);});
 it("returns 409 for duplicate slug",async()=>{const first=await login();expect((await first.put("/api/v1/me/club-profile").send({...base,publicSlug:"shared-slug"})).status).toBe(200);const second=await login("seed-rival@example.invalid","Rival-Dev-2026!");const duplicate=await second.put("/api/v1/me/club-profile").send({...base,publicSlug:"SHARED-SLUG"});expect(duplicate.status).toBe(409);});
 it("preserves the existing profile after failed validation",async()=>{const agent=await login();await agent.put("/api/v1/me/club-profile").send({...base,publicProfileEnabled:false,publicSlug:null,clubName:"Stable Name"});expect((await agent.put("/api/v1/me/club-profile").send({...base,publicProfileEnabled:true,publicSlug:""})).status).toBe(400);expect((await agent.get("/api/v1/me/club-profile")).body.profile.clubName).toBe("Stable Name");});
 it("rejects a nested profile body",async()=>{const agent=await login();const response=await agent.put("/api/v1/me/club-profile").send({profile:base});expect(response.status).toBe(400);});
});
