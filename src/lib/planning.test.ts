import { describe, it } from 'node:test';
import { strictEqual, deepStrictEqual } from 'node:assert';
import { estHorsPlanning, prochainesSeances, validerPlanning } from './planning';
const aff = { enfant_id: 'e', maitre_id: 'm', date_debut: '2026-11-01', date_fin: null,
  planning: [{ jour: 3, debut: '16:00', fin: '18:00' }, { jour: 6, debut: '09:00', fin: '11:00' }] };
describe('planning', () => {
  it('mercredi prévu', () => strictEqual(estHorsPlanning({ enfant_id: 'e', maitre_id: 'm', date_cours: '2026-12-02' }, [aff]), false));
  it('jeudi hors planning', () => strictEqual(estHorsPlanning({ enfant_id: 'e', maitre_id: 'm', date_cours: '2026-12-03' }, [aff]), true));
  it('sans planning pas signalé', () => strictEqual(estHorsPlanning({ enfant_id: 'e', maitre_id: 'm', date_cours: '2026-12-03' }, [{ ...aff, planning: [] }]), false));
  it('fin avant début refusée', () => strictEqual(typeof validerPlanning([{ jour: 1, debut: '18:00', fin: '16:00' }]), 'string'));
  it('prochaines séances', () => deepStrictEqual(
    prochainesSeances([aff], new Date('2026-12-02T17:00:00Z'), 7).map((s) => s.date), ['2026-12-02', '2026-12-05']));
  it('séance du jour terminée exclue', () => strictEqual(
    prochainesSeances([aff], new Date('2026-12-02T18:30:00Z'), 1).length, 0));
});
