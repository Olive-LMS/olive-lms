# Architecture Map

<!-- Written by `pnpm map:wiki` from docs/architecture/*.c4. Edit those, not this. -->

Every part of Olive, and every arrow between them. The arrows are the imports and foreign keys in the code: a test fails when the two disagree. For why it is built this way, see [Architecture Overview](Architecture-Overview).

To move around in it, run `pnpm map` in the repository. To change it, edit `docs/architecture/model.c4` and run `pnpm map:wiki`.

Colours: slate is person, system, adapter to a service outside; green is where data is kept, tables; gray is code; indigo is pages and routes; sky is interface components; red is decides who may; blue is reads; amber is changes; plum is calculation, with no database.

## Olive at a glance

Who uses it, the layers inside it, and what it talks to.
Some things are left out so the rest can be read. Every page and every
change asks Identity and roles who is there before anything else. The parts
of the server check with each other, and background jobs run there: see The
server. The two health routes ask nobody.

```mermaid
flowchart TB
  student(["Student"])
  educator(["Educator"])
  administrator(["Administrator"])
  subgraph olive["Olive"]
    subgraph olive_screens["Pages and routes"]
      olive_screens_healthApi["Health routes"]
      olive_screens_signIn["Sign-in and setup"]
      olive_screens_learn["Learning"]
      olive_screens_teach["Teaching"]
      olive_screens_admin["Administration"]
      olive_screens_filesApi["File routes"]
    end
    olive_parts["Interface components"]
    subgraph olive_server["Server"]
      olive_server_queries["Queries"]
      olive_server_admin["Admin actions"]
      olive_server_files["Files"]
      olive_server_health["Readiness"]
      olive_server_learning["Learning actions"]
      olive_server_teaching["Teaching actions"]
      olive_server_auth["Identity and roles"]
      olive_server_derive["Progress and deadlines"]
      olive_server_grading["Grading"]
      subgraph olive_server_adapters["Adapters"]
        olive_server_adapters_storage["File storage"]
        olive_server_adapters_email["Email"]
      end
      olive_server_operations["Operations"]
      olive_server_db["Database access"]
    end
  end
  videoSites["YouTube and Vimeo"]
  fileStore[("File contents")]
  mail["Email service"]
  postgres[("PostgreSQL")]
  student -->|"signs in"| olive_screens_signIn
  student -->|"learns"| olive_screens_learn
  educator -->|"signs in"| olive_screens_signIn
  educator -->|"teaches"| olive_screens_teach
  administrator -->|"signs in"| olive_screens_signIn
  administrator -->|"runs the institution"| olive_screens_admin
  olive_screens_learn -->|"reads its view model"| olive_server_queries
  olive_screens_teach -->|"reads its view model"| olive_server_queries
  olive_screens_admin -->|"reads terms"| olive_server_queries
  olive_screens_admin -->|"saves terms"| olive_server_admin
  olive_screens_filesApi -->|"may they?"| olive_server_files
  olive_screens_healthApi -->|"can it work?"| olive_server_health
  olive_server_db -->|"SQL"| postgres
  olive_screens_signIn --> olive_parts
  olive_screens_learn --> olive_parts
  olive_screens_teach --> olive_parts
  olive_screens_admin --> olive_parts
  olive_parts -->|"plays"| videoSites
  olive_parts -->|"uploads"| olive_screens_filesApi
  olive_parts --> olive_server_learning
  olive_parts -->|"saves changes"| olive_server_teaching
  olive_server_adapters_storage -->|"puts, gets, deletes"| fileStore
  olive_screens_admin -->|"configured?"| olive_server_adapters_email
  olive_server_adapters_email -->|"would send"| mail
  olive_server_queries -->|"works out progress"| olive_server_derive
  olive_server_queries -->|"works out grades"| olive_server_grading
  olive_server_auth --> olive_server_db
  olive_server_queries -->|"reads rows"| olive_server_db
  olive_server_operations -->|"writes"| olive_server_db
  olive_server_teaching -->|"writes the course itself"| olive_server_db
  olive_server_files -->|"records"| olive_server_db
  olive_server_health -->|"answers? migrated?"| olive_server_db
  olive_server_learning -->|"completes, saves notes, hands in"| olive_server_operations
  olive_server_teaching -->|"changes the outline, material, roster, marks"| olive_server_operations
  olive_server_admin -->|"saves terms"| olive_server_operations
  olive_server_files -->|"keeps, deletes"| olive_server_adapters_storage
  olive_screens_signIn -->|"asks if setup is needed"| olive_server_auth
  classDef slate fill:#475569,stroke:#475569,color:#fff
  class student,educator,administrator,olive_server_adapters_storage,olive_server_adapters_email,videoSites,mail slate
  classDef indigo fill:#4338ca,stroke:#4338ca,color:#fff
  class olive_screens_healthApi,olive_screens_signIn,olive_screens_learn,olive_screens_teach,olive_screens_admin,olive_screens_filesApi indigo
  classDef muted fill:#475569,stroke:#475569,color:#fff
  class olive_parts muted
  classDef blue fill:#1d4ed8,stroke:#1d4ed8,color:#fff
  class olive_server_queries,olive_server_health blue
  classDef amber fill:#92400e,stroke:#92400e,color:#fff
  class olive_server_admin,olive_server_files,olive_server_learning,olive_server_teaching,olive_server_operations amber
  classDef red fill:#b91c1c,stroke:#b91c1c,color:#fff
  class olive_server_auth red
  classDef plum fill:#6b21a8,stroke:#6b21a8,color:#fff
  class olive_server_derive,olive_server_grading plum
  classDef gray fill:#525252,stroke:#525252,color:#fff
  class olive_server_db gray
  classDef green fill:#166534,stroke:#166534,color:#fff
  class fileStore,postgres green
  classDef group fill:transparent,stroke:#64748b
  class olive_screens,olive_server_adapters,olive_server,olive group
```

## Inside the application

### The server

Which part calls which. A new arrow here is a design decision. Dashed parts are only an interface so far.

```mermaid
flowchart TB
  subgraph olive["Olive"]
    subgraph olive_server["Server"]
      olive_server_learning["Learning actions"]
      olive_server_teaching["Teaching actions"]
      olive_server_admin["Admin actions"]
      olive_server_startup["Starting up"]
      olive_server_health["Readiness"]
      olive_server_auth["Identity and roles"]
      olive_server_operations["Operations"]
      olive_server_jobs["Jobs"]
      olive_server_files["Files"]
      olive_server_queries["Queries"]
      subgraph olive_server_adapters["Adapters"]
        olive_server_adapters_storage["File storage"]
        olive_server_adapters_jobQueue["Job queue"]
        olive_server_adapters_email["Email"]
        olive_server_adapters_singleSignOn["Single sign-on"]
        olive_server_adapters_videoHost["Video hosting"]
        olive_server_adapters_search["Search"]
      end
      olive_server_derive["Progress and deadlines"]
      olive_server_grading["Grading"]
      olive_server_db["Database access"]
    end
  end
  fileStore[("File contents")]
  mail["Email service"]
  postgres[("PostgreSQL")]
  olive_server_auth -->|"gives a new institution its scheme"| olive_server_grading
  olive_server_auth --> olive_server_db
  olive_server_learning --> olive_server_auth
  olive_server_teaching --> olive_server_auth
  olive_server_admin --> olive_server_auth
  olive_server_queries -->|"works out progress"| olive_server_derive
  olive_server_queries -->|"works out grades"| olive_server_grading
  olive_server_queries -->|"reads rows"| olive_server_db
  olive_server_operations -->|"open to them? taught by them? in which time zone?"| olive_server_queries
  olive_server_teaching -->|"which courses?"| olive_server_queries
  olive_server_files -->|"enrolled? lesson open? teaches it?"| olive_server_queries
  olive_server_operations -->|"keeps and claims uploads"| olive_server_files
  olive_server_operations -->|"is it still open?"| olive_server_derive
  olive_server_operations -->|"writes"| olive_server_db
  olive_server_learning -->|"completes, saves notes, hands in"| olive_server_operations
  olive_server_teaching -->|"changes the outline, material, roster, marks"| olive_server_operations
  olive_server_admin -->|"saves terms"| olive_server_operations
  olive_server_teaching -->|"writes the course itself"| olive_server_db
  olive_server_files -->|"records"| olive_server_db
  olive_server_jobs -->|"sweeps"| olive_server_files
  olive_server_startup -->|"starts, and stops in time"| olive_server_jobs
  olive_server_health -->|"answers? migrated?"| olive_server_db
  olive_server_files -->|"keeps, deletes"| olive_server_adapters_storage
  olive_server_files -->|"asks for a sweep"| olive_server_adapters_jobQueue
  olive_server_jobs -->|"takes what is due"| olive_server_adapters_jobQueue
  olive_server_health -->|"writes a file and deletes it"| olive_server_adapters_storage
  olive_server_adapters_jobQueue -->|"adds, takes, deletes"| olive_server_db
  olive_server_db -->|"SQL"| postgres
  olive_server_adapters_storage -->|"puts, gets, deletes"| fileStore
  olive_server_adapters_email -->|"would send"| mail
  classDef amber fill:#92400e,stroke:#92400e,color:#fff
  class olive_server_learning,olive_server_teaching,olive_server_admin,olive_server_operations,olive_server_jobs,olive_server_files amber
  classDef gray fill:#525252,stroke:#525252,color:#fff
  class olive_server_startup,olive_server_db gray
  classDef blue fill:#1d4ed8,stroke:#1d4ed8,color:#fff
  class olive_server_health,olive_server_queries blue
  classDef red fill:#b91c1c,stroke:#b91c1c,color:#fff
  class olive_server_auth red
  classDef slate fill:#475569,stroke:#475569,color:#fff
  class olive_server_adapters_storage,olive_server_adapters_jobQueue,olive_server_adapters_email,mail slate
  classDef plum fill:#6b21a8,stroke:#6b21a8,color:#fff
  class olive_server_derive,olive_server_grading plum
  classDef green fill:#166534,stroke:#166534,color:#fff
  class fileStore,postgres green
  classDef unused fill:transparent,stroke:#64748b,stroke-dasharray:5 4
  class olive_server_adapters_singleSignOn,olive_server_adapters_videoHost,olive_server_adapters_search unused
  classDef group fill:transparent,stroke:#64748b
  class olive_server_adapters,olive_server,olive group
```

### Learning

Everything behind a student’s screens.

```mermaid
flowchart LR
  student(["Student"])
  subgraph olive["Olive"]
    subgraph olive_screens["Pages and routes"]
      olive_screens_learn["Learning"]
    end
    subgraph olive_parts["Interface components"]
      olive_parts_shell["Shell"]
      olive_parts_dashboard["Dashboard"]
      olive_parts_course["Course"]
      olive_parts_assignment["Assignment"]
      olive_parts_planner["Planner"]
      olive_parts_grades["Gradebook"]
      olive_parts_notifications["Notifications"]
      olive_parts_lesson["Lesson"]
      olive_parts_forms["Forms"]
    end
    subgraph olive_server["Server"]
      olive_server_learning["Learning actions"]
      olive_server_operations["Operations"]
      olive_server_auth["Identity and roles"]
      olive_server_queries["Queries"]
    end
  end
  videoSites["YouTube and Vimeo"]
  student -->|"learns"| olive_screens_learn
  olive_screens_learn --> olive_parts_shell
  olive_screens_learn --> olive_parts_dashboard
  olive_screens_learn --> olive_parts_course
  olive_screens_learn --> olive_parts_lesson
  olive_screens_learn --> olive_parts_assignment
  olive_screens_learn --> olive_parts_planner
  olive_screens_learn --> olive_parts_grades
  olive_screens_learn --> olive_parts_notifications
  olive_parts_course --> olive_parts_forms
  olive_parts_lesson --> olive_parts_forms
  olive_parts_assignment --> olive_parts_lesson
  olive_parts_assignment --> olive_parts_forms
  olive_screens_learn -->|"reads its view model"| olive_server_queries
  olive_parts_lesson -->|"completes, saves notes"| olive_server_learning
  olive_parts_assignment -->|"hands in"| olive_server_learning
  olive_server_learning -->|"completes, saves notes, hands in"| olive_server_operations
  olive_server_operations -->|"open to them? taught by them? in which time zone?"| olive_server_queries
  olive_screens_learn -->|"who is this?"| olive_server_auth
  olive_parts_shell -->|"signs out"| olive_server_auth
  olive_server_learning --> olive_server_auth
  olive_parts_lesson -->|"plays"| videoSites
  classDef slate fill:#475569,stroke:#475569,color:#fff
  class student,videoSites slate
  classDef indigo fill:#4338ca,stroke:#4338ca,color:#fff
  class olive_screens_learn indigo
  classDef sky fill:#0369a1,stroke:#0369a1,color:#fff
  class olive_parts_shell,olive_parts_dashboard,olive_parts_course,olive_parts_assignment,olive_parts_planner,olive_parts_grades,olive_parts_notifications,olive_parts_lesson,olive_parts_forms sky
  classDef amber fill:#92400e,stroke:#92400e,color:#fff
  class olive_server_learning,olive_server_operations amber
  classDef red fill:#b91c1c,stroke:#b91c1c,color:#fff
  class olive_server_auth red
  classDef blue fill:#1d4ed8,stroke:#1d4ed8,color:#fff
  class olive_server_queries blue
  classDef group fill:transparent,stroke:#64748b
  class olive_screens,olive_parts,olive_server,olive group
```

### Teaching and administration

Everything behind the screens of people who run courses.

```mermaid
flowchart LR
  educator(["Educator"])
  administrator(["Administrator"])
  subgraph olive["Olive"]
    subgraph olive_screens["Pages and routes"]
      olive_screens_teach["Teaching"]
      olive_screens_admin["Administration"]
    end
    subgraph olive_parts["Interface components"]
      olive_parts_teaching["Teaching tools"]
      olive_parts_assignment["Assignment"]
      olive_parts_lesson["Lesson"]
      olive_parts_forms["Forms"]
    end
    subgraph olive_server["Server"]
      olive_server_teaching["Teaching actions"]
      olive_server_admin["Admin actions"]
      olive_server_operations["Operations"]
      olive_server_auth["Identity and roles"]
      olive_server_queries["Queries"]
    end
  end
  educator -->|"teaches"| olive_screens_teach
  administrator -->|"runs the institution"| olive_screens_admin
  olive_screens_teach --> olive_parts_teaching
  olive_screens_teach --> olive_parts_forms
  olive_screens_admin --> olive_parts_forms
  olive_parts_teaching --> olive_parts_forms
  olive_parts_teaching --> olive_parts_lesson
  olive_parts_lesson --> olive_parts_forms
  olive_screens_teach --> olive_parts_assignment
  olive_parts_assignment --> olive_parts_forms
  olive_parts_assignment --> olive_parts_lesson
  olive_screens_teach -->|"reads its view model"| olive_server_queries
  olive_screens_admin -->|"reads terms"| olive_server_queries
  olive_screens_teach -->|"which course is shown?"| olive_server_teaching
  olive_parts_teaching -->|"saves changes"| olive_server_teaching
  olive_server_teaching -->|"which courses?"| olive_server_queries
  olive_server_teaching -->|"changes the outline, material, roster, marks"| olive_server_operations
  olive_server_operations -->|"open to them? taught by them? in which time zone?"| olive_server_queries
  olive_screens_admin -->|"saves terms"| olive_server_admin
  olive_server_admin -->|"saves terms"| olive_server_operations
  olive_screens_teach -->|"an educator?"| olive_server_auth
  olive_screens_admin -->|"an administrator?"| olive_server_auth
  olive_server_teaching --> olive_server_auth
  olive_server_admin --> olive_server_auth
  classDef slate fill:#475569,stroke:#475569,color:#fff
  class educator,administrator slate
  classDef indigo fill:#4338ca,stroke:#4338ca,color:#fff
  class olive_screens_teach,olive_screens_admin indigo
  classDef sky fill:#0369a1,stroke:#0369a1,color:#fff
  class olive_parts_teaching,olive_parts_assignment,olive_parts_lesson,olive_parts_forms sky
  classDef amber fill:#92400e,stroke:#92400e,color:#fff
  class olive_server_teaching,olive_server_admin,olive_server_operations amber
  classDef red fill:#b91c1c,stroke:#b91c1c,color:#fff
  class olive_server_auth red
  classDef blue fill:#1d4ed8,stroke:#1d4ed8,color:#fff
  class olive_server_queries blue
  classDef group fill:transparent,stroke:#64748b
  class olive_screens,olive_parts,olive_server,olive group
```

## The data

### The database

Tables by area, and which area points at which.

```mermaid
flowchart BT
  postgres_institution[("Institution")]
  postgres_progress[("Progress")]
  postgres_assessment[("Assessment")]
  postgres_activity[("Activity")]
  postgres_jobs[("Background jobs")]
  postgres_content[("Content")]
  postgres_files[("Files")]
  postgres_catalog[("Catalog")]
  postgres_identity[("People and sessions")]
  postgres_catalog -->|"enrolls"| postgres_identity
  postgres_progress --> postgres_identity
  postgres_assessment -->|"a student’s"| postgres_identity
  postgres_files -->|"uploaded by, may belong to"| postgres_identity
  postgres_activity --> postgres_identity
  postgres_jobs -->|"done as"| postgres_identity
  postgres_content -->|"belongs to a course"| postgres_catalog
  postgres_assessment -->|"belongs to a course"| postgres_catalog
  postgres_files -->|"may belong to a course"| postgres_catalog
  postgres_activity --> postgres_catalog
  postgres_content -->|"shows"| postgres_files
  postgres_progress -->|"about a lesson"| postgres_content
  postgres_activity --> postgres_content
  postgres_assessment -->|"handed in"| postgres_files
  classDef green fill:#166534,stroke:#166534,color:#fff
  class postgres_institution,postgres_progress,postgres_assessment,postgres_activity,postgres_jobs,postgres_content,postgres_files,postgres_catalog,postgres_identity green
```

## What happens when

### Someone opens a screen

```mermaid
sequenceDiagram
  autonumber
  actor student as Student
  participant olive_screens_learn as Learning
  participant olive_server_auth as Identity and roles
  participant olive_server_queries as Queries
  participant olive_server_db as Database access
  participant postgres as PostgreSQL
  participant olive_server_derive as Progress and deadlines
  participant olive_server_grading as Grading
  student->>olive_screens_learn: opens a course
  olive_screens_learn->>olive_server_auth: who is this? (requireUser)
  olive_screens_learn->>olive_server_queries: asks for the course (getCourseDetail)
  olive_server_queries->>olive_server_db: reads the rows this person may see (getDb)
  olive_server_db->>postgres: SQL
  olive_server_queries->>olive_server_derive: works out what is locked and done (deriveUnitStates)
  olive_server_queries->>olive_server_grading: works out the grade (computeCourseGrade)
  olive_server_queries-->>olive_screens_learn: one view model
  olive_screens_learn-->>student: a finished page
```

### A student hands in a file

```mermaid
sequenceDiagram
  autonumber
  actor student as Student
  participant olive_parts_assignment as Assignment
  participant olive_parts_forms as Forms
  participant olive_screens_filesApi as File routes
  participant olive_server_auth as Identity and roles
  participant olive_server_files as Files
  participant olive_server_db as Database access
  participant olive_server_adapters_storage as File storage
  participant fileStore as File contents
  participant olive_server_learning as Learning actions
  participant olive_server_operations as Operations
  participant olive_server_queries as Queries
  participant olive_server_derive as Progress and deadlines
  student->>olive_parts_assignment: chooses a file
  olive_parts_assignment->>olive_parts_forms: gives it to the file field
  olive_parts_forms->>olive_screens_filesApi: sends it straight away (POST)
  olive_screens_filesApi->>olive_server_auth: who is this? (getCurrentUser)
  olive_screens_filesApi->>olive_server_files: may they upload here? (mayUpload)
  olive_server_files->>olive_server_db: records it, part of nothing yet (files)
  olive_server_files->>olive_server_adapters_storage: streams the bytes (getStorage)
  olive_server_adapters_storage->>fileStore: keeps them
  student->>olive_parts_assignment: presses Hand in
  olive_parts_assignment->>olive_server_learning: sends the file’s id (handIn)
  olive_server_learning-->>olive_server_auth: who is this? (requireUser)
  olive_server_learning->>olive_server_operations: hands over what was sent, and who sent it (handIn)
  olive_server_operations->>olive_server_queries: can they open this assignment? (openAssignment)
  olive_server_operations->>olive_server_derive: is there still time, and an attempt left? (handInWindow)
  olive_server_operations-->>olive_server_files: claims the file, once (claimFiles)
  olive_server_operations-->>olive_server_db: adds an attempt, never changes one (submissions)
  olive_parts_assignment-->>student: a receipt
```

### Someone opens a file

```mermaid
sequenceDiagram
  autonumber
  actor student as Student
  participant olive_screens_filesApi as File routes
  participant olive_server_auth as Identity and roles
  participant olive_server_files as Files
  participant olive_server_queries as Queries
  participant olive_server_adapters_storage as File storage
  student->>olive_screens_filesApi: follows the link (GET)
  olive_screens_filesApi->>olive_server_auth: who is this? (getCurrentUser)
  olive_screens_filesApi->>olive_server_files: may they read it? (readableFile)
  olive_server_files->>olive_server_queries: do they run the course? (taughtCourses)
  olive_server_files->>olive_server_queries: or can they open its lesson now? (openLesson)
  alt yes
    olive_screens_filesApi->>olive_server_adapters_storage: streams the bytes (getStorage)
    olive_screens_filesApi-->>student: a picture to see, or a file to save
  else no
    olive_screens_filesApi-->>student: there is no such file
  end
```

### A job runs after an upload

```mermaid
sequenceDiagram
  autonumber
  participant olive_server_files as Files
  participant olive_server_adapters_jobQueue as Job queue
  participant olive_server_db as Database access
  participant olive_server_startup as Starting up
  participant olive_server_jobs as Jobs
  olive_server_files->>olive_server_adapters_jobQueue: adds a job beside the file’s own row (getJobQueue)
  olive_server_adapters_jobQueue->>olive_server_db: both are saved, or neither (jobs)
  olive_server_startup->>olive_server_jobs: has been running jobs since the process started (startJobs)
  olive_server_jobs-->>olive_server_adapters_jobQueue: looks once a second (getJobQueue)
  olive_server_adapters_jobQueue->>olive_server_db: takes it, so that nobody else does (jobs)
  olive_server_jobs-->>olive_server_files: does it as the person who uploaded (sweepFiles)
  alt it worked
    olive_server_adapters_jobQueue->>olive_server_db: deletes the job (jobs)
  else it failed
    olive_server_adapters_jobQueue->>olive_server_db: puts it off, or gives up after the sixth time (jobs)
  end
```

### An educator saves marks

```mermaid
sequenceDiagram
  autonumber
  actor educator as Educator
  participant olive_parts_teaching as Teaching tools
  participant olive_server_teaching as Teaching actions
  participant olive_server_auth as Identity and roles
  participant olive_server_operations as Operations
  participant olive_server_queries as Queries
  participant olive_server_db as Database access
  educator->>olive_parts_teaching: fills in the mark sheet
  olive_parts_teaching->>olive_server_teaching: sends each mark with the one it replaces (saveMarks)
  olive_server_teaching->>olive_server_auth: who is this? (requireUser)
  olive_server_teaching->>olive_server_operations: hands over what was sent, and who sent it (saveMarks)
  olive_server_operations->>olive_server_queries: do they teach this course? (taughtCourse)
  olive_server_operations->>olive_server_db: locks the item, compares, writes all or none (grades)
  alt nobody else changed them
    olive_parts_teaching-->>educator: Saved
  else somebody did
    olive_parts_teaching-->>educator: why it was refused, with nothing lost
  end
```

## Where it runs

### One installation

One application, one database, and a place for files.

```mermaid
flowchart TB
  subgraph selfHosted_app["The production image, or pnpm start"]
    selfHosted_app_olive["Olive"]
  end
  subgraph selfHosted_database["PostgreSQL 16"]
    selfHosted_database_postgres[("PostgreSQL")]
  end
  subgraph selfHosted_storage["STORAGE_DIR, or a bucket elsewhere"]
    selfHosted_storage_fileStore[("File contents")]
  end
  selfHosted_app_olive -->|"SQL"| selfHosted_database_postgres
  selfHosted_app_olive -->|"puts, gets, deletes"| selfHosted_storage_fileStore
  classDef slate fill:#475569,stroke:#475569,color:#fff
  class selfHosted_app_olive slate
  classDef green fill:#166534,stroke:#166534,color:#fff
  class selfHosted_database_postgres,selfHosted_storage_fileStore green
  classDef group fill:transparent,stroke:#64748b
  class selfHosted_app,selfHosted_database,selfHosted_storage group
```

## Where each part lives

| Part                                 | Where                                                          | What it does                                                                                                              |
| ------------------------------------ | -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Olive: Shared library                | `src/lib`                                                      | Settings, days and times, formatting, addresses, formatted text                                                           |
| Olive: Interface text                | `src/i18n`                                                     | The message catalogue, and the language and direction an institution reads it in                                          |
| Olive: Demo data and row types       | `src/fixtures`                                                 | The demo institution, and the types the whole application shares                                                          |
| PostgreSQL: Institution              | `src/db/schema/organizations.ts`                               | organizations                                                                                                             |
| PostgreSQL: People and sessions      | `src/db/schema/identity.ts`                                    | users, sessions, accounts, verifications, sign_in_attempts                                                                |
| PostgreSQL: Catalog                  | `src/db/schema/catalog.ts`                                     | terms, courses, enrollments                                                                                               |
| PostgreSQL: Content                  | `src/db/schema/content.ts`                                     | units, lessons, lesson_blocks, transcript_cues                                                                            |
| PostgreSQL: Progress                 | `src/db/schema/progress.ts`                                    | lesson_progress, notes                                                                                                    |
| PostgreSQL: Assessment               | `src/db/schema/assessment.ts`                                  | grading_schemes, grade_categories, grade_items, grades, assignments, submissions, submission_files                        |
| PostgreSQL: Files                    | `src/db/schema/files.ts`                                       | files                                                                                                                     |
| PostgreSQL: Activity                 | `src/db/schema/activity.ts`                                    | calendar_events, activity_events, notifications                                                                           |
| PostgreSQL: Background jobs          | `src/db/schema/jobs.ts`                                        | jobs                                                                                                                      |
| Pages and routes: Front door         | `src/app`                                                      | Sends each person to their own area, and shows errors                                                                     |
| Pages and routes: Sign-in and setup  | `src/app/(auth)`                                               | Signing in, and the first administrator of a new installation                                                             |
| Pages and routes: Learning           | `src/app/(learn)`                                              | Dashboard, courses, lessons, assignments, planner, grades                                                                 |
| Pages and routes: Teaching           | `src/app/(teach)`                                              | Content, material, roster, grading                                                                                        |
| Pages and routes: Administration     | `src/app/(admin)`                                              | Terms, and whether email is configured. People and identity are still empty pages.                                        |
| Pages and routes: File routes        | `src/app/api/files`                                            | Takes an upload, and hands a file to someone who may read it                                                              |
| Pages and routes: Health routes      | `src/app/api/health`                                           | Whether the process answers, and whether it can do its work. Anyone may ask.                                              |
| Pages and routes: Design system      | `src/app/design-system`                                        | Every token and component on one page, for contributors                                                                   |
| Interface components: Shell          | `src/components/olive/shell`                                   | Header, navigation, sign out                                                                                              |
| Interface components: Sign-in forms  | `src/components/olive/auth`                                    | Signing in, and first-time setup                                                                                          |
| Interface components: Dashboard      | `src/components/olive/dashboard`                               | Where to carry on, and cards for lessons                                                                                  |
| Interface components: Course         | `src/components/olive/course`                                  | The course journey and the course list                                                                                    |
| Interface components: Lesson         | `src/components/olive/lesson`                                  | Material, video, transcript, notes                                                                                        |
| Interface components: Assignment     | `src/components/olive/assignment`                              | The hand-in form and past attempts                                                                                        |
| Interface components: Planner        | `src/components/olive/planner`                                 | Day and week calendars, and their filters                                                                                 |
| Interface components: Gradebook      | `src/components/olive/grades`                                  | Grades week by week, and the score ring                                                                                   |
| Interface components: Notifications  | `src/components/olive/notifications`                           | One notification, and what shows when there are none                                                                      |
| Interface components: Teaching tools | `src/components/olive/teaching`                                | Outline, material editor, mark sheet, assignment settings                                                                 |
| Interface components: Forms          | `src/components/olive/form`                                    | Fields, the text editor, uploads, and saving with an answer                                                               |
| Interface components: Common pieces  | `src/components/olive`, `src/components/olive/illustrations`   | Icons, breadcrumbs, illustrations                                                                                         |
| Interface components: shadcn/ui      | `src/components/ui`                                            | Buttons, cards, tables, unmodified apart from tokens                                                                      |
| Server: Identity and roles           | `src/server/auth`                                              | Sessions, roles, which accounts may sign in, the sign-in throttle, first-time setup                                       |
| Server: Queries                      | `src/server/queries`                                           | One view model for each screen, already limited to what this person may see                                               |
| Server: Operations                   | `src/server/operations`                                        | Changes that need no form or request. Each checks first, and answers with what it wrote or why not.                       |
| Server: Learning actions             | `src/server/learning`                                          | Completion, notes, place in a video, handing in. Reads the form, and hands over to an operation.                          |
| Server: Teaching actions             | `src/server/teaching`                                          | Everything that changes a course. Hands over to an operation, or checks that this person teaches it and makes the change. |
| Server: Admin actions                | `src/server/admin`                                             | Terms. Reads the form, and hands over to an operation.                                                                    |
| Server: Files                        | `src/server/files`                                             | Keeps an upload, decides who may read it, clears up what nothing uses                                                     |
| Server: Jobs                         | `src/server/jobs`                                              | What each kind of background job does, and stopping them before the process ends                                          |
| Server: Readiness                    | `src/server/health`                                            | Whether the database, file storage and migrations are in order                                                            |
| Server: Progress and deadlines       | `src/server/derive`                                            | Percentages, locked units, late and missing. Worked out each time, never stored.                                          |
| Server: Grading                      | `src/server/grading`                                           | Weighted course grades and letters                                                                                        |
| Server: Request helpers              | `src/server/clock.ts`, `src/server/form.ts`                    | The time a request is answered at, and reading a form                                                                     |
| Server: Request log                  | `src/server/request-log.ts`, `src/server/start-request-log.ts` | One line of JSON for each request, saying who asked for what and how it went                                              |
| Server: Starting up                  | `src/instrumentation.ts`, `src/worker.ts`                      | What the web server does first, and the worker that runs jobs without one                                                 |
| Server: Database access              | `src/db`                                                       | The schema, its migrations, and the one connection                                                                        |
| Server: Adapters                     | `src/server/adapters`                                          | The only code that may know which vendor is behind a service                                                              |
| Adapters: File storage               | `src/server/adapters/storage`                                  | A folder or an S3 bucket                                                                                                  |
| Adapters: Email                      | `src/server/adapters/email`                                    | SMTP, Resend or SendGrid. Built and tested; nothing sends mail yet.                                                       |
| Adapters: Job queue                  | `src/server/adapters/jobs`                                     | Keeps jobs in a table until they are done, and tries a failed one again                                                   |
