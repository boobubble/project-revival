# Yaarzo ChatGPT Skills Pack

This pack adapts selected skills from the uploaded Claude Skills archives into ChatGPT-ready operating instructions for Yaarzo.

## Included
1. SEO & AEO
2. Content Writing
3. Code Review
4. Security Audit
5. QA & Testing
6. Product Management
7. Product Analytics

## How to use in ChatGPT
- Upload this ZIP (or the individual `SKILL.md` files) to a ChatGPT Project as project knowledge, where file uploads are supported.
- In a conversation, invoke a skill by name, e.g. "Use Yaarzo SEO & AEO skill to audit these routes."
- For ongoing work, include the README and relevant skill files in the Project's instructions/knowledge.
- These are reusable instruction packs, not native one-click-installed ChatGPT skills or automatically running agents.

## Yaarzo architecture assumptions
The instructions are aligned to Yaarzo's current known architecture: TanStack Start, React 19, Vite, Supabase and Yaarzo's native Supabase-backed chat with a WebSocket service. Grupo PHP is excluded. Verify the current repository and environment before making technical changes.

## Safety and scope
Review-only unless implementation is explicitly authorized. No production database, SQL/RLS, Storage, secrets, DNS or deployment changes without separate approval. Payment/billing, radio playback controls and production backup hosting remain out of scope unless explicitly reauthorized.

## Important
This is an adaptation, not a verbatim copy of the source archive. External tool-specific steps (for example, Claude Code commands, third-party analytics APIs or scripts) are not assumed to exist in ChatGPT.
