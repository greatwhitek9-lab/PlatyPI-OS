# Deployments and Data

> **FOR AUTHORIZED USE ONLY.** Installation, radio access, and system-level features must be used only on equipment and environments you own or are authorized to administer.

This page covers release handling, local state, permissions, and backups. For the initial launch path, see [Getting Started](https://github.com/greatwhitek9-lab/PlatyPI-OS/wiki/Getting-Started).

## Release and installation guidance

Use the official [PlatyPI-OS Releases](https://github.com/greatwhitek9-lab/PlatyPI-OS/releases) page and read the notes for the exact version you plan to use. The project currently documents Raspberry Pi images and kits, an Android APK, and desktop or portable launchers; which items are published may vary.

Before installing:

- Confirm the asset is from the project's official release page.
- Read the asset's platform-specific instructions and any published checksums or signatures.
- Back up important data.
- For disk images, verify the destination device carefully: writing an image erases its target media.
- Do not bypass an operating-system warning unless you have independently verified the artifact and understand the warning.

The in-app **Device & OS → Control Center** includes release verification and diagnostic functions. Its result supplements—rather than replaces—checking the publisher and release information.

## Local-first behavior and optional services

PlatyPiOS stores workspace information locally so many learning and personalization features can be used without a cloud connection. Depending on the feature, local data may include companion progress, preferences, checklist progress, and workspace snapshots.

Some features may use:

- **Network access** for public-record lookups, remote data feeds, optional AI services, or synchronization.
- **Device access** for supported USB, radio, or serial hardware.
- **Location access** to center location-aware views.
- **Filesystem writes** for exports, snapshots, or local updates.
- **Script execution** or **external tool launches** for optional host integrations.

Review the permission description in **System Control Center** or the tools/accessibility dialog. Allow only the specific capability required for the task, and disable it afterward if it is no longer needed.

## Backups and synchronization

Use the in-app snapshot export to create a local JSON backup (the documented filename is `platypi_usb_snapshot.json`). Store the backup in a protected location: it may contain personal preferences, progress, notes, or other workspace data.

Before restoring a snapshot:

1. Export a fresh backup of the current workspace.
2. Confirm the source and intended destination.
3. Import only a file you trust and expect.
4. Review the resulting workspace and keep the backup until you know the import succeeded.

Optional sync features may use an operator sync code. Treat it as a credential: share it only through the intended, trusted workflow and revoke or replace it if exposed. Cloud sync is optional; do not assume that locally stored data is encrypted or backed up remotely.

## Captures, credentials, and reports

Capture files and analysis exports can contain device identifiers, network details, timestamps, location clues, or personal data. Apply your organization's retention and access rules. Share the minimum necessary material, redact where practical, and delete temporary exports when permitted.

API tokens, cloud keys, and integration credentials must be stored as secrets. Do not put credentials in screenshots, exported reports, source control, or public support requests. If a key is exposed, revoke it with the provider and create a replacement.

## Developer setup

From a reviewed checkout, the project documents:

```bash
npm install
npm run dev
```

Optional cloud AI configuration is described in `.env.example`; secrets must remain server-side and out of version control. To check a local source change, use `npm run lint` and `npm run build`. The build can generate distributable release outputs, so review the repository's build instructions before running it in a publishing workflow.

## Updates and support diagnostics

Prefer the release and update path offered by the version you installed. Read release notes before updating, keep a backup, and verify the resulting version in Control Center. Diagnostic exports may include environment details; inspect and sanitize them before sharing outside your trusted support channel.

## Token billing, privacy, and compliance data rules

- **PCI-DSS v4.0 & GLBA Data Minimization:** Never enter raw 13–19 digit payment card PANs, CVVs, or raw bank routing/account numbers into Urban Poacher Token Store or Cash-Out forms. The client and server strictly reject raw card/bank numbers and accept only tokenized payout aliases, PayPal emails, or `@venmo` handles.
- **Receipt Integrity:** Token purchases, Big Brain bills, hardware orders, and redemptions record SHA-256 hash-chained receipt references for tamper-evident audit verification.
- **Tax & AML Thresholds:** Holder USD cash-outs are limited to `$1.00` minimum and `$500.00` per single transaction, subject to OFAC/BSA/AML screening and IRS Form W-9 / 1099-K or 1099-MISC notices at `$600.00+` per calendar year. Free monthly AI compute tokens are non-redeemable (`$0.00` cash value).
- **Pre-Boot Display Config:** On Raspberry Pi 4/5 standalone builds, `/boot/firmware/platypi_os/touch2.conf` lives on the FAT32 `bootfs` partition so you can edit `PANEL_SIZE`, `DISPLAY_SCALE`, and `ROTATION` from any computer before first boot.
