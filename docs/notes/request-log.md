# Request log — engineering notes

## One line per request

**Audience:** Self-hosters reading a server's output, and contributors changing
what is logged.

**Public surface:** `logRequests({ now, write })` and `identify(user)` from
`src/server/request-log.ts`; `src/server/start-request-log.ts`, which starts the
log when it is loaded; `register()` in `src/instrumentation.ts`.

**What a reader must understand:** The server writes one line of JSON to stdout
for every request, when its response closes, except a health route answered with
200:

```text
{"requestId":"…","userId":"…","orgId":"…","method":"GET","path":"/courses","status":200,"durationMs":31}
```

`userId` and `orgId` are null unless the request looked up who was asking, which
`getCurrentUser()` does, and found somebody signed in. A file under `/_next/static` never does, so its line
names nobody, whoever fetched it. `status` is null when the client left before
there was an answer. `requestId` is made by the server; an `x-request-id` sent
by a client is ignored.

A probe comes every few seconds for as long as the server runs, and one that
succeeds says only that nothing happened. One that fails, or that the caller gave
up on, has its line. The two paths come from `src/lib/routes.ts`, which the image
holds beside the log for that reason.

**How to use it:** Nothing to configure. A check for who is asking that does not
go through `getCurrentUser()` has to call `identify` itself.

**Gotchas:** The line is a list of named fields. Do not add headers, query
strings or bodies to it: sessions, tokens and what people type travel there. The
path is logged, so never put a secret in one. Duration comes from the `now`
passed in, a monotonic count, and not from the application's clock, which
`OLIVE_NOW` holds still. Other things Next prints share stdout, so a collector
should expect lines that are not JSON.

Next runs `register()` once the port is already open. The production image
therefore loads `src/server/start-request-log.ts` with Node's `--import`, before
the server, and a request that arrives while it is starting has its line. With
`pnpm start` and `pnpm dev` such a request is answered and has none. In the image
both start the log, and the second does nothing. Node runs the two files as they
are, removing the types and compiling nothing, so they use only syntax that
disappears with the types, and import by full file name. That holds for
`src/lib/routes.ts` too.

**Why it is this way:** Next's middleware runs before a page is rendered and
sees neither the status nor how long the answer took, and a custom server would
replace `next start`. `instrumentation.ts` runs inside the server process, where
wrapping the HTTP server's `request` event covers pages, actions, route handlers
and static files at once. The identifiers travel in an `AsyncLocalStorage` held
on `globalThis`, because Next bundles the instrumentation apart from the pages.
A logging library was not added: the whole job is one object per request.

**Wiki page this feeds:** Architecture-Overview.md, Getting-Started.md
