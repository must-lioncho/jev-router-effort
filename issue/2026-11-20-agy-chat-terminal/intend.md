# Intent

Support JEV Router in both Orca AGY Chat and Terminal. The earlier zsh integration covers ordinary shell launches, but native chat runs AGY through ACP and bypasses shell functions.

Evidence from the installed AGY 1.5.13 help shows `agy acp` takes `--cloud_code_endpoint` and no startup `--model`. The existing launcher prepends `--model jev-router` to every invocation and configures only `CLOUD_CODE_URL`. Orca's installed host-backed AGY chat adapter resolves `agy` from PATH and explicitly ignores the command override. Its live model catalog currently has no router entry.

Route both entry points through the existing proxy, expose JEV Router through the real ACP model catalog, and verify completed native chat and terminal responses. Keep native manual model selection and account authentication functional.
