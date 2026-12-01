"""Read-only checks in Hermes's own Python environment; never print configuration."""
import json
import sys


def validate_config(config):
    if (config.get('model') or {}).get('openai_runtime') == 'codex_app_server':
        raise ValueError('Codex OAuth only: use the native Hermes API runtime, not codex_app_server.')
    if config.get('fallback_providers') or config.get('fallback_model'):
        raise ValueError('Codex OAuth only: disable fallback_providers/fallback_model for this profile first.')
    delegation = config.get('delegation') or {}
    if delegation.get('provider') not in (None, '', 'openai-codex'):
        raise ValueError('Codex OAuth only: delegation.provider must inherit or be openai-codex.')
    if delegation.get('base_url') or delegation.get('api_key'):
        raise ValueError('Codex OAuth only: custom delegation credentials/endpoints are not supported.')


def main():
    # --validate-json supports offline tests without loading user configuration.
    if sys.argv[1:] == ['--validate-json']:
        config = json.load(sys.stdin)
    else:
        from hermes_cli.config import load_config_readonly
        config = load_config_readonly()
    try:
        validate_config(config)
    except ValueError as exc:
        print(str(exc), file=sys.stderr)
        return 2
    if sys.argv[1:] == ['--verify-plugin']:
        from hermes_cli.plugins import get_plugin_manager
        manager = get_plugin_manager()
        manager.discover_and_load()
        ready = any(p['name'] == 'jev-hermes-codex' and p['enabled'] and
                    not p['error'] and p['middleware'] == 1 for p in manager.list_plugins())
        if not ready:
            print('Codex OAuth middleware did not load; refusing an unrouted session.', file=sys.stderr)
            return 2
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
