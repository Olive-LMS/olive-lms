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

## Run it

The image does not create the database's tables. Do that first, from the same
checkout, after `pnpm install`:

```bash
DATABASE_URL=postgres://… pnpm db:migrate
```

Put the settings in a file of your own, such as `olive.env`, and keep it out of
the checkout. Docker passes each line on as it is, so write no quotation marks:

```text
APP_URL=https://learn.example.edu
AUTH_SECRET=…
SETUP_TOKEN=…
DATABASE_URL=postgres://…
```

```bash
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

## What is in it

- Node on Debian, pinned to an exact release and digest, and the files Next
  found the server to need. Development dependencies, source maps and `.env`
  files are not in it.
- It runs as user and group 1000, called `node`. The code belongs to root, so
  the server cannot change it. It writes only to `/app/storage` and
  `/app/.next/cache`.
- It logs each request as [one line of JSON](Getting-Started#request-logs),
  from the first one it takes.

## Check it

```bash
pnpm check:image                 # for the processor you are on
pnpm check:image linux/amd64     # for another, emulated by Docker
```

This builds the image, looks for what should not be in it, starts it on an empty
database of its own, and opens the setup page. It removes everything it made.
