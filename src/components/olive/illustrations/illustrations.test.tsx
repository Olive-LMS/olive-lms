import { describe, it, expect } from 'vitest'
import { render } from '@testing-library/react'
import { CourseSummit } from './course-summit'
import { CourseStart } from './course-start'

describe('milestone illustrations', () => {
  it('renders the summit marker at its default size', () => {
    const { container } = render(<CourseSummit />)
    const svg = container.querySelector('svg')!
    expect(svg.getAttribute('width')).toBe('88')
  })

  it('renders the start marker at its default size', () => {
    const { container } = render(<CourseStart />)
    const svg = container.querySelector('svg')!
    expect(svg.getAttribute('width')).toBe('100')
  })

  it('scales to a caller-supplied size', () => {
    const { container } = render(<CourseSummit size={140} />)
    const svg = container.querySelector('svg')!
    expect(svg.getAttribute('width')).toBe('140')
    expect(svg.getAttribute('height')).toBe('140')
  })

  it('is decorative and hidden from assistive technology', () => {
    const { container } = render(<CourseStart />)
    expect(container.querySelector('svg')).toHaveAttribute('aria-hidden', 'true')
  })

  it('carries multiple fills, which is why these are not lucide icons', () => {
    const { container } = render(<CourseSummit />)
    const fills = [...container.querySelectorAll('[fill]')]
      .map((el) => el.getAttribute('fill'))
      .filter((f) => f && f !== 'none')
    expect(new Set(fills).size).toBeGreaterThan(1)
  })
})
