# Olive

[![ci](https://github.com/Olive-LMS/olive-lms/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/Olive-LMS/olive-lms/actions/workflows/ci.yml?query=branch%3Amain)
[![License: AGPL-3.0](https://img.shields.io/badge/license-AGPL--3.0-blue)](LICENSE)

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

See [CONTRIBUTING.md](CONTRIBUTING.md). [SUPPORT.md](SUPPORT.md) says where to ask
for help, and [SECURITY.md](SECURITY.md) how to report a vulnerability.

## License

[AGPL-3.0](LICENSE).
