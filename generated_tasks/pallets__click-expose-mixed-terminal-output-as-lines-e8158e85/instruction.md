# Expose mixed terminal output as lines

Give callers a line-oriented view of mixed terminal output captured by CliRunner.

## REQ-01 · Keep captured line order

Add the Result.output_lines read-only property. Return a fresh list of lines from Result.output in captured order. Use str.splitlines() semantics and preserve the existing decoded stream properties.

## REQ-02 · Keep interior empty lines

Preserve blank lines inside the selected stream, omit line endings, and avoid adding an extra line for a trailing newline. Return an empty list when the stream is empty.
