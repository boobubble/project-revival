import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { useDmReturnContext, type DmReturnContext } from "@/hooks/use-dm-return-context";
afterEach(cleanup);
const lobby: DmReturnContext = {active:"Chatrooms",target:{roomId:"same-lobby",conversationId:null,title:"Lobby"},membersOpen:false,membersDesktop:false};
const dm: DmReturnContext = {...lobby,active:"Direct Messages",target:{roomId:null,conversationId:"saved-dm",title:"Bob"}};
it.each([false,true])("restores the exact lobby and member-list context (roster open: %s)", (open) => {
 const origin={...lobby,membersOpen:open,membersDesktop:open};
 const hook=renderHook(({context,revision})=>useDmReturnContext(context,revision),{initialProps:{context:origin,revision:1}});
 act(()=>hook.rerender({context:dm,revision:1}));
 expect(hook.result.current()).toEqual(origin);
 act(()=>hook.rerender({context:{...dm,target:{...dm.target!,conversationId:"other-dm"}},revision:1}));
 expect(hook.result.current()).toEqual(origin);
 act(()=>hook.rerender({context:origin,revision:1}));
 act(()=>hook.rerender({context:dm,revision:1}));
 expect(hook.result.current()).toEqual(origin);
});
it("retains a user-list screen without replacing it with the homepage",()=>{
 const origin={...lobby,active:"People"};
 const hook=renderHook(({context})=>useDmReturnContext(context,1),{initialProps:{context:origin}});
 act(()=>hook.rerender({context:dm}));expect(hook.result.current()).toEqual(origin);
});
it("does not restore a previous account context or invent a DM origin",()=>{
 const hook=renderHook(({context,revision})=>useDmReturnContext(context,revision),{initialProps:{context:lobby,revision:1}});
 act(()=>hook.rerender({context:dm,revision:2}));expect(hook.result.current()).toBeNull();
});
