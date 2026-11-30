# Release readiness

Release 0.1.4 adds the low-allowance Overview, dependable menu-bar readings at startup, per-connection retries, seven interface languages and localized money formats. The [release record](https://github.com/youssefrigale/MeterLuma/releases/tag/v0.1.4) carries the installer checksums and build details. The [setup guide](https://meterluma.com/setup/) includes local installer verification on both platforms.

| Area | Verified state | Remaining verification |
| --- | --- | --- |
| Published 0.1.3 | Tag `v0.1.3` at `e7d62f9` passed the release workflow on October 31. The project verified updater signatures, the universal Mac bundle, both installer checksums and the hosted downloads. | Future releases require verification against their own tagged source and artifacts. |
| Pre-release Mac check | Apple-silicon build `8cce16356221` showed a percentage before the panel was opened on macOS 27.2.1. Overview highlights accounts with 25% or less remaining. Help and diagnostics carry the source fingerprint. | See the provider matrix and desktop checks below. |
| macOS | The published universal DMG supports macOS 13 and later. It is ad-hoc signed. Installation help includes Privacy & Security → Open Anyway. | Check both architectures and the minimum OS with the next release binary. |
| Windows | The published per-user x64 installer is unsigned by owner decision. | Exercise the next installer on Windows 10 and 11 with WebView2, tray interactions and native toast delivery. Windows on Arm is unverified. |
| Hosting and updates | Installer files, checksums and signed updater metadata use the project download host. The project controls meterluma.com and its support forwarding. | Check the published manifest, artifacts, tap checksum and support delivery for each release. |
| Provider connections | Existing local accounts can be discovered after consent. Live Claude quota access requires separate consent. Additional connections are opt-in. | Positive real-account checks are tracked individually in the [provider verification matrix](provider-verification.md). |
| License and privacy | Free personal, noncommercial use under the [license](../LICENSE). Provider names and logos retain their owners’ rights. | Legal review remains open, including translated consent, professional use and applicable publisher disclosures. See the [legal review](legal-review.md). |

## Desktop checks for each candidate

1. On a normal installed copy, enable Start at login, log out and back in, and observe the provider mark and reading before clicking. Repeat after opting out. Launching another build must preserve the installed login path.
2. Start with a delayed quota while the panel is hidden. Observe the pending provider, then the returned reading. Let a cached window reset while closed. Check that its percentage disappears and that wake resumes only due providers. Repeat on macOS 13 and a current Mac.
3. Exercise menu bar placement on external displays, Spaces, full-screen apps and an auto-hidden menu bar. Pin an account and a quota period. Changing the open provider must keep the pin.
4. On Windows 10 and 11, exercise the installer, tray, opt-in notifications, system permission refusal, grouped delivery and restart deduplication. Check the offline and missing-WebView2 installation paths.
5. Use the [release process](release-process.md) for the signed updater and hosting checks. Historical Windows installation evidence is in the [Windows QA record](windows-qa-2026-10-25.md).

Release builds must identify both unsigned installers accurately. Apple Developer ID signing and notarization are deferred. Keep release keys and recovery material outside the repository.
