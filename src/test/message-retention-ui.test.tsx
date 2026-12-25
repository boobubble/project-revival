import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import type { ChatMe, ChatMessage } from "@/lib/chat/chat.functions";
const mock=vi.hoisted(()=>({me:{kind:"none"} as ChatMe,moderate:false,reply:vi.fn(),react:vi.fn()}));
vi.mock("@tanstack/react-start",async original=>({...await original<typeof import("@tanstack/react-start")>(),useServerFn:(fn:unknown)=>fn}));
vi.mock("@/components/chat/chat-context",()=>({useChat:()=>({me:mock.me,target:{roomId:"lobby"},canModerate:mock.moderate,setReply:mock.reply,toggleReaction:mock.react,refreshMessages:vi.fn(),refreshChatData:vi.fn(),setError:vi.fn()})}));
vi.mock("@/components/chat/auth-state",()=>({useChatAuthState:()=>({revision:1})}));
vi.mock("@/lib/auth/identity.functions",()=>({checkOwnUsername:vi.fn()}));
vi.mock("@/components/notifications/notification-settings",()=>({NotificationSettings:()=>null}));
import { MessageActions } from "@/components/chat/chat-tools";
afterEach(()=>{cleanup();mock.moderate=false;vi.clearAllMocks();});
const message:ChatMessage={id:"retained",seq:1,senderUserId:"alice",senderGuestId:null,senderName:"Alice",senderAvatarUrl:null,body:"Retained reply",kind:"text",replyToId:"original",createdAt:"2026-12-25T10:00:00Z",editedAt:null,deletedAt:null,clientMessageId:"retained",reactions:[]};
it.each(["user","guest"] as const)("keeps Reply and Edit but exposes no self-delete for %s",async kind=>{
 mock.me=kind==="user"?{kind,id:"alice",name:"Alice"}:{kind,id:"guest",name:"Alice"};
 const row={...message,senderUserId:kind==="user"?"alice":null,senderGuestId:kind==="guest"?"guest":null};
 render(<MessageActions message={row}/>);
 fireEvent.keyDown(screen.getByRole("button",{name:"Actions for message from Alice"}),{key:"Enter"});
 await screen.findByRole("menuitem",{name:"Reply"});
 expect(screen.getByRole("menuitem",{name:"Edit message"})).toBeInTheDocument();
 expect(screen.queryByRole("menuitem",{name:"Delete message"})).toBeNull();
 if(kind==="user"){
  fireEvent.click(screen.getByRole("menuitem",{name:"React ❤️"}));expect(mock.react).toHaveBeenCalledWith("retained","❤️");
 }else{
  fireEvent.click(screen.getByRole("menuitem",{name:"Reply"}));expect(mock.reply).toHaveBeenCalledWith(row);
 }
});
it("retains reporting and existing moderation controls, without granting them to members",async()=>{
 mock.me={kind:"user",id:"bob",name:"Bob"};
 const view=render(<MessageActions message={message}/>);
 fireEvent.keyDown(screen.getByRole("button"),{key:"Enter"});
 await screen.findByRole("menuitem",{name:"Report message"});
 expect(screen.queryByRole("menuitem",{name:"Moderate"})).toBeNull();
 fireEvent.keyDown(screen.getByRole("menu"),{key:"Escape"});
 mock.moderate=true;view.rerender(<MessageActions message={message}/>);
 fireEvent.keyDown(screen.getByRole("button",{name:"Actions for message from Alice"}),{key:"Enter"});
 expect(await screen.findByRole("menuitem",{name:"Moderate"})).toBeInTheDocument();
 expect(screen.queryByRole("menuitem",{name:"Delete message"})).toBeNull();
});
