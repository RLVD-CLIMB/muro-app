import { render, screen } from '@testing-library/react'
import { applyFilter, filterFromParams, filterToParams } from '../problems/filters.ts'
import type { ProblemListItem } from '../data/problems.ts'
import { RuleIcons } from './RuleIcons.tsx'

test('los símbolos se tachan solo cuando la regla prohíbe', () => {
  render(<RuleIcons problem={{ feet_rule: 'marked', no_sharing: false }} />)
  expect(screen.getByRole('img', { name: 'Solo pies marcados' })).toHaveAttribute('data-banned')
  expect(screen.getByRole('img', { name: 'Se puede compartir' })).not.toHaveAttribute('data-banned')
})

test('con pies libres y prohibido compartir es al revés', () => {
  render(<RuleIcons problem={{ feet_rule: 'free', no_sharing: true }} />)
  expect(screen.getByRole('img', { name: 'Pies libres' })).not.toHaveAttribute('data-banned')
  expect(screen.getByRole('img', { name: 'Prohibido compartir' })).toHaveAttribute('data-banned')
})

test('filtra por pies y por compartir, y los guarda en la URL', () => {
  const row = (id: string, feet_rule: string, no_sharing: boolean) =>
    ({ id, feet_rule, no_sharing, is_draft: false, created_at: '2026-11-30', repeats: 0 }) as unknown as ProblemListItem
  const rows = [row('a', 'free', false), row('b', 'marked', true), row('c', 'free', true)]
  const f = filterFromParams(new URLSearchParams('pies=libres&compartir=no'))
  expect(applyFilter(rows, f, new Set()).map((r) => r.id)).toEqual(['c'])
  expect(filterToParams(f).toString()).toBe('pies=libres&compartir=no')
})
