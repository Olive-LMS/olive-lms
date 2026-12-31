# Request log — engineering notes

## One line per request

**Audience:** Self-hosters reading a server's output, and contributors changing
what is logged.

**Public surface:** `logRequests({ now, write })` and `identify(user)` from
`src/server/request-log.ts`; `register()` in `src/instrumentation.ts`.

**What a reader must understand:** The server writes one line of JSON to stdout
for every request, when its response closes:

```text
{"requestId":"…","userId":"…","orgId":"…","method":"GET","path":"/courses","status":200,"durationMs":31}
```

`userId` and `orgId` are null unless the request looked up who was asking, which
`getCurrentUser()` does, and found somebody signed in. A file under `/_next/static` never does, so its line
names nobody, whoever fetched it. `status` is null when the client left before
there was an answer. `requestId` is made by the server; an `x-request-id` sent
by a client is ignored.

**How to use it:** Nothing to configure. A check for who is asking that does not
go through `getCurrentUser()` has to call `identify` itself.

**Gotchas:** The line is a list of named fields. Do not add headers, query
strings or bodies to it: sessions, tokens and what people type travel there. The
path is logged, so never put a secret in one. Duration comes from the `now`
passed in, a monotonic count, and not from the application's clock, which
`OLIVE_NOW` holds still. Next runs `register()` once the port is already
open, so a request that arrives while the server is starting is answered and
has no line. Other things Next prints share stdout, so a collector
should expect lines that are not JSON.

**Why it is this way:** Next's middleware runs before a page is rendered and
sees neither the status nor how long the answer took, and a custom server would
replace `next start`. `instrumentation.ts` runs inside the server process, where
wrapping the HTTP server's `request` event covers pages, actions, route handlers
and static files at once. The identifiers travel in an `AsyncLocalStorage` held
on `globalThis`, because Next bundles the instrumentation apart from the pages.
A logging library was not added: the whole job is one object per request.

**Wiki page this feeds:** Architecture-Overview.md, Getting-Started.md
