# Prismcast-Chrome-149-Fix
File to allow Chrome 149 to use video capture extension
 * PATCHED FILE - puppeteer-stream/dist/PuppeteerStream.js
 * ----------------------------------------------------------------------------
 * This is a hand-patched copy of puppeteer-stream's compiled output, modified
 * to keep its bundled video-capture extension working on Chrome ~133+ (first
 * observed breaking on Chrome 149 against PrismCast).
 *
 * Root cause: Chrome now disables unpacked/sideloaded extensions (which is how
 * puppeteer-stream loads its capture extension via opts.enableExtensions) unless
 * "Developer mode" is turned on for that Chrome profile. Toggling it by hand in
 * a running browser also triggers a one-time "this extension has not been
 * reviewed" Keep/Remove confirmation dialog, which can steal OS-level keyboard
 * focus and break the synthetic Ctrl/Cmd+Shift+Y activeTab-grant shortcut below.
 *
 * Fix: write extensions.ui.developer_mode = true directly into the profile's
 * Preferences file BEFORE Chrome ever launches (see ensureDeveloperMode()).
 * Because the profile comes up already trusted, Chrome never fires the toggle
 * event that triggers the confirmation dialog in the first place.
 *
 * Verified: Developer mode persists across PrismCast's scheduled browser
 * restarts, no confirmation dialog appears, video capture and streaming work.
 *
 * MAINTENANCE WARNING: this file lives under node_modules and will be silently
 * overwritten the next time you run `npm install`, `prismcast upgrade`, or
 * anything else that reinstalls puppeteer-stream. Keep a copy of this file
 * outside node_modules, or better, manage this as a patch via a tool like
 * patch-package, so it gets reapplied automatically instead of forgotten.
