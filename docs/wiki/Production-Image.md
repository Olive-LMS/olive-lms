# Production Image

The `Dockerfile` in the repository builds one image that holds the whole
application. It needs a PostgreSQL database beside it and nothing else. The image
is not published anywhere, so build it from a checkout.

## Build it

```bash
docker build -t olive .
```

The build takes no settings and no secrets. It downloads the base image and the
locked dependencies; the step that compiles Olive has no network at all. For
another processor than the one you are on, add `--platform linux/amd64` or
`--platform linux/arm64`.

## Its commands

| Command                           | What it does                                                     |
| --------------------------------- | ---------------------------------------------------------------- |
| `docker run … olive`              | Checks that the database has this image's migrations, and serves |
| `docker run --rm … olive migrate` | Applies the migrations the database is missing, and ends         |
| `docker run … olive worker`       | Makes the same check, and runs background jobs without serving   |

`migrate` uses the SQL in the image, so it needs no checkout, and no setting but
`DATABASE_URL`. It is safe to run again: with nothing missing it changes nothing.

## Run it

Put the settings in a file of your own, such as `olive.env`, and keep it out of
the checkout. Docker passes each line on as it is, so write no quotation marks:

```text
APP_URL=https://learn.example.edu
AUTH_SECRET=…
SETUP_TOKEN=…
DATABASE_URL=postgres://…
```

Create the database's tables, then start the server:

```bash
docker run --rm --env-file olive.env olive migrate

docker run -d --name olive -p 3000:3000 \
  --env-file olive.env \
  -v olive-files:/app/storage \
  olive
```

Open `APP_URL`. With no accounts in the database it leads to `/setup`, which asks
for the `SETUP_TOKEN` you chose.

**Every setting is read when the container starts.** One image serves any
address, and changing a setting means starting the container again, not building
the image again. [Getting Started](Getting-Started#configuration) lists them all.
`localhost` in `DATABASE_URL` is the container itself: name the machine or the
container the database is on.

**Uploaded files are in `/app/storage`.** Without a volume there they are lost
with the container. A named volume, as above, needs nothing more. A folder of
your own has to be writable by user 1000. With `STORAGE_PROVIDER=s3` nothing is
kept there.

**It speaks plain HTTP on port 3000.** Put whatever holds your certificate in
front of it. `PORT` changes the port inside the container.

**It runs [background jobs](Adapters#job-queue) too.** To run them in a container
of their own, add `JOB_WORKER=separate` to the settings of the first and start a
second from the same image, with the same settings and volume:

```bash
docker run -d --name olive-worker \
  --env-file olive.env \
  -v olive-files:/app/storage \
  olive worker
```

## Upgrade it

Build the new image, run its `migrate`, and then replace the container. The one
still running keeps serving while the migrations are applied. Do not restart it
in between: the old image no longer starts on a database the new one has
migrated. Run one `migrate` at a time. Replace a worker's container too, if you
have one.

Once `migrate` adds a migration, the old container answers 503 `migrations` to a
[readiness](#health) probe. A load balancer that acts on it stops sending it
requests, so have the new container ready to take over.

`migrate` ends with status 1 if it fails, and says what Postgres said. See
[Database Migrations](Database-Migrations#if-a-migration-stops).

## When it does not start

Before its port opens, the server compares the migrations in the image with those
the database has. If they differ it prints why and ends with status 1:

| It says                                                        | What to do                                                                                     |
| -------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| `The database is missing 2 migrations, starting with …`        | Run `migrate` from this image, and start it again                                              |
| `The database has 1 migration that this release does not know` | A newer image has migrated it. Start that one, or a later one. `migrate` refuses this one too  |
| `The database could not be checked: …`                         | Postgres could not be reached, or refused the user in `DATABASE_URL`. The reason is at the end |

It checks once and does not wait for the database. To have Docker try again, add
`--restart unless-stopped`. Once it is serving, it compares the migrations again
only when [readiness](#health) is asked for.

## Health

Two addresses answer anyone, without signing in, and are never cached:

| Address             | Answers                                                                                           |
| ------------------- | ------------------------------------------------------------------------------------------------- |
| `/api/health/live`  | 200 and `{"status":"alive"}` whenever the process can answer. It looks at nothing else            |
| `/api/health/ready` | 200 and `{"status":"ready"}` when every check below passes, and otherwise 503 naming those failed |

A server that is not ready answers like
`{"status":"unready","failed":["database","storage"]}`:

| Code         | The check that failed                                                                          |
| ------------ | ---------------------------------------------------------------------------------------------- |
| `database`   | The database did not answer a query                                                            |
| `storage`    | A small file could not be written to `STORAGE_DIR` or the bucket, and deleted again            |
| `migrations` | The database does not have exactly this image's migrations. Looked at only when it does answer |

Each check is given two seconds, and requests that arrive together share one run
of them. The answer holds no more than this: no version, address or error
message. The storage check writes a file whose name starts with `health_` each
time, so a bucket that keeps old versions keeps one for every check, and the
credentials need to be allowed to delete.

**Point a load balancer at `/api/health/ready`.** The image's own `HEALTHCHECK`,
which `docker ps` shows, asks `/api/health/live` every 30 seconds: replacing a
container cannot bring a database back, and a new one would not start without it.
A [worker](#run-it) answers no requests, so Docker calls it healthy as long as it
runs.

A probe answered with 200 has no line in the
[request log](Getting-Started#request-logs); one that fails does.

## What is in it

- Node on Debian, pinned to an exact release and digest, and the files Next
  found the server to need. Development dependencies, source maps and `.env`
  files are not in it.
- The migrations, as SQL, and the `migrate` and `worker` commands.
- It runs as user and group 1000, called `node`. The code belongs to root, so
  the server cannot change it. It writes only to `/app/storage`.
- It has no image optimizer. Pictures are served as they are, `/_next/image`
  answers 404, and `sharp`, the library Next resizes pictures with, is not
  installed.
- It logs each request as [one line of JSON](Getting-Started#request-logs),
  from the first one it takes, except a [health](#health) probe answered with 200.
- A `HEALTHCHECK` that asks [whether the process answers](#health).

## Check it

```bash
pnpm check:image                 # for the processor you are on
pnpm check:image linux/amd64     # for another, emulated by Docker
```

This builds the image and looks for what should not be in it. On a database of
its own it then checks that the server refuses to start when the database cannot
be reached, is empty, or is newer than the image, that `migrate` fills an empty
one, that the setup page opens, that a request for a resized picture gets none,
and that a worker starts and stops. It checks that Docker calls the server and
the worker healthy, and that readiness answers 200, then 503 with the database
stopped or with storage it cannot write to. It removes everything it made.
