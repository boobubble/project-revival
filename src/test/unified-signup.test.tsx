import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
const m=vi.hoisted(()=>({create:vi.fn(),check:vi.fn(),verify:vi.fn()}));
vi.mock("@tanstack/react-start",()=>({useServerFn:(fn:unknown)=>fn}));
vi.mock("@/lib/auth/passwordless.functions",()=>({createPasswordlessAccount:m.create}));
vi.mock("@/lib/auth/identity.functions",()=>({checkUsername:m.check}));
vi.mock("@/integrations/supabase/client",()=>({supabase:{auth:{verifyOtp:m.verify}}}));
import { RegistrationForm } from "@/components/chat/registration-form";
beforeEach(()=>{vi.clearAllMocks();m.check.mockResolvedValue({available:true});m.create.mockResolvedValue({ok:true,message:"Check your email to verify."});m.verify.mockResolvedValue({data:{session:{user:{id:"verified"}}},error:null});});
afterEach(cleanup);
it("has one signup action and only the requested initial fields",()=>{
 render(<RegistrationForm/>);
 expect(screen.getAllByRole("button",{name:"Create Account"})).toHaveLength(1);
 for(const name of ["Username","Email Address","Gender (optional)","Profile Picture (optional)"]) expect(screen.getByLabelText(name)).toBeVisible();
 expect(screen.queryByLabelText(/Password|Display Name/i)).toBeNull();
 expect(screen.queryByText(/Continue with Email|Continue with Username/)).toBeNull();
 expect(screen.getByLabelText("Default avatar")).toBeVisible();
});
it.each(["JD","x".repeat(40)])("submits valid boundary %s using the same form",async(name)=>{
 render(<RegistrationForm/>);fireEvent.change(screen.getByLabelText("Username"),{target:{value:name}});fireEvent.change(screen.getByLabelText("Email Address"),{target:{value:"real@example.com"}});fireEvent.click(screen.getByRole("button",{name:"Create Account"}));
 await waitFor(()=>expect(m.create).toHaveBeenCalledOnce());expect(m.create.mock.calls[0]?.[0].data.get("username")).toBe(name.toLowerCase());
 expect(screen.getByLabelText("Email verification code (if provided)")).toBeVisible();
});
it.each(["J","x".repeat(41)])("rejects boundary %s before signup",async(name)=>{
 render(<RegistrationForm/>);fireEvent.change(screen.getByLabelText("Username"),{target:{value:name}});fireEvent.change(screen.getByLabelText("Email Address"),{target:{value:"real@example.com"}});fireEvent.click(screen.getByRole("button",{name:"Create Account"}));
 expect(m.create).not.toHaveBeenCalled();expect(screen.getByRole("status")).toHaveTextContent(name.length===1?"at least 2":"no more than 40");
});
it("rejects a case-insensitive duplicate with clear inline feedback",async()=>{
 m.check.mockResolvedValue({available:false});render(<RegistrationForm/>);fireEvent.change(screen.getByLabelText("Username"),{target:{value:"Taken"}});fireEvent.change(screen.getByLabelText("Email Address"),{target:{value:"real@example.com"}});fireEvent.click(screen.getByRole("button",{name:"Create Account"}));
 expect(await screen.findByText("This username is unavailable. Choose another.")).toBeVisible();expect(m.create).not.toHaveBeenCalled();
});
it("verifies a provider code in the same signup flow",async()=>{
 render(<RegistrationForm/>);fireEvent.change(screen.getByLabelText("Username"),{target:{value:"JD"}});fireEvent.change(screen.getByLabelText("Email Address"),{target:{value:"real@example.com"}});fireEvent.click(screen.getByRole("button",{name:"Create Account"}));
 fireEvent.change(await screen.findByLabelText("Email verification code (if provided)"),{target:{value:"123456"}});fireEvent.click(screen.getByRole("button",{name:"Verify email"}));
 expect(await screen.findByText("Email verified. Your account is ready.")).toBeVisible();expect(m.verify).toHaveBeenCalledWith({email:"real@example.com",token:"123456",type:"email"});
});
