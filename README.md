# Olive

Open-source learning management and experience system.

Olive is a self-hostable LMS built around a learner experience that makes
progress legible: a course journey students can see themselves moving
through, rather than a list of files.

## Status

Early development. Not yet ready for production use.

## Quick start

```bash
pnpm install
cp .env.example .env
docker compose up -d --wait
pnpm db:migrate
pnpm db:seed
pnpm dev
```

Open http://localhost:3000 and sign in as `donna.l@olivelx.edu` with the password
`olive-demo-password`. The [Getting Started](docs/wiki/Getting-Started.md) page
lists the other demo accounts, and how to start an institution of your own.

`docker build -t olive .` makes a production image;
[Production Image](docs/wiki/Production-Image.md) says how to run it.

## Stack

Next.js 15, TypeScript, Tailwind CSS v4, shadcn/ui, PostgreSQL, Drizzle ORM, Better Auth.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[AGPL-3.0](LICENSE).
