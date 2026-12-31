import { ActionForm } from '@/components/olive/form/action-form'
import { Disclosure } from '@/components/olive/form/disclosure'
import { Field, TextAreaField } from '@/components/olive/form/field'
import { RichTextField } from '@/components/olive/form/rich-text-field'
import { LessonBlock } from '@/components/olive/lesson/lesson-block'
import type { LessonBlockContent } from '@/fixtures/types'
import { parseTranscript } from '@/lib/transcript'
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

const KIND_LABEL: Record<Kind, string> = { text: 'text', video: 'video', embed: 'web page' }

function BlockFields({ kind, block }: { kind: Kind; block?: LessonBlockContent }) {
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
  }
}

/** A lesson's material: every block as a student sees it, and what can be done to it. */
export function MaterialEditor({ courseId, material }: { courseId: string; material: Material }) {
  const { lessonId, blocks, transcript } = material
  const values = { courseId, lessonId }
  const video = {
    title: material.title,
    durationSeconds: material.durationSeconds,
    cues: parseTranscript(transcript) ?? [],
  }
  const addable = (['text', 'video', 'embed'] as const).filter(
    (kind) => kind !== 'video' || !blocks.some((b) => b.kind === 'video'),
  )
  return (
    <>
      {blocks.length === 0 ? (
        <p className="mb-4 rounded-lg bg-card px-6 py-10 text-center text-sm text-muted-foreground shadow-card-lg">
          Nothing in this lesson yet. Add text, a video or a web page below.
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
                        <BlockFields kind={block.kind} block={block} />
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
              <BlockFields kind={kind} />
            </ActionForm>
          </Disclosure>
        ))}
      </section>
    </>
  )
}
