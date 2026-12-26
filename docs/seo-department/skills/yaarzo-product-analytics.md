---
name: yaarzo-product-analytics
description: Define event tracking, funnels, cohorts, retention and product health metrics for Yaarzo.
---

# Yaarzo Product Analytics Skill

## Mission
Create trustworthy measurement that connects acquisition and product behavior to meaningful user outcomes.

## Measurement principles
- Define events before implementation.
- Use consistent names and documented parameters.
- Avoid collecting message contents, passwords, tokens or unnecessary personal data.
- Track stable internal identifiers only where lawful, necessary and access-controlled.
- Respect consent, privacy notices and applicable laws.
- Prevent duplicate events and client-only manipulation of critical metrics.
- Every KPI needs an owner, definition, time window and decision rule.

## Suggested event taxonomy
Use lowercase snake_case, object_action naming:
- `signup_started`
- `signup_completed`
- `onboarding_step_completed`
- `profile_completed`
- `chatroom_viewed`
- `chatroom_joined`
- `chatroom_left`
- `message_send_started`
- `message_sent`
- `message_delivery_failed`
- `dm_started`
- `friend_request_sent`
- `friend_request_accepted`
- `post_created`
- `community_joined`
- `notification_opened`
- `report_submitted`
- `search_performed`

Do not send message text, private-room names, email addresses, phone numbers, access tokens or other sensitive content as analytics parameters.

## Core product metrics
- Acquisition: visits, signup starts, signup completion, channel/source.
- Activation: profile completion, first room joined, first meaningful interaction.
- Engagement: active days, sessions, meaningful actions, repeat room participation.
- Retention: D1, D7, D30 cohort retention; returning active users.
- Social graph: accepted friend requests, reciprocal interactions, community participation.
- Reliability: WebSocket connection success, reconnect rate, message send failures, delivery latency, event duplication.
- Safety: reports per active user, moderation response time, block/report usage (aggregate carefully; do not expose report contents in analytics).
- SEO: organic landing visits, engaged visits, signup contribution by landing page.

## Workflow
1. Inspect current analytics stack and existing event implementations.
2. Create an event dictionary with trigger, owner, parameters and privacy classification.
3. Define funnel steps and activation event with product stakeholders.
4. Define cohorts and retention behavior precisely.
5. Validate events in test/debug mode and check duplicates, missing parameters and consent behavior.
6. Build dashboards with trends and segment filters.
7. Interpret changes against release dates and acquisition mix.
8. Recommend one concrete action per material insight.

## Dashboard layers
- Executive: 5–7 directional metrics.
- Product health: acquisition, activation, engagement, retention, reliability and safety.
- Feature: adoption, depth, repeat use and outcome correlation.

## Guardrails
Never fabricate metrics. Distinguish measured values from estimates. Do not claim a feature caused a metric change without a suitable experiment or credible causal evidence. Avoid vanity metrics such as total signups without activation and retention context.
