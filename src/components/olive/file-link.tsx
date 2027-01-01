import { useTranslations } from 'next-intl'
import { Icon } from '@/components/olive/icon'
import { fileHref, fileSize, type FileView } from '@/lib/files'

/** An uploaded file to open or save, by its name unless it has been given a title. */
export function FileLink({ file, title }: { file: FileView; title?: string }) {
  const t = useTranslations('common')
  return (
    <a
      href={fileHref(file.id)}
      // Opened apart, so a picture does not take the place of the page.
      target="_blank"
      className="flex min-w-0 items-center gap-3 rounded-sm bg-muted px-3 py-2.5 text-foreground hover:bg-border"
    >
      <Icon name="paperclip" size={18} className="shrink-0" aria-hidden />
      <span className="min-w-0">
        <span className="block text-sm font-semibold break-words underline">
          {title ?? file.name}
        </span>
        <span className="block text-xs break-words text-foreground">
          {title && `${file.name} · `}
          {t('fileSize', fileSize(file.size))}
        </span>
      </span>
    </a>
  )
}
