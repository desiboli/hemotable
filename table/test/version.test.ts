import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { finish, notes, raise } from '../../release.mts'
import { version } from '../src/index.ts'

const read = (file: string) => readFileSync(new URL(`../../${file}`, import.meta.url), 'utf8')

test('every file names the same version', () => {
  const lock = JSON.parse(read('table/package-lock.json'))
  expect([JSON.parse(read('table/package.json')).version, lock.version, lock.packages[''].version]).toEqual([version, version, version])
  expect(notes(read('CHANGELOG.md'), version)).not.toBe('')
})

test('raise counts as semantic versioning does', () => {
  expect([raise('0.1.9', 'patch'), raise('0.1.9', 'minor'), raise('0.10.2', 'major')]).toEqual(['0.1.10', '0.2.0', '1.0.0'])
})

const changelog = '# Changelog\n\n## Unreleased\n\n- New.\n\n## 0.1.0 - 2026-12-30\n\n- First.\n'

test('notes gives the part about one version', () => {
  expect(notes(changelog, '0.1.0')).toBe('- First.')
  expect(notes(changelog, 'Unreleased')).toBe('- New.')
  expect(notes(changelog, '0.1')).toBe('')
})

test('finish gives what is unreleased a version, and leaves room for more', () => {
  const next = finish(changelog, '0.2.0', '2027-01-31')
  expect(next).toBe('# Changelog\n\n## Unreleased\n\n## 0.2.0 - 2027-01-31\n\n- New.\n\n## 0.1.0 - 2026-12-30\n\n- First.\n')
  expect(() => finish(next, '0.3.0', '2027-02-01')).toThrow('nothing under "Unreleased"')
})

test.each(['## Unreleased \n', '## Unreleased - soon\n', '## Unreleased\r\n'])('finish also takes the heading %j', (heading) => {
  const next = finish(changelog.replace('## Unreleased\n', heading), '0.2.0', '2027-01-31')
  expect([notes(next, 'Unreleased'), notes(next, '0.2.0'), notes(next, '0.1.0')]).toEqual(['', '- New.', '- First.'])
})
