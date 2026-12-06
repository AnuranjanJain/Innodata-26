# Inspect resolved parameters by source

Let commands distinguish values that users supplied from values Click chose.

## REQ-01 · Select only resolved parameters from the requested source

Add Context.get_params_by_source(source), where source is a click.core.ParameterSource. Return a fresh dictionary using the original parameter names and values from ctx.params whose recorded source matches. Exclude keys with no recorded source and return an empty dictionary when none match.

## REQ-02 · Keep resolved false, zero, and None values

Use a parameter's recorded source even when its value is False, 0, or None. Updating the returned dictionary must leave the context's parameter dictionary intact.
