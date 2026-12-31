import { ActionForm } from '@/components/olive/form/action-form'
import { Disclosure } from '@/components/olive/form/disclosure'
import { Field, TextAreaField } from '@/components/olive/form/field'
import { FileField } from '@/components/olive/form/file-field'
import { RichTextField } from '@/components/olive/form/rich-text-field'
import { LessonBlock } from '@/components/olive/lesson/lesson-block'
import type { LessonBlockContent } from '@/fixtures/types'
import { IMAGE_TYPES } from '@/lib/files'
import { parseTranscript } from '@/lib/transcript'
import type { BlockView } from '@/server/queries/lesson'
import type { Material } from '@/server/queries/teaching'
import {
  addBlock,
  deleteBlock,
  moveBlock,
  saveTranscript,
  updateBlock,
} from '@/server/teaching/material-actions'
import { RowActions } from './row-actions'

type Kind = LessonBlockContent['kind']

const KIND_LABEL: Record<Kind, string> = {
  text: 'text',
  video: 'video',
  image: 'picture',
  file: 'file',
  embed: 'web page',
}

function BlockFields({
  kind,
  block,
  upload,
}: {
  kind: Kind
  block?: BlockView
  /** What a field that uploads needs to know. */
  upload: { courseId: string; maxMb: number }
}) {
  switch (kind) {
    case 'text':
      return (
        <RichTextField
          label="Text"
          name="doc"
          defaultValue={block?.kind === 'text' ? block.data.doc : undefined}
        />
      )
    case 'video':
      return (
        <Field
          label="Video link"
          name="url"
          defaultValue={block?.kind === 'video' ? block.data.url : undefined}
          hint="A YouTube or Vimeo link, or an https:// link that ends in .mp4 or .webm."
        />
      )
    case 'embed':
      return (
        <div className="grid gap-4 md:grid-cols-2">
          <Field
            label="Page address"
            name="url"
            type="url"
            defaultValue={block?.kind === 'embed' ? block.data.url : undefined}
            hint="Some sites don’t allow this. Students also get a link to open it."
          />
          <Field
            label="What it is"
            name="title"
            maxLength={200}
            defaultValue={block?.kind === 'embed' ? block.data.title : undefined}
          />
        </div>
      )
    case 'image':
      return (
        <>
          <FileField
            label="Picture"
            accept={IMAGE_TYPES.join(',')}
            hint={`PNG, JPEG, GIF, WebP or AVIF, at most ${upload.maxMb} MB.`}
            required
            defaultValue={block?.kind === 'image' ? block.file : undefined}
            {...upload}
          />
          <Field
            label="Description"
            name="alt"
            maxLength={500}
            defaultValue={block?.kind === 'image' ? block.data.alt : undefined}
            hint="What the picture shows, for someone who can’t see it."
          />
        </>
      )
    case 'file':
      return (
        <>
          <FileField
            label="File"
            hint={`At most ${upload.maxMb} MB.`}
            required
            defaultValue={block?.kind === 'file' ? block.file : undefined}
            {...upload}
          />
          <Field
            label="What it is"
            name="title"
            maxLength={200}
            defaultValue={block?.kind === 'file' ? block.data.title : undefined}
          />
        </>
      )
  }
}

/** A lesson's material: every block as a student sees it, and what can be done to it. */
export function MaterialEditor({
  courseId,
  material,
  maxMb,
}: {
  courseId: string
  material: Material
  /** The largest file this server takes. */
  maxMb: number
}) {
  const { lessonId, blocks, transcript } = material
  const values = { courseId, lessonId }
  const upload = { courseId, maxMb }
  const video = {
    title: material.title,
    durationSeconds: material.durationSeconds,
    cues: parseTranscript(transcript) ?? [],
  }
  const addable = (['text', 'video', 'image', 'file', 'embed'] as const).filter(
    (kind) => kind !== 'video' || !blocks.some((b) => b.kind === 'video'),
  )
  return (
    <>
      {blocks.length === 0 ? (
        <p className="mb-4 rounded-lg bg-card px-6 py-10 text-center text-sm text-muted-foreground shadow-card-lg">
          Nothing in this lesson yet. Add text, a video, a picture, a file or a web page below.
        </p>
      ) : (
        <ol className="mb-4 flex flex-col gap-6">
          {blocks.map((block, i) => {
            const about = `${KIND_LABEL[block.kind]}, block ${i + 1}`
            const target = { ...values, blockId: block.id }
            return (
              <li key={block.id}>
                <LessonBlock block={block} video={video} />
                <div className="mt-2 flex flex-wrap items-start justify-between gap-2">
                  <div className="flex min-w-0 flex-1 flex-wrap items-start gap-2">
                    <Disclosure label="Edit" about={about} className="open:w-full">
                      <ActionForm
                        action={updateBlock}
                        hidden={{ ...target, kind: block.kind, version: String(block.version) }}
                        submitLabel="Save"
                      >
                        <BlockFields kind={block.kind} block={block} upload={upload} />
                      </ActionForm>
                    </Disclosure>
                    {block.kind === 'video' && (
                      <Disclosure label="Transcript" className="open:w-full">
                        <ActionForm
                          action={saveTranscript}
                          hidden={values}
                          submitLabel="Save transcript"
                        >
                          <TextAreaField
                            label="Transcript"
                            name="transcript"
                            rows={10}
                            required={false}
                            defaultValue={transcript}
                            hint="Paste a caption file (.vtt or .srt), or begin each line with its time, like 1:05 Welcome back. It also makes captions for a video file."
                          />
                        </ActionForm>
                      </Disclosure>
                    )}
                  </div>
                  <RowActions
                    about={about}
                    values={target}
                    move={moveBlock}
                    remove={deleteBlock}
                    isFirst={i === 0}
                    isLast={i === blocks.length - 1}
                  />
                </div>
              </li>
            )
          })}
        </ol>
      )}
      <section
        aria-label="Add to this lesson"
        className="flex flex-col gap-2 rounded-lg bg-card p-5 shadow-card-lg"
      >
        {addable.map((kind) => (
          <Disclosure key={kind} label={`Add ${kind === 'text' ? '' : 'a '}${KIND_LABEL[kind]}`}>
            <ActionForm action={addBlock} hidden={{ ...values, kind }} submitLabel="Add" adds>
              <BlockFields kind={kind} upload={upload} />
            </ActionForm>
          </Disclosure>
        ))}
      </section>
    </>
  )
}
