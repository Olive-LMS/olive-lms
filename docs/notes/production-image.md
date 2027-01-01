# Production image — engineering notes

## Building and checking the image

**Audience:** Self-hosters, and contributors changing how Olive is built or
started.

**Public surface:** `Dockerfile`; `.dockerignore`; `pnpm check:image [platform]`
from `scripts/check-image.ts`; the `image` job in `.github/workflows/ci.yml`;
`NEXT_OUTPUT`.

**What a reader must understand:** The first stage installs the locked
dependencies and runs `pnpm build` with `NEXT_OUTPUT=standalone`, which makes Next
write a server and the files it was found to need. The last stage copies that, the
static files and `public/` onto a clean base.

Nothing about an installation is known while the image builds. Every setting goes
through `getEnv()` when the server runs, and the build step has no environment to
read: a page that needs one while it is built fails the build. Pages avoid that by
asking for the request first. `getCurrentUser()` calls `headers()` before
anything else, and `/setup` calls `connection()`; either tells Next to leave the
page for run time. No variable is called `NEXT_PUBLIC_`, and none may be, because
Next writes those into the browser's files at build time.

**How to use it:** `docs/wiki/Production-Image.md` has the commands.

**Gotchas:** `.dockerignore` leaves out everything and names what the build reads.
A new file at the root that the build needs has to be added there.

The build step has `--network=none`, so a dependency that downloads something
while building fails there and not on a machine without a connection.

`NEXT_OUTPUT` is set by the Dockerfile alone. Next warns that `next start` does
not support a standalone build, and `pnpm start` is how the browser tests run.

Next makes keys of its own in every build, for preview mode and for values that a
server action written inside a component captures. Whoever has the image has
them. Olive uses neither. Before it does, set
`NEXT_SERVER_ACTIONS_ENCRYPTION_KEY` at run time for the second.

The `image` job checks `linux/amd64`, which is what GitHub's runner is.
`linux/arm64` is checked by running `pnpm check:image linux/arm64`, natively on a
Mac with Apple silicon. Run it after changing the Dockerfile or the base image.

**Why it is this way:** The base is `node:24.21.0-trixie-slim`, pinned by tag and
digest: the tag says what it is, the digest keeps it from changing. Dependabot
moves both, up to the last major version `engines` allows, which
`scripts/dependabot.test.ts` checks. Debian and not Alpine, because Node 24 lists
Debian's C library among the platforms it supports fully on both processors, and
Alpine's on amd64 alone, a tier lower. Node runs as the first process and not
through `pnpm`, so the signal Docker sends to stop a container reaches the server,
which finishes the requests it has.

**Wiki page this feeds:** Production-Image.md
