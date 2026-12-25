import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
const mock = vi.hoisted(() => ({ offline: vi.fn() }));
vi.mock("@tanstack/react-start", async (original) => ({ ...await original<typeof import("@tanstack/react-start")>(), useServerFn: (fn: unknown) => fn }));
vi.mock("@/components/chat/chat-context",()=>({useChat:()=>({me:{kind:"user",id:"self",name:"Me"},target:{roomId:"lobby"},presence:[{key:"u:online",userId:"online",name:"Online member",isGuest:false,status:"online",avatarUrl:null,gender:null}]})}));
vi.mock("@/components/social/member-xp",()=>({MemberXp:()=>null,useMemberXp:()=>({data:{}})}));
vi.mock("@/components/chat/chat-tools",()=>({MessageActions:()=>null,ProfileSettings:()=>null}));
vi.mock("@/lib/chat/chat.functions",()=>({listOfflineChatMembers:mock.offline,discardChatAttachment:vi.fn(),getChatAttachmentAvailability:vi.fn(),uploadChatAttachment:vi.fn()}));
vi.mock("@/components/chat/chat-theme-context",()=>({useChatTheme:()=>({theme:"boobubble_default_chat"})}));
vi.mock("@/components/chat/social-login-buttons",()=>({SocialLoginButtons:()=>null}));
vi.mock("@/lib/auth/identity.functions",()=>({checkUsername:vi.fn(),signInUsername:vi.fn()}));
import { MembersList } from "@/components/chat/chat-parts";
const rows=Array.from({length:25},(_,i)=>({key:`u:member-${i}`,userId:`member-${i}`,name:`Offline member ${i}`,isGuest:false,status:"offline",avatarUrl:null,gender:null}));
beforeEach(()=>{mock.offline.mockImplementation(async({data}:{data:{search:string;offset:number}})=>({ok:true,data:data.offset?[]:rows.filter(row=>row.name.toLowerCase().includes(data.search.toLowerCase()))}));});
afterEach(()=>{cleanup();vi.clearAllMocks();});
it("shows 25 supplied offline members and allows opening their existing DM path",async()=>{
 const open=vi.fn();render(<MembersList onOpenDm={open}/>);
 await screen.findByRole("heading",{name:"OFFLINE (25)"});
 expect(screen.getByRole("heading",{name:"ONLINE (1)"})).toBeInTheDocument();
 fireEvent.click(screen.getByRole("button",{name:"Message Offline member 7"}));
 expect(open).toHaveBeenCalledWith("member-7","Offline member 7");
 fireEvent.click(screen.getByRole("button",{name:"Load more offline members"}));
 await waitFor(()=>expect(mock.offline).toHaveBeenLastCalledWith({data:{roomId:"lobby",search:"",offset:25}}));
});
it("searches online and offline sections without mixing identities",async()=>{
 render(<MembersList onOpenDm={vi.fn()}/>);await screen.findByRole("heading",{name:"OFFLINE (25)"});
 fireEvent.change(screen.getByRole("textbox",{name:"Search room members"}),{target:{value:"Offline member 7"}});
 await screen.findByRole("heading",{name:"OFFLINE (1)"});
 expect(screen.queryByText("Online member",{exact:true})).toBeNull();
 expect(screen.getByText("Offline member 7",{exact:true})).toBeInTheDocument();
});
it("filters stale online duplicates and the current account from offline results",async()=>{
 mock.offline.mockResolvedValue({ok:true,data:[...rows,{...rows[0],key:"u:online",userId:"online"},{...rows[0],key:"u:self",userId:"self"}]});
 render(<MembersList onOpenDm={vi.fn()}/>);await screen.findByRole("heading",{name:"OFFLINE (25)"});
 expect(screen.getAllByText("Offline member 0",{exact:true})).toHaveLength(1);
});
