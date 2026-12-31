import { render, screen } from '@testing-library/react'
import { describe, it, expect, vi } from 'vitest'
import OperationsPage from './page'

const env = vi.hoisted(() => ({ current: {} as Record<string, string> }))

vi.mock('@/server/auth/current-user', () => ({ requireRole: vi.fn() }))
vi.mock('@/lib/env', () => ({ getEnv: () => env.current }))

describe('operations', () => {
  it('says when email is not configured', async () => {
    env.current = { EMAIL_PROVIDER: 'smtp' }
    render(await OperationsPage())
    expect(screen.getByText('Email is not configured.')).toBeInTheDocument()
  })

  it('says when email is configured', async () => {
    env.current = {
      EMAIL_PROVIDER: 'smtp',
      EMAIL_FROM: 'Olive <no-reply@olive.test>',
      SMTP_URL: 'smtp://localhost:1025',
    }
    render(await OperationsPage())
    expect(screen.getByText('Email is configured.')).toBeInTheDocument()
  })
})
