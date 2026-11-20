# Directive

The current session is the sole writer for `src/anti-cli.mjs`, necessary AGY proxy compatibility changes, AGY regression tests, README and this issue. Local installation owns the dedicated `~/.config/jev-router/agy-bin/agy` symlink and only the AGY command/environment settings in Orca. Use Orca's settings mutation API and preserve other settings. Back up prior scoped settings before changing them.

Checkpoint `refs/jev/checkpoints/agy-chat-terminal-20261120/20261120T083553267Z-f66d73b81e30` points to `f66d73b81e301004ce973804a06b50357c1db078`. It preserves tracked/non-ignored untracked state and the original staging state. Five ignored paths are excluded.

Teach the launcher ACP-specific arguments, select the upstream from the explicit ACP endpoint when supplied, and skip the launcher's own symlink during native executable discovery. The PATH shim lets Orca's host-backed chat discover the launcher without replacing AGY's installed binary. Test both native catalog discovery and actual JEV-routed responses, then run the full suite and create a scoped commit.

Feedback intake `fb-60574dfdf2` records the user's clarification. This continues the earlier 24-hour analysis run, with 225 eligible sessions and 50 sampled. This change relies on direct protocol and launch evidence and introduces no model-performance rules.
