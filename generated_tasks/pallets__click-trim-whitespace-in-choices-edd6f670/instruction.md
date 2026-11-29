# Trim whitespace in choices

Let command authors opt into whitespace-tolerant choice matching while preserving original values.

## REQ-01 · Trim only when enabled

Add a keyword-only trim_whitespace flag to click.Choice, defaulting to False. When enabled, strip surrounding whitespace from inputs and declared choice labels before the existing context normalization and case folding. Return the original choice value.

## REQ-02 · Preserve whitespace inside a choice

Trim spaces and tabs around a choice without removing spaces or tabs inside it. Combine trimming with case_sensitive=False. Existing matching stays unchanged with the flag disabled.
