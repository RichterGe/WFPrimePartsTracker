import { describe, expect, it } from 'vitest';
import {
  classifyEquipmentSource,
  transformEquipmentCatalog,
} from '../../scripts/lib/transformEquipment.mjs';

describe('transformEquipmentCatalog', () => {
  it('classifies adversary, variant, syndicate, and modular sources accurately', () => {
    expect(classifyEquipmentSource({ name: 'Kuva Sobek' }, 'Primary', false, [])).toEqual({
      sourceTags: ['adversary'],
      sourceLabel: 'Kuva Lich',
    });
    expect(classifyEquipmentSource({ name: 'Tenet Plinx' }, 'Secondary', false, [])).toEqual({
      sourceTags: ['adversary'],
      sourceLabel: 'Sister of Parvos',
    });
    expect(classifyEquipmentSource({ name: 'Coda Hema' }, 'Primary', false, [])).toEqual({
      sourceTags: ['adversary'],
      sourceLabel: 'Technocyte Coda',
    });
    expect(
      classifyEquipmentSource(
        { name: 'Secura Lecta' },
        'Melee',
        false,
        [{ location: 'The Perrin Sequence, Partner', chance: 100 }],
      ),
    ).toEqual({
      sourceTags: ['syndicate', 'drops'],
      sourceLabel: 'The Perrin Sequence',
    });
    expect(classifyEquipmentSource({ name: 'Braton Vandal' }, 'Primary', true, [])).toEqual({
      sourceTags: ['variant', 'drops'],
      sourceLabel: 'Vandal',
    });
    expect(classifyEquipmentSource({ name: 'Sirocco' }, 'Amp', false, [])).toEqual({
      sourceTags: ['modular'],
      sourceLabel: 'Drifter / Amp',
    });
  });

  it('includes modular items, excludes Primes & resources, deduplicates Grimoire, and skips BP-only pills', () => {
    const eq = transformEquipmentCatalog({
      generatedAt: '2026-12-27T00:00:00.000Z',
      categoryItems: {
        Warframes: [
          {
            uniqueName: '/Lotus/Powersuits/Ash/AshPrime',
            name: 'Ash Prime',
            type: 'Warframe',
            masterable: true,
          },
          {
            uniqueName: '/Lotus/Powersuits/Dante',
            name: 'Dante',
            type: 'Warframe',
            masterable: true,
            components: [
              { uniqueName: '/Lotus/Recipes/DanteBP', itemCount: 1 },
              { uniqueName: '/Lotus/Recipes/DanteChassis', itemCount: 1 },
              { uniqueName: '/Lotus/Items/OrokinCell', itemCount: 3 },
            ],
          },
          {
            uniqueName: '/Lotus/Powersuits/Voidrig',
            name: 'Voidrig',
            type: 'Necramech',
            masterable: true,
          },
        ],
        Primary: [
          {
            uniqueName: '/Lotus/Weapons/KuvaSobek',
            name: 'Kuva Sobek',
            type: 'Shotgun',
            masterable: true,
            components: [{ uniqueName: '/Lotus/Recipes/KuvaSobekBP', itemCount: 1 }],
          },
        ],
        Secondary: [
          {
            uniqueName: '/Lotus/Weapons/GrimoireDoppel',
            name: 'Grimoire',
            type: 'Pistol',
            masterable: true,
          },
          {
            uniqueName: '/Lotus/Weapons/GrimoireReal',
            name: 'Grimoire',
            type: 'Pistol',
            masterable: true,
            components: [
              { uniqueName: '/Lotus/Recipes/GrimBP', itemCount: 1 },
              { uniqueName: '/Lotus/Recipes/GrimPart', itemCount: 1 },
            ],
          },
        ],
        Melee: [
          {
            uniqueName: '/Lotus/Weapons/Zaw/Balla',
            name: 'Balla',
            type: 'Zaw Component',
            masterable: true,
          },
          {
            uniqueName: '/Lotus/Weapons/Zaw/BallaNon',
            name: 'Balla',
            type: 'Zaw Component',
            masterable: false,
          },
        ],
        Misc: [
          {
            uniqueName: '/Lotus/Vehicles/Feverspine',
            name: 'Feverspine',
            type: 'K-Drive Component',
            masterable: true,
          },
          {
            uniqueName: '/Lotus/Weapons/Infested/Pistols/InfKitGun/Barrels/InfBarrelEgg/InfModularBarrelEggPart',
            name: 'Sporelacer',
            type: 'Pistol',
            masterable: false,
          },
          {
            uniqueName: '/Lotus/Weapons/Sentients/OperatorAmplifiers/Set1/Barrel/SentAmpSet1BarrelPartA',
            name: 'Raplak Prism',
            type: 'Amp',
            masterable: false,
          },
        ],
      },
      components: [
        { uniqueName: '/Lotus/Recipes/DanteBP', name: 'Blueprint', drops: [{ location: 'Deimos/Armatus', chance: 6.82 }] },
        { uniqueName: '/Lotus/Recipes/DanteChassis', name: 'Chassis', drops: [{ location: 'Deimos/Armatus', chance: 4.55 }] },
        { uniqueName: '/Lotus/Recipes/KuvaSobekBP', name: 'Blueprint', drops: [] },
        { uniqueName: '/Lotus/Recipes/GrimBP', name: 'Blueprint', drops: [] },
        { uniqueName: '/Lotus/Recipes/GrimPart', name: 'Handle', drops: [] },
      ],
    });

    const names = eq.items.map((i: { name: string }) => i.name);
    expect(names).toEqual([
      'Balla',
      'Dante',
      'Feverspine',
      'Grimoire',
      'Kuva Sobek',
      'Raplak Prism',
      'Sporelacer',
      'Voidrig',
    ]);

    const dante = eq.items.find((i: { name: string }) => i.name === 'Dante')!;
    expect(dante.parts.map((p: { name: string }) => p.name)).toEqual(['Blueprint', 'Chassis']);
    expect(dante.sourceTags).toContain('drops');

    const kuva = eq.items.find((i: { name: string }) => i.name === 'Kuva Sobek')!;
    expect(kuva.parts).toEqual([]);
    expect(kuva.sourceLabel).toBe('Kuva Lich');

    const grim = eq.items.find((i: { name: string }) => i.name === 'Grimoire')!;
    expect(grim.id).toBe('/Lotus/Weapons/GrimoireReal');

    const spore = eq.items.find((i: { name: string }) => i.name === 'Sporelacer')!;
    expect(spore.category).toBe('Kitgun');
    expect(spore.wikiUrl).toBe('https://wiki.warframe.com/w/Sporelacer');
  });
});
