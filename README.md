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
pnpm dev
```

Open http://localhost:3000. The design system lives at `/design-system`.

## Stack

Next.js 15, TypeScript, Tailwind CSS v4, shadcn/ui, PostgreSQL, Drizzle ORM.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[AGPL-3.0](LICENSE).
