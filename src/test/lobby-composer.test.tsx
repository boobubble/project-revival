import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
const mock=vi.hoisted(()=>({send:vi.fn()}));
vi.mock("@tanstack/react-start", async (original) => ({ ...await original<typeof import("@tanstack/react-start")>(), useServerFn: (fn: unknown) => fn }));
vi.mock("@/components/chat/chat-context",()=>({useChat:()=>({me:{kind:"guest",id:"guest",name:"Guest"},target:{roomId:"lobby",title:"Lobby"},sendMessage:mock.send,notifyTyping:vi.fn(),canSend:true})}));
vi.mock("@/components/chat/chat-tools",()=>({MessageActions:()=>null,ProfileSettings:()=>null}));
vi.mock("@/components/social/member-xp",()=>({MemberXp:()=>null,useMemberXp:()=>({data:{}})}));
vi.mock("@/lib/chat/chat.functions",()=>({listOfflineChatMembers:vi.fn(),discardChatAttachment:vi.fn(),getChatAttachmentAvailability:vi.fn(),uploadChatAttachment:vi.fn()}));
vi.mock("@/components/chat/chat-theme-context",()=>({useChatTheme:()=>({theme:"boobubble_default_chat"})}));
vi.mock("@/components/chat/social-login-buttons",()=>({SocialLoginButtons:()=>null}));
vi.mock("@/lib/auth/identity.functions",()=>({checkUsername:vi.fn(),signInUsername:vi.fn()}));
import { ChatComposer } from "@/components/chat/chat-parts";
afterEach(()=>{cleanup();vi.clearAllMocks();});
it("keeps text visible during acceptance and prevents repeated Enter/button sends",async()=>{
 let finish:((value:boolean)=>void)|undefined;mock.send.mockImplementation(()=>new Promise(resolve=>{finish=resolve;}));
 render(<ChatComposer/>);const input=screen.getByRole("textbox",{name:"Message"});
 fireEvent.change(input,{target:{value:"Own message"}});fireEvent.keyDown(input,{key:"Enter"});
 expect(input).toHaveValue("Own message");expect(screen.getByRole("button",{name:"Send message"})).toBeDisabled();
 fireEvent.keyDown(input,{key:"Enter"});expect(mock.send).toHaveBeenCalledTimes(1);
 await act(async()=>finish?.(true));expect(input).toHaveValue("");
});
it("does not erase newer text typed while a previous message is accepted",async()=>{
 let finish:((value:boolean)=>void)|undefined;mock.send.mockImplementation(()=>new Promise(resolve=>{finish=resolve;}));
 render(<ChatComposer/>);const input=screen.getByRole("textbox",{name:"Message"});
 fireEvent.change(input,{target:{value:"First"}});fireEvent.click(screen.getByRole("button",{name:"Send message"}));
 fireEvent.change(input,{target:{value:"Next draft"}});await act(async()=>finish?.(true));expect(input).toHaveValue("Next draft");
});
it("retains drafts rejected before the chat timeline can own the retry",async()=>{
 mock.send.mockResolvedValue(false);render(<ChatComposer/>);const input=screen.getByRole("textbox",{name:"Message"});
 fireEvent.change(input,{target:{value:"Keep draft"}});fireEvent.click(screen.getByRole("button",{name:"Send message"}));
 await waitFor(()=>expect(screen.getByRole("button",{name:"Send message"})).toBeEnabled());expect(input).toHaveValue("Keep draft");
});
