# Register command aliases without duplicate help entries

Give command groups alternate command tokens while keeping the canonical command list clear.

## REQ-01 · Route alternate tokens to the registered command

Add Group.add_alias(alias, command_name). The alias must be a non-empty string without whitespace. The target must be a directly registered command name. Invoking the alias forwards arguments to that command. A command registered under the same token later takes precedence.

## REQ-02 · Protect command listings and existing names

Keep aliases out of Group.list_commands and standard group help. Raise ValueError for an alias that matches an existing command or alias, an invalid alias token, or a target that is not a directly registered command name.
