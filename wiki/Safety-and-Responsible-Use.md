# Safety and Responsible Use

> # FOR AUTHORIZED USE ONLY
>
> PlatyPiOS is for your own systems, approved training environments, and explicitly authorized defensive work. Obtain permission **before** interacting with a third-party system, network, device, account, or radio environment. Keep activity within the written scope. Stop if authorization is unclear or withdrawn.

This boundary applies to every feature and deployment—browser, desktop, mobile, USB, and Raspberry Pi alike. A tool being available does not grant permission to use it. This page is practical guidance, not legal advice.

## Define the scope first

Before beginning any assessment, establish:

- **Who authorized it:** the system owner or a person with authority to grant permission.
- **What is in scope:** exact assets, test environment, allowed methods, and excluded systems.
- **When it is allowed:** approved time window and stop conditions.
- **How to handle data:** collection limits, storage, sharing, and deletion requirements.
- **Who to contact:** an escalation point if the activity causes unexpected impact.

Keep written authorization available and follow the stricter of the authorization, organization policy, and applicable law.

## Prefer low-impact, defensive use

- Use Akademia's tutorials and isolated practice environments to learn.
- Review data that you own or have explicit permission to handle.
- Prefer passive observation and read-only review when they answer the question.
- Start with the minimum permissions and hardware access needed.
- Review commands, generated code, and exports before running or sharing them.
- Avoid collecting sensitive content that is not necessary to the task.
- Stop promptly if you see unexpected impact, out-of-scope assets, or personal data.

Do not use the project to disrupt connectivity, access accounts or systems without permission, evade monitoring, collect credentials, or interfere with safety-critical services. Do not treat an AI-generated script, scan result, or automated classification as approval or proof.

## Permissions and device handling

PlatyPiOS distinguishes network access, device access, location access, filesystem writes, script execution, and external tool launches. Permission prompts are a boundary, not a substitute for authorization.

Grant only the access required for the current task. Use a dedicated test device or isolated lab where possible. A radio receiver may still collect identifiers or information about nearby users; limit collection, avoid unnecessary retention, and comply with local radio and privacy rules.

## Privacy and data stewardship

Treat capture files, logs, location data, domain notes, sync codes, API keys, and diagnostic bundles as potentially sensitive. Protect them with appropriate access controls, avoid public uploads, and follow retention requirements. Review any data before sharing it with an AI service or third party.

Local-first does not automatically mean encrypted, anonymous, or risk-free. A device compromise, browser profile access, insecure backup, or exposed credential can reveal local data. Keep the host and dependencies updated and use a protected device account.

## If something goes wrong

1. Stop the activity using the app's stop control or disconnect the affected test equipment.
2. Do not repeat the action to see whether it happens again.
3. Notify the system owner or exercise lead using the agreed contact path.
4. Preserve only the evidence needed for an authorized incident review.
5. Record what happened, when, the affected scope, and actions taken.
6. Revoke any exposed credentials and follow the organization's response process.

## Reporting issues with PlatyPiOS

For a project bug, include the app version, platform, expected behavior, and a concise reproduction using non-sensitive test data. Remove credentials, private captures, personal information, and third-party target details before opening an issue. Use the repository's current security reporting guidance for suspected vulnerabilities rather than posting exploit details publicly.
