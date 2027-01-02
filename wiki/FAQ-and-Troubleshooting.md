# FAQ and Troubleshooting

> **FOR AUTHORIZED USE ONLY.** Troubleshoot only devices and environments you own or are explicitly authorized to use.

## Does PlatyPiOS require an internet connection?

Many workspace and training features are local-first and can be used offline. Network lookups, feeds, optional cloud AI, sync, and some release or update functions need connectivity. Hardware and host integrations also depend on local setup.

## Why is a hardware view empty?

Confirm that the feature is supported by your current platform, the device is connected with a data-capable cable, the necessary driver is installed, and you granted device access. Some browser hardware APIs require a supported browser and a secure context such as HTTPS or localhost. Check **Tools & CLI → Drivers** and the current release documentation. Do not install drivers from untrusted sources.

## Why does the radar or live view show no data?

Live views need an available data source, permission, and sometimes an unobstructed location or compatible receiver. Indoors or without supported equipment, a view may legitimately be empty. Do not interpret an empty display as evidence that an environment is safe.

## Why can't I see a feature from the wiki?

The interface and downloadable packages can differ by version and platform. Check the installed version, release notes, and **Device & OS → User Guide**. A feature may require optional hardware or a host service, or may have changed since this documentation was written.

## Where is my progress saved?

Many preferences and progress items are stored locally in the browser or application profile. Clearing site data, switching browser profiles, uninstalling, or changing devices can make local state unavailable. Export a snapshot before doing any of those things.

## How do I move to another device?

Export a workspace snapshot, protect the file as sensitive data, then import it on the destination using the in-app snapshot controls. Back up the destination before importing. If using optional sync, protect the sync code like a credential.

## Is cloud AI required?

No. Cloud AI is optional and requires configuration. Some related workflows may provide local or deterministic fallback behavior, but output can differ. Do not send sensitive or third-party data to an AI service unless policy and authorization permit it.

## Why does a download or launcher trigger an operating-system warning?

Do not dismiss the warning automatically. Confirm that the file came from the official release, compare published checksum or signature information, and check the release notes. If verification is unavailable or fails, do not run the file.

## I am writing a Raspberry Pi image. What should I check?

Follow the exact image's bundled instructions. Confirm the selected target is the intended removable card or drive: writing an image erases it. Keep a backup of anything important and do not interrupt the write process.

## Where can I find more detailed instructions?

Open **Device & OS → User Guide** for the in-app manual or see the [PDF user manual](https://github.com/greatwhitek9-lab/PlatyPI-OS/blob/main/public/PlatyPi-OS-1.1-User-Manual.pdf). For code, build commands, and current platform notes, see the repository [README](https://github.com/greatwhitek9-lab/PlatyPI-OS/blob/main/README.md). For exact downloadable artifacts, see [GitHub Releases](https://github.com/greatwhitek9-lab/PlatyPI-OS/releases).

## How do I adjust scaling or rotation on Raspberry Pi Touch Display 2 (5" or 7")?

Edit `/boot/firmware/platypi_os/touch2.conf` on the FAT32 `bootfs` partition to set `PANEL_SIZE=auto`, `5`, or `7`, optional `DISPLAY_SCALE`, and `ROTATION=270` (or `0`/`90`/`180`). Inside the running UI, you can also switch live between `Auto`, `5"`, and `7"` in the **Cockpit Quick-Start Card** or Touch Control Deck.

## How do Free Monthly Tokens, AI Big Brain costs, and Zero-Overdraft work?

Your **Free Monthly Tokens** (default `500`) strictly equal your monthly free AI Big Brain compute allowance and reset monthly (**$0.00 cash value**, non-redeemable). Billing spends Free Monthly Tokens first, then permanent purchased/received **UPC** (`$0.0100 USD` live default parity). Local AI costs **0 UPC**, standard cloud calls cost **15 UPC**, and heavy `--big` escalations cost **35 UPC**. Balances never overdraft—short tasks pause cleanly (`HTTP 402`) with a 1-click top-up flow.

## Can I enter a raw card or bank account number for USD cash-out?

No. For **PCI-DSS v4.0** safety, raw card PANs and bank routing numbers are blocked both client-side and server-side. Use only tokenized payout aliases, a PayPal email, or a `@venmo` handle. Only purchased or peer-received UPC are redeemable (`$1.00` min, `$500.00` single-tx cap, 0% platform fee).

## How do I report a bug?

Use the repository's issue tracker and provide the version, platform, expected result, and a minimal reproduction. Remove secrets, tokens, private data, captures, and identifying details. Report security-sensitive issues through the project's current private reporting route rather than publishing sensitive details.
