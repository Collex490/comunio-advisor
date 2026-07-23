import type { PublicClubProfile } from "@comunio/contracts";
import type { SqliteDatabase } from "../database/database.js";
import type { ClubProfileRepository } from "../repositories/club-profile-repository.js";
import type { ClubRecordService } from "./club-record-service.js";
import type { ClubProfileService } from "./club-profile-service.js";

export class PublicClubService {
  constructor(private readonly db:SqliteDatabase, private readonly profiles:ClubProfileRepository, private readonly mediaService:ClubProfileService, private readonly records:ClubRecordService, private readonly communityId:string) {}
  get(slug:string):PublicClubProfile|null {
    const p=this.profiles.getBySlug(slug); if(!p)return null;
    const base={clubName:p.clubName,shortName:p.shortName??null,primaryColor:p.primaryColor,secondaryColor:p.secondaryColor,accentColor:p.accentColor,logoUrl:p.logoMediaId?`/api/v1/public/clubs/${slug}/media/logo/original`:null,homeKitUrl:p.homeKitMediaId?`/api/v1/public/clubs/${slug}/media/home-kit/original`:null,awayKitUrl:p.awayKitMediaId?`/api/v1/public/clubs/${slug}/media/away-kit/original`:null,publicDescription:p.publicDescription??null,trainerName:p.publicTrainerEnabled?(p.trainerName??null):null,trainerUrl:p.publicTrainerEnabled&&p.trainerMediaId?`/api/v1/public/clubs/${slug}/media/trainer/original`:null,stadiumName:p.publicStadiumEnabled?(p.stadiumName??null):null,foundedYear:p.publicFoundedYearEnabled?(p.foundedYear??null):null,motto:p.publicMottoEnabled?(p.motto??null):null,captain:null,viceCaptain:null,squad:[],records:p.publicHallOfFameEnabled?this.records.list(p.localUserId,true).records.map(record=>({...record,sourceIds:[]})):[],robotsNoIndex:true};
    const players=p.publicSquadEnabled?(this.db.prepare("SELECT remote_player_id AS id,name,position,club_name AS clubName,points,market_value_cents AS marketValue FROM comunio_squad_players WHERE user_id=? ORDER BY name").all(p.localUserId) as Array<{id:string;name:string;position:string;clubName:string|null;points:number|null;marketValue:number|null}>).map(x=>({...x,marketValue:p.publicPlayerMarketValuesEnabled?x.marketValue:null,points:p.publicPlayerPointsEnabled?x.points:null,isCaptain:x.id===p.captainPlayerId,isViceCaptain:x.id===p.viceCaptainPlayerId})):[];
    return {...base,squad:players};
  }
  media(slug:string,type:string,variant:string){const p=this.profiles.getBySlug(slug);if(!p)return null;const id=type==="logo"?p.logoMediaId:type==="home-kit"?p.homeKitMediaId:type==="away-kit"?p.awayKitMediaId:p.publicTrainerEnabled?p.trainerMediaId:null;if(!id)return null;return this.mediaService.media(p.localUserId,id,variant);}
}
