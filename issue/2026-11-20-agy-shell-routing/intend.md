# Intent

Make JEV Router available when Lion starts AGY with the ordinary `agy` command, as in the supplied AGY 1.5.13 model-picker screenshot. The existing `jev-agy` launcher already injects a router entry and routes turns, but the native `agy` binary bypasses that launcher.

Evidence on 2026-11-20 includes the user screenshot, `agy --help`, `agy models`, and inspection of `src/anti-cli.mjs` and the installed zsh integration. A live `jev-agy` print turn selected `gemini-3.8-flash-low` and returned the requested marker. This establishes launcher compatibility, with no comparative model-performance claim.

Use a zsh function for the normal terminal command. Keep a direct native invocation available through `command agy`. Preserve arguments, exit status, existing manual model choices and native maintenance subcommands.
