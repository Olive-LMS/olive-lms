export interface Label {
  name: string
  /** Six hex digits, without the `#`. */
  color: string
  /** An empty description leaves the one on GitHub as it is. */
  description: string
}

/** The `gh` arguments that create a label, or update the one with the same name. */
function ghArguments({ name, color, description }: Label): string[] {
  return ['label', 'create', name, '--color', color, '--description', description, '--force']
}

/**
 * Creates or updates every label given. Labels that are only on GitHub are left
 * alone. With `--dry-run` each command is printed and none is run.
 */
export function syncLabels(
  labels: readonly Label[],
  args: readonly string[],
  run: (ghArgs: string[]) => void,
  print: (line: string) => void,
): void {
  // A mistyped `--dry-run` must not write.
  const unknown = args.filter((arg) => arg !== '--dry-run')
  if (unknown.length > 0) throw new Error(`Unknown argument: ${unknown.join(' ')}`)

  for (const label of labels) {
    const command = ghArguments(label)
    if (args.includes('--dry-run')) {
      print(`gh ${command.map((part) => JSON.stringify(part)).join(' ')}`)
    } else {
      run(command)
    }
  }
}
