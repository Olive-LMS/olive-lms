import { describe, it, expect } from 'vitest'
import { render, screen } from '@/test/render'
import { Icon, ICON_NAMES } from './icon'

describe('Icon', () => {
  it('renders every handoff icon name without falling back', () => {
    for (const name of ICON_NAMES) {
      const { container, unmount } = render(<Icon name={name} data-testid={name} />)
      const svg = container.querySelector('svg')
      expect(svg, `icon "${name}" did not render`).not.toBeNull()
      unmount()
    }
  })

  it('covers the 50 icons from the handoff set and the 12 added for lessons', () => {
    expect(ICON_NAMES).toHaveLength(62)
  })

  it('applies the Olive defaults of 20px at 1.8 stroke', () => {
    const { container } = render(<Icon name="search" />)
    const svg = container.querySelector('svg')!
    expect(svg.getAttribute('width')).toBe('20')
    expect(svg.getAttribute('stroke-width')).toBe('1.8')
  })

  it('lets the caller override size and stroke', () => {
    const { container } = render(<Icon name="search" size={32} strokeWidth={3} />)
    const svg = container.querySelector('svg')!
    expect(svg.getAttribute('width')).toBe('32')
    expect(svg.getAttribute('stroke-width')).toBe('3')
  })

  it('is hidden from assistive technology by default', () => {
    const { container } = render(<Icon name="bell" />)
    expect(container.querySelector('svg')).toHaveAttribute('aria-hidden', 'true')
  })

  it('exposes an accessible name when one is given', () => {
    render(<Icon name="bell" aria-label="Notifications" />)
    expect(screen.getByLabelText('Notifications')).toBeInTheDocument()
  })

  it('exposes an accessible name given via aria-labelledby', () => {
    render(
      <>
        <span id="bell-label">Notifications</span>
        <Icon name="bell" aria-labelledby="bell-label" />
      </>,
    )
    const svg = screen.getByLabelText('Notifications')
    expect(svg).toHaveAttribute('role', 'img')
    expect(svg).not.toHaveAttribute('aria-hidden')
  })

  it('treats an empty aria-label as decorative rather than labelled', () => {
    const { container } = render(<Icon name="bell" aria-label="" />)
    const svg = container.querySelector('svg')!
    expect(svg).toHaveAttribute('aria-hidden', 'true')
    expect(svg).not.toHaveAttribute('role')
  })

  it('turns over what points along the line or starts at its edge, and nothing else', () => {
    const turned = ICON_NAMES.filter((name) => {
      const { container, unmount } = render(<Icon name={name} />)
      const isTurned = container.querySelector('svg')!.classList.contains('rtl:-scale-x-100')
      unmount()
      return isTurned
    })
    expect(turned.sort()).toEqual(
      [
        'bullets',
        'caret-left',
        'caret-right',
        'list',
        'logout',
        'quote',
        'redo',
        'reply',
        'send',
        'undo',
      ].sort(),
    )
  })

  it('fills the star-f variant', () => {
    const { container } = render(<Icon name="star-f" />)
    expect(container.querySelector('svg')).toHaveAttribute('fill', 'currentColor')
  })
})

// Type-only assertions, checked by `pnpm typecheck` rather than at test run
// time: colour and raw size are not settable props on `Icon`. If `IconProps`
// ever widens to accept one of these again, `tsc` fails here because the
// `@ts-expect-error` directive stops matching a real error.
function iconRejectsColourAndRawSizeProps(): void {
  // @ts-expect-error `fill` is not part of IconProps — colour comes from `currentColor` via className, never a literal.
  const withFill = <Icon name="bell" fill="#ff0000" />
  // @ts-expect-error `stroke` is excluded for the same reason as `fill`.
  const withStroke = <Icon name="bell" stroke="#ff0000" />
  // @ts-expect-error `width` is excluded — size is set only through the `size` prop.
  const withWidth = <Icon name="bell" width={100} />
  // @ts-expect-error `height` is excluded — size is set only through the `size` prop.
  const withHeight = <Icon name="bell" height={100} />
  void withFill
  void withStroke
  void withWidth
  void withHeight
}
void iconRejectsColourAndRawSizeProps
