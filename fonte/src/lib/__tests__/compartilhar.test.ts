import { it, expect } from 'vitest'
import { inviteText, mailtoHref, parseEmails, shareLink } from '../share'
it('separa e valida os e-mails do convidado', () => {
  expect(parseEmails('Ana@cra-ba.org.br; bia@gmail.com,  ana@cra-ba.org.br\nxx@')).toEqual({ valid: ['ana@cra-ba.org.br', 'bia@gmail.com'], invalid: ['xx@'] })
})
it('monta o link e o convite com hiperlink', () => {
  expect(shareLink('resumo')).toMatch(/^https:\/\/claude\.ai\/artifact\/.+#resumo$/)
  expect(inviteText()).toContain(shareLink('completo'))
  const href = mailtoHref(['a@b.com', 'c@d.com'])
  expect(href.startsWith('mailto:a@b.com,c@d.com?subject=')).toBe(true)
  expect(decodeURIComponent(href)).toContain(shareLink('completo'))
})
