import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from './table'

const Example = () => (
  <Table>
    <TableHeader>
      <TableRow>
        <TableHead>Assessment</TableHead>
        <TableHead>Grade</TableHead>
      </TableRow>
    </TableHeader>
    <TableBody>
      <TableRow>
        <TableCell>Assignment 1</TableCell>
        <TableCell>38</TableCell>
      </TableRow>
    </TableBody>
  </Table>
)

describe('Table', () => {
  it('renders a semantic table with column headers', () => {
    render(<Example />)
    expect(screen.getByRole('table')).toBeInTheDocument()
    expect(screen.getByRole('columnheader', { name: 'Assessment' })).toBeInTheDocument()
    expect(screen.getByRole('cell', { name: 'Assignment 1' })).toBeInTheDocument()
  })

  it('sets column headers in the subtle ink tier', () => {
    render(<Example />)
    expect(screen.getByRole('columnheader', { name: 'Grade' })).toHaveClass(
      'text-muted-foreground-subtle',
    )
  })

  it('separates rows with the decorative hairline, not a control border', () => {
    // Row separators carry no meaning on their own and sit between two
    // surfaces, so WCAG 1.4.11's 3:1 does not apply — --border is correct
    // here and --input-border would be visually heavy.
    render(<Example />)
    const row = screen.getByRole('cell', { name: '38' }).closest('tr')
    expect(row).toHaveClass('border-b', 'border-border')
  })

  it('scrolls horizontally inside its own container rather than the page', () => {
    render(<Example />)
    expect(screen.getByRole('table').parentElement).toHaveClass('overflow-x-auto')
  })
})
