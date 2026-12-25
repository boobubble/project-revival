import { beforeEach, expect, it, vi } from "vitest";
const m=vi.hoisted(()=>({update:vi.fn(),eq:vi.fn(),remove:vi.fn()}));
vi.mock("@tanstack/react-start",()=>({createServerFn:()=>{const b={middleware:()=>b,inputValidator:()=>b,handler:(h:(i:unknown)=>unknown)=>h};return b;}}));
vi.mock("@/integrations/supabase/auth-middleware",()=>({requireSupabaseAuth:{}}));
vi.mock("@/lib/chat/chat.server",()=>({fail:(error:string)=>({ok:false,error}),supabaseAdmin:{from:()=>({update:m.update}),storage:{from:()=>({remove:m.remove})}}}));
import { clearProfileImage } from "@/lib/chat/profile-image.functions";
beforeEach(()=>{vi.clearAllMocks();m.update.mockReturnValue({eq:m.eq});m.eq.mockResolvedValue({error:null});m.remove.mockResolvedValue({error:null});});
it("never removes another member's picture from a client-supplied URL",async()=>{
 await clearProfileImage({context:{userId:"owner"},data:{slot:"avatar",currentPath:"https://example.com/storage/v1/object/public/profile-assets/avatars/victim.png"}} as never);
 expect(m.eq).toHaveBeenCalledWith("id","owner");expect(m.remove).not.toHaveBeenCalled();
});
it("removes only the verified owner's matching avatar path",async()=>{
 await clearProfileImage({context:{userId:"owner"},data:{slot:"avatar",currentPath:"https://example.com/storage/v1/object/public/profile-assets/avatars/owner.png"}} as never);
 expect(m.remove).toHaveBeenCalledWith(["avatars/owner.png"]);
});
