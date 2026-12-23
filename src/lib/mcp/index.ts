import { auth, defineMcp } from "@lovable.dev/mcp-js";
import connectionStatus from "./tools/connection-status";
import sitePlans from "./tools/site-plans";
import approvedResearch from "./tools/approved-research";
import saveEvidence from "./tools/save-evidence";
import submitContent from "./tools/submit-content";
import cmsHandoff from "./tools/cms-handoff";
import cmsStatus from "./tools/cms-status";
import requestPublishing from "./tools/request-publishing";
import keywordBank, { submitKeywordResearch } from "./tools/keyword-research";
const projectRef = import.meta.env["VITE_SUPABASE_PROJECT_ID"] ?? "project-ref-unset";
export default defineMcp({
  name: "yaarzo-chat-play-connect",
  title: "Yaarzo Chat Play Connect",
  version: "1.0.0",
  instructions:
    "Administrator-only SEO Department tools for seven specialists. Read Site Plans and exact-version approved research; append evidence, submit content revisions, and hand verified content to the existing CMS as drafts. request_publishing only records an eligibility request: the human administrator must separately approve and publish the exact CMS revision. Never infer measured metrics, connection status, approval or publication from generated text. No automatic research, execution or publication.",
  auth: auth.oauth.issuer({
    issuer: `https://${projectRef}.supabase.co/auth/v1`,
    acceptedAudiences: "authenticated",
    requireOAuthClientClaim: true,
  }),
  tools: [
    keywordBank,
    submitKeywordResearch,
    connectionStatus,
    sitePlans,
    approvedResearch,
    saveEvidence,
    submitContent,
    cmsHandoff,
    cmsStatus,
    requestPublishing,
  ],
});
