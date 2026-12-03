import { describe, it } from 'node:test';
import { strictEqual, match } from 'node:assert';
import { validerSaisieManuelle, estDureeTresCourte } from './pointage-rules';
const now = new Date('2026-12-03T10:00:00Z');
describe('saisie manuelle', () => {
  it('refuse une fin future', () => match(validerSaisieManuelle('2026-12-03', '09:00', '10:30', now) ?? '', /futur/));
  it('accepte une fin passée', () => strictEqual(validerSaisieManuelle('2026-12-03', '08:00', '09:30', now), null));
  it('accepte il y a 7 jours', () => strictEqual(validerSaisieManuelle('2026-11-26', '16:00', '18:00', now), null));
  it('refuse il y a 8 jours', () => match(validerSaisieManuelle('2026-11-25', '16:00', '18:00', now) ?? '', /7 derniers/));
});
describe('durée très courte', () => {
  it('29 min signalé', () => strictEqual(estDureeTresCourte('2026-12-03T10:00:00Z', '2026-12-03T10:29:00Z'), true));
  it('30 min non signalé', () => strictEqual(estDureeTresCourte('2026-12-03T10:00:00Z', '2026-12-03T10:30:00Z'), false));
});
