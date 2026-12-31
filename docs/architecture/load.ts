import { fromWorkspace } from '@likec4/language-services'

export type ArchitectureModel = Awaited<
  ReturnType<Awaited<ReturnType<typeof fromWorkspace>>['computedModel']>
>

/** Reads every `.c4` file beside this one. Throws, naming the line, if one is invalid. */
export async function loadArchitecture(): Promise<ArchitectureModel> {
  const workspace = await fromWorkspace(import.meta.dirname)
  try {
    const errors = workspace.getErrors()
    if (errors.length > 0) {
      throw new Error(errors.map((e) => `${e.sourceFsPath}:${e.line + 1}: ${e.message}`).join('\n'))
    }
    return await workspace.computedModel()
  } finally {
    await workspace.dispose()
  }
}

/** A metadata value as a list, whether the model gives none, one or several. */
export function listOf(value: unknown): string[] {
  if (value === undefined) return []
  return Array.isArray(value) ? value.map(String) : [String(value)]
}
