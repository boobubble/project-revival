/** Explicitly authorized installation utility. Never run for tests or on page load. */
import { createClient } from "@supabase/supabase-js";
if (process.env.AI_ROOM_PROVISION_CONFIRMED !== "create-50-disclosed-managed-accounts")
  throw new Error("Explicit provisioning confirmation required");
const url = process.env.SUPABASE_URL,
  key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) throw new Error("Isolated/authorized target credentials required");
const client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
// Service-only provisioning catalog exposes only this fixed AI pool, not human accounts.
const { data, error } = await client.rpc("ai_room_provisioning");
if (error) throw new Error("Prepared contracts are required");
for (const p of data) {
  if (p.memberId) continue;
  const email = `ai-room-${p.id}@members.yaarzo.invalid`;
  // Deterministic unique email supports safe resume; no verification email is sent.
  const created = await client.auth.admin.createUser({
    email,
    password: crypto.randomUUID() + crypto.randomUUID(),
    email_confirm: true,
    ban_duration: "876000h",
    app_metadata: { ai_room_profile: p.id },
    user_metadata: {
      display_name: `${p.name} · AI`,
      username: `ai_${p.id.replaceAll("-", "").slice(-12)}`,
      gender: p.gender,
    },
  });
  let user = created.data.user;
  if (created.error) {
    // Search bounded pages only when this exact reserved email already exists; never print account data.
    if (!/already|exists|registered/i.test(created.error.message))
      throw new Error("Managed account provisioning failed");
    for (let page = 1; page <= 100 && !user; page++) {
      const list = await client.auth.admin.listUsers({ page, perPage: 100 });
      if (list.error) throw new Error("Provisioning resume failed");
      user = list.data.users.find((u) => u.email === email) ?? null;
      if (list.data.users.length < 100) break;
    }
  }
  if (!user || user.app_metadata.ai_room_profile !== p.id)
    throw new Error("Managed identity mismatch");
  const profile = await client
    .from("profiles")
    .update({
      display_name: `${p.name} · AI`,
      gender: p.gender,
      bio: `${p.bio} AI-operated account.`,
      avatar_url: null,
    })
    .eq("id", user.id);
  if (profile.error) throw new Error("Managed profile completion failed");
  const bound = await client.rpc("ai_room_bind", { _id: p.id, _member: user.id });
  if (bound.error) throw new Error("Managed account binding failed");
  console.log(`Bound disclosed AI pool entry ${p.id}`);
}
console.log("Provisioning finished; system remains disabled.");
