// @vitest-environment node
import { PGlite } from "@electric-sql/pglite";
import { readFileSync, readdirSync } from "node:fs";
import { afterAll, beforeAll, expect, it } from "vitest";
let db: PGlite;
const A = "11111111-1111-4111-8111-111111111111", G = "22222222-2222-4222-8222-222222222222", R = "33333333-3333-4333-8333-333333333333";
beforeAll(async () => {
 db = new PGlite();
 await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS; CREATE SCHEMA chat_private; CREATE SCHEMA realtime; CREATE FUNCTION realtime.send(jsonb,text,text,boolean) RETURNS void LANGUAGE sql AS $$SELECT$$;
 CREATE TABLE profiles(id uuid PRIMARY KEY,display_name text,username text,avatar_url text,gender text,updated_at timestamptz DEFAULT now());
 CREATE TABLE chat_rooms(id uuid PRIMARY KEY,is_lobby boolean,archived_at timestamptz);
 CREATE TABLE chat_room_members(room_id uuid,user_id uuid,PRIMARY KEY(room_id,user_id));
 CREATE TABLE chat_guest_sessions(id uuid PRIMARY KEY,nickname text,revoked_at timestamptz,expires_at timestamptz);
 CREATE TABLE chat_user_presence(presence_key text PRIMARY KEY,user_id uuid,guest_session_id uuid,room_id uuid,status text,last_seen_at timestamptz DEFAULT now());
 CREATE TABLE chat_user_blocks(blocker_id uuid,blocked_id uuid);
 CREATE TABLE chat_messages(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),room_id uuid,conversation_id uuid,sender_user_id uuid,sender_guest_id uuid,sender_name text,client_message_id uuid,kind text,body text,deleted_at timestamptz);
 GRANT SELECT ON chat_messages TO authenticated; ALTER TABLE chat_messages ENABLE ROW LEVEL SECURITY;
 CREATE FUNCTION chat_private.is_restricted(text,uuid,uuid,uuid) RETURNS boolean LANGUAGE sql AS $$SELECT $2='00000000-0000-4000-8000-000000000030'::uuid$$;
 CREATE FUNCTION chat_private.can_read_room(uuid,uuid) RETURNS boolean LANGUAGE sql AS $$SELECT $1='${R}'::uuid AND EXISTS(SELECT 1 FROM public.profiles WHERE id=$2)$$;
 CREATE FUNCTION chat_private.guest_can_read_room(uuid,uuid) RETURNS boolean LANGUAGE sql AS $$SELECT $1='${R}'::uuid AND EXISTS(SELECT 1 FROM public.chat_guest_sessions WHERE id=$2 AND revoked_at IS NULL AND expires_at>now())$$;
 CREATE FUNCTION chat_assert_messaging_permission(text,uuid,boolean) RETURNS void LANGUAGE plpgsql AS $$BEGIN RAISE EXCEPTION 'messaging_disabled'; END$$;`);
 for (const file of readdirSync("supabase/migrations").sort()) {
   const sql=readFileSync(`supabase/migrations/${file}`,"utf8");
   if(sql.includes("-- yaarzo-lobby-lifecycle") || sql.includes("-- yaarzo-lobby-presence-doorbell")) await db.exec(sql);
 }
 await db.exec(`CREATE TRIGGER enforce_permission BEFORE INSERT ON chat_messages FOR EACH ROW EXECUTE FUNCTION chat_enforce_messaging_permission();
 INSERT INTO profiles(id,display_name,username) VALUES('${A}','Alice','alice'); INSERT INTO chat_rooms VALUES('${R}',true,NULL);
 INSERT INTO chat_guest_sessions VALUES('${G}','Guest_1234',NULL,now()+interval '1 day');`);
},120000);
afterAll(() => db.close());
it("adds one real registered join event after authorized presence and membership",async()=>{
 await db.query("INSERT INTO chat_user_presence VALUES($1,$2,NULL,$3,'online',now())",[`u:${A}`,A,R]);
 expect((await db.query("SELECT body,kind,sender_user_id FROM chat_messages")).rows).toEqual([{body:"alice joined the lobby.",kind:"system",sender_user_id:null}]);
 expect((await db.query("SELECT * FROM chat_room_members")).rows).toHaveLength(1);
});
it("remounts, retries and short reconnects do not duplicate the join",async()=>{
 await db.query("UPDATE chat_user_presence SET last_seen_at=now() WHERE user_id=$1",[A]);
 await db.query("DELETE FROM chat_user_presence WHERE user_id=$1",[A]);
 await db.query("INSERT INTO chat_user_presence VALUES($1,$2,NULL,$3,'online',now())",[`u:${A}`,A,R]);
 expect((await db.query("SELECT * FROM chat_messages")).rows).toHaveLength(1);
});
it("logout removes presence, not the profile or messages, and a genuine rejoin creates a new event",async()=>{
 await db.query("SELECT chat_end_presence($1,NULL)",[A]);
 expect((await db.query("SELECT * FROM chat_user_presence")).rows).toHaveLength(0);
 expect((await db.query("SELECT * FROM profiles")).rows).toHaveLength(1);
 await db.query("INSERT INTO chat_user_presence VALUES($1,$2,NULL,$3,'online',now())",[`u:${A}`,A,R]);
 expect((await db.query("SELECT * FROM chat_messages")).rows).toHaveLength(2);
});
it("guests use their actual authorized nickname",async()=>{
 await db.query("INSERT INTO chat_user_presence VALUES($1,NULL,$2,$3,'online',now())",[`g:${G}`,G,R]);
 expect((await db.query("SELECT body FROM chat_messages WHERE body LIKE 'Guest%'")).rows).toEqual([{body:"Guest_1234 joined the lobby."}]);
});
it("rejects forged system events and identity-based RPCs from browser roles",async()=>{
 for(const role of ["anon","authenticated"]){
  await db.exec(`SET ROLE ${role}`);
  await expect(db.query("INSERT INTO chat_messages(kind,body) VALUES('system','Fake joined')")).rejects.toThrow(/permission denied/);
  await expect(db.query("SELECT chat_end_presence($1,NULL)",[A])).rejects.toThrow(/permission denied/);
  await expect(db.query("SELECT * FROM chat_offline_members($1,$2,NULL,'',0)",[R,A])).rejects.toThrow(/permission denied/);
  await db.exec("RESET ROLE");
 }
});
it("normal messages retain messaging permission checks",async()=>{
 await expect(db.query("INSERT INTO chat_messages(kind,sender_user_id) VALUES('text',$1)",[A])).rejects.toThrow("messaging_disabled");
});
it("loads 25 real offline profiles per page and excludes self, bans, online and blocked profiles",async()=>{
 await db.exec(`INSERT INTO profiles(id,display_name,username) SELECT ('00000000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid,'Member '||i,'member_'||i FROM generate_series(1,30) i;
 INSERT INTO chat_user_blocks VALUES('${A}','00000000-0000-4000-8000-000000000029');
 INSERT INTO chat_user_presence VALUES('u:online','00000000-0000-4000-8000-000000000028',NULL,NULL,'online',now());`);
 const first=(await db.query<{user_id:string}>("SELECT * FROM chat_offline_members($1,$2,NULL,'',0)",[R,A])).rows;
 const second=(await db.query<{user_id:string}>("SELECT * FROM chat_offline_members($1,$2,NULL,'',25)",[R,A])).rows;
 expect(first).toHaveLength(25);expect(second).toHaveLength(2);
 expect(new Set([...first,...second].map(row=>row.user_id)).size).toBe(27);
 expect(first.map(row=>row.user_id)).not.toContain(A);
});
it("searches usernames and returns fewer than 25 without fabricated records",async()=>{
 const found=(await db.query("SELECT * FROM chat_offline_members($1,$2,NULL,'member_27',0)",[R,A])).rows;
 expect(found).toHaveLength(1);expect(found[0]).toMatchObject({username:"member_27"});
 await expect(db.query("SELECT * FROM chat_offline_members($1,NULL,NULL,'',0)",[R])).rejects.toThrow("forbidden");
});
