# Temporarily replace a context object

Give Click command helpers a scoped way to swap context state and restore the previous value.

## REQ-01 · Set the object for the scope

Add Context.use_object(obj), a context manager that yields the same Context instance and temporarily sets its obj to the supplied object. Restore the exact previous object on normal exit. Leave the current-context stack untouched.

## REQ-02 · Restore state after a nested error

Nested calls restore the immediately enclosing value in last-in, first-out order, even when the inner block raises. Propagate the original exception. Accept None as a temporary value.
