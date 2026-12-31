'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { formatBytes, type FileView } from '@/lib/files'

type Upload = {
  key: string
  name: string
  size: number
  /** From 0 to 1 while it is on its way. */
  sent: number
  id?: string
  error?: string
  request?: XMLHttpRequest
}

const OFFLINE = 'The upload didn’t get through. Remove it and try again.'

/**
 * Files in a form. Each one is uploaded as soon as it is chosen, and the form
 * sends only its id.
 *
 * The form will not send while a file is still on its way or has failed: it
 * would go without that file, and look as though it had gone with it.
 */
export function FileField({
  label,
  hint,
  courseId,
  maxMb,
  max = 1,
  accept,
  required = false,
  defaultValue,
}: {
  label: string
  hint?: string
  courseId: string
  maxMb: number
  /** How many files the form takes. */
  max?: number
  accept?: string
  required?: boolean
  defaultValue?: FileView
}) {
  const id = useId()
  const input = useRef<HTMLInputElement>(null)
  const [uploads, setUploads] = useState<Upload[]>(
    defaultValue ? [{ key: defaultValue.id, sent: 1, ...defaultValue }] : [],
  )
  const change = (key: string, to: Partial<Upload>) =>
    setUploads((all) => all.map((u) => (u.key === key ? { ...u, ...to } : u)))

  const waiting = uploads.some((u) => !u.id && !u.error)
  const failed = uploads.some((u) => u.error)
  const problem = waiting
    ? 'Wait for the upload to finish.'
    : failed
      ? 'Remove the file that didn’t upload.'
      : uploads.length > max
        ? `Choose at most ${max}.`
        : required && uploads.length === 0
          ? 'Choose a file.'
          : ''
  useEffect(() => input.current?.setCustomValidity(problem), [problem])

  // Emptied with its form, apart from files chosen after the form was sent.
  const sent = useRef<Set<string>>(undefined)
  useEffect(() => {
    const form = input.current?.form
    const send = () => {
      sent.current = new Set(uploads.map((u) => u.key))
    }
    const clear = () => {
      const gone = sent.current
      sent.current = undefined
      setUploads((all) => (gone ? all.filter((u) => !gone.has(u.key)) : []))
    }
    form?.addEventListener('submit', send)
    form?.addEventListener('reset', clear)
    return () => {
      form?.removeEventListener('submit', send)
      form?.removeEventListener('reset', clear)
    }
  }, [uploads])

  function start(file: File) {
    const key = crypto.randomUUID()
    const facts = { key, name: file.name, size: file.size, sent: 0 }
    // Checked here as well, because a server that turns a large file away
    // does so before reading it, which a browser reports as a lost connection.
    if (file.size > maxMb * 1_000_000) {
      return { ...facts, error: `Files can be at most ${maxMb} MB.` }
    }
    if (file.size === 0) return { ...facts, error: 'That file is empty.' }
    // `fetch` cannot say how much of a request has been sent.
    const request = new XMLHttpRequest()
    request.open('POST', `/api/files?course=${encodeURIComponent(courseId)}`)
    request.setRequestHeader('x-file-name', encodeURIComponent(file.name))
    request.setRequestHeader('content-type', file.type || 'application/octet-stream')
    request.responseType = 'json'
    request.upload.onprogress = (e) => change(key, { sent: e.loaded / e.total })
    request.onerror = () => change(key, { error: OFFLINE })
    request.onload = () => {
      const answer = request.response as (Partial<FileView> & { error?: string }) | null
      if (request.status === 200 && answer?.id) change(key, { ...answer, sent: 1 })
      else change(key, { error: answer?.error ?? OFFLINE })
    }
    request.send(file)
    return { ...facts, request }
  }

  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <label htmlFor={id} className="text-xs font-bold text-foreground">
        {label}
      </label>
      <input
        ref={input}
        id={id}
        type="file"
        multiple={max > 1}
        accept={accept}
        aria-describedby={hint ? `${id}-hint` : undefined}
        onChange={(event) => {
          const chosen = [...(event.target.files ?? [])].map(start)
          // Emptied, so choosing the same file again after removing it counts.
          event.target.value = ''
          setUploads((all) => (max === 1 && chosen.length > 0 ? chosen : [...all, ...chosen]))
        }}
        className="w-full rounded-md border border-dashed border-input-border bg-card px-4 py-3 text-sm text-foreground file:mr-3 file:rounded-full file:border-0 file:bg-secondary file:px-4 file:py-2 file:text-xs file:font-bold file:text-secondary-foreground"
      />
      {hint && (
        <p id={`${id}-hint`} className="text-xs text-muted-foreground">
          {hint}
        </p>
      )}
      {uploads.length > 0 && (
        <ul role="list" className="flex flex-col gap-1.5">
          {uploads.map((upload) => (
            <li
              key={upload.key}
              className="flex items-center justify-between gap-3 rounded-sm bg-muted px-3 py-2"
            >
              <span className="min-w-0 flex-1 text-xs text-foreground">
                <span className="block font-semibold break-words">{upload.name}</span>
                {upload.error ??
                  (upload.id ? (
                    formatBytes(upload.size)
                  ) : (
                    <progress
                      aria-label={`Uploading ${upload.name}`}
                      value={upload.sent}
                      className="h-1.5 w-full accent-primary"
                    />
                  ))}
              </span>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                aria-label={`Remove ${upload.name}`}
                onClick={() => {
                  upload.request?.abort()
                  setUploads((all) => all.filter((u) => u.key !== upload.key))
                  input.current?.focus()
                }}
              >
                Remove
              </Button>
              {upload.id && <input type="hidden" name="fileId" value={upload.id} />}
            </li>
          ))}
        </ul>
      )}
      <p role="status" className="sr-only">
        {waiting
          ? 'Uploading.'
          : failed
            ? 'A file didn’t upload.'
            : uploads.length > 0
              ? `${uploads.length} ${uploads.length === 1 ? 'file' : 'files'} ready.`
              : ''}
      </p>
    </div>
  )
}
