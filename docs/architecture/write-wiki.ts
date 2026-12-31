import { writeFileSync } from 'node:fs'
import { loadArchitecture } from './load'
import { renderWikiPage, WIKI_PAGE } from './wiki-page'

async function main() {
  writeFileSync(WIKI_PAGE, await renderWikiPage(await loadArchitecture()))
}

void main()
