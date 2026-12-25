// @vitest-environment node
import { PGlite } from "@electric-sql/pglite";
import { readFileSync, readdirSync } from "node:fs";
import { afterAll, beforeAll, expect, it } from "vitest";
let db: PGlite;
const A="11111111-1111-4111-8111-111111111111",B="22222222-2222-4222-8222-222222222222",G="33333333-3333-4333-8333-333333333333",ADMIN="44444444-4444-4444-8444-444444444444",R="55555555-5555-4555-8555-555555555555";
const sql=readFileSync("src/lib/system/installation-package/0002_functions.sql","utf8");
function definition(name:string) {
 const start=sql.indexOf(`CREATE OR REPLACE FUNCTION ${name}(`);
 if(start<0)throw Error(name);
 const end=sql.indexOf("$function$\n;",sql.indexOf("AS $function$",start));
 return sql.slice(start,end+"$function$\n;".length);
}
beforeAll(async()=>{
 db=new PGlite();
 await db.exec("CREATE ROLE anon;CREATE ROLE authenticated;CREATE ROLE service_role BYPASSRLS;CREATE SCHEMA extensions;CREATE SCHEMA auth;CREATE TABLE auth.users(id uuid PRIMARY KEY);");
 await db.exec(readFileSync("src/lib/system/installation-package/0001_tables.sql","utf8"));
 for(const name of ["chat_private.settings","chat_private.has_role","chat_private.room_role","chat_private.mod_rank","public.chat_moderate","public.chat_message_before_update"])await db.exec(definition(name));
 await db.exec(`REVOKE ALL ON FUNCTION chat_moderate(uuid,chat_mod_action,uuid,uuid,uuid,uuid,text,interval) FROM PUBLIC,anon,authenticated;GRANT EXECUTE ON FUNCTION chat_moderate(uuid,chat_mod_action,uuid,uuid,uuid,uuid,text,interval) TO service_role;
 CREATE TRIGGER before_message_update BEFORE UPDATE ON chat_messages FOR EACH ROW EXECUTE FUNCTION chat_message_before_update();
 INSERT INTO user_roles(user_id,role) VALUES('${ADMIN}','admin');`);
 for(const f of readdirSync("supabase/migrations").sort()){
  const migration=readFileSync(`supabase/migrations/${f}`,"utf8");
  if(migration.includes("-- yaarzo-disable-self-message-deletion"))await db.exec(migration);
 }
 for(const [id,user,guest,room,conversation,reply] of [
  [A,A,null,R,null,null],[B,B,null,null,R,A],[G,null,G,R,null,A]
 ])await db.query("INSERT INTO chat_messages(id,sender_user_id,sender_guest_id,sender_name,room_id,conversation_id,reply_to_id,body,client_message_id) VALUES($1,$2,$3,'Retained',$4,$5,$6,'Keep history',gen_random_uuid())",[id,user,guest,room,conversation,reply]);
},120000);
afterAll(()=>db.close());
it.each(["anon","authenticated"])("rejects %s direct delete, soft-delete, body removal and identity-forged RPC",async role=>{
 await db.exec(`SET ROLE ${role}`);
 try {
  for(const statement of ["DELETE FROM chat_messages WHERE id=$1","UPDATE chat_messages SET deleted_at=now() WHERE id=$1","UPDATE chat_messages SET body=NULL WHERE id=$1","SELECT chat_delete_message($1,NULL,$1)","SELECT chat_moderate($1,'delete_message',NULL,NULL,NULL,$1,NULL,NULL)"])
   await expect(db.query(statement,[A])).rejects.toThrow(/permission denied/);
 }finally{await db.exec("RESET ROLE");}
 expect((await db.query("SELECT body,deleted_at FROM chat_messages")).rows).toEqual(Array(3).fill({body:"Keep history",deleted_at:null}));
});
it("rejects regular and guest deletion through the privileged RPC, even with a forged admin sender",async()=>{
 await db.exec("SET ROLE service_role");
 try {
  for(const [user,guest,message] of [[A,null,A],[B,null,B],[null,G,G],[ADMIN,null,A]])
   await expect(db.query("SELECT chat_delete_message($1,$2,$3)",[user,guest,message])).rejects.toThrow("message_deletion_disabled");
  await expect(db.query("SELECT chat_moderate($1,'delete_message',NULL,NULL,NULL,$2,NULL,NULL)",[A,A])).rejects.toThrow("forbidden");
 }finally{await db.exec("RESET ROLE");}
 expect((await db.query("SELECT body,deleted_at,reply_to_id FROM chat_messages WHERE id=$1",[G])).rows).toEqual([{body:"Keep history",deleted_at:null,reply_to_id:A}]);
});
it("preserves the existing checked administrator moderation and audit",async()=>{
 await db.exec("SET ROLE service_role");
 try {await db.query("SELECT chat_moderate($1,'delete_message',NULL,NULL,NULL,$2,'Authorized moderation',NULL)",[ADMIN,B]);}
 finally{await db.exec("RESET ROLE");}
 expect((await db.query("SELECT body,deleted_by,deleted_at IS NOT NULL AS removed FROM chat_messages WHERE id=$1",[B])).rows).toEqual([{body:null,deleted_by:ADMIN,removed:true}]);
 expect((await db.query("SELECT actor_user_id,action FROM chat_moderation_actions")).rows).toEqual([{actor_user_id:ADMIN,action:"delete_message"}]);
 expect((await db.query("SELECT body FROM chat_messages WHERE id IN ($1,$2)",[A,G])).rows).toEqual([{body:"Keep history"},{body:"Keep history"}]);
});
