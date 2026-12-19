// Tests de l'accord au féminin.
import { describe, expect, it } from 'vitest';
import { accorder, accorderTexte, masculinNormalise } from './genre';

describe('genre', () => {
  it('féminise une vocation et une particularité', () => {
    expect(accorder('Chasseur de Trésors', 'f')).toBe('Chasseuse de Trésors');
    expect(accorder('Érudit', 'f')).toBe('Érudite');
    expect(accorder('Fier', 'f')).toBe('Fière');
  });
  it('garde les noms identiques et les saisies libres', () => {
    expect(accorder('Capitaine', 'f')).toBe('Capitaine');
    expect(accorder('Mon surnom', 'f')).toBe('Mon surnom');
  });
  it('revient au masculin, précision comprise', () => {
    expect(accorder('Championne', 'm')).toBe('Champion');
    expect(accorder('Brutale (test)', 'm')).toBe('Brutal (test)');
  });
  it('accorde un champ à plusieurs éléments', () => {
    expect(accorderTexte('Beau, Courageux, Vue perçante, Au choix', 'f')).toBe('Belle, Courageuse, Vue perçante, Au choix');
    expect(accorderTexte('Belle, Fière', 'm')).toBe('Beau, Fier');
  });
  it('écrit au non genré', () => {
    expect(accorder('Érudit', 'n')).toBe('Érudit·e');
    expect(accorder('Chasseur de Trésors', 'n')).toBe('Chasseur·se de Trésors');
    expect(accorder('Courageuse', 'n')).toBe('Courageux·se');
    expect(accorder('Beau', 'n')).toBe('Beau·belle');
    expect(accorder('Capitaine', 'n')).toBe('Capitaine');
    expect(accorder('Fier·ère', 'm')).toBe('Fier');
    expect(accorderTexte('Brutale, Messagère', 'n')).toBe('Brutal·e, Messager·ère');
  });
  it('compare au masculin', () => {
    expect(masculinNormalise('Messagère')).toBe('messager');
    expect(masculinNormalise('Messager')).toBe('messager');
    expect(masculinNormalise('Messager·ère')).toBe('messager');
  });
});
