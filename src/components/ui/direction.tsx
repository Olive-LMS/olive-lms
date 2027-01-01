'use client'

import { Direction } from 'radix-ui'

/**
 * Tells the components here that compute a side for themselves, such as a menu
 * and a row of tabs, which way the page reads. They do not look at `dir` on the
 * document, and would take every page for one that reads from left to right.
 */
const DirectionProvider = Direction.DirectionProvider

const useDirection = Direction.useDirection

export { DirectionProvider, useDirection }
