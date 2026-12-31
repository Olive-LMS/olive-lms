# 7. Pass uploaded files through the application

Status: Accepted

## Context

Educators add pictures and documents to lessons, and students hand in files.
Those files are private to a course, and some are private to one student. An
institution may run Olive on one small server with nothing else, or may already
have storage it is required to use.

Browsers can exchange files with an S3 service directly, using a signed address
the application hands out. That spares the application the traffic. It also
needs every institution to run such a service, reachable from every student's
browser and set up to accept requests from Olive's address, and a signed address
opens the file for whoever holds it until it expires.

## Decision

Files are sent to the application and read back from it. It checks who is asking
on every request and streams the bytes to or from storage, without holding a
whole file in memory.

Storage is one adapter with two implementations: a folder on the server, which
is the default, and any S3-compatible service.

## Consequences

- Olive needs no storage service to run. A deployment that uses the folder has
  to back it up along with the database, and has to share it between servers if
  there is more than one.
- Access ends the moment a student is removed from a course or a lesson is
  closed again, because there is no address that outlives the check.
- A large file occupies a connection to the application for as long as it takes.
  A proxy in front of Olive has to allow bodies as large as `UPLOAD_MAX_MB`.
- Lesson videos are still links. Serving video well needs seeking and several
  sizes of the same recording, which this does not provide.
