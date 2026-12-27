import { describe, expect, it } from 'vitest';
import {
  aggregateAvailability,
  deriveRarityFromIntactChance,
  transformCatalog,
} from '../../scripts/lib/transformCatalog.mjs';

describe('transformCatalog', () => {
  it('derives rarity strictly from Intact drop chance', () => {
    expect(deriveRarityFromIntactChance(25.33)).toBe('Common');
    expect(deriveRarityFromIntactChance(20)).toBe('Common');
    expect(deriveRarityFromIntactChance(11)).toBe('Uncommon');
    expect(deriveRarityFromIntactChance(5)).toBe('Uncommon');
    expect(deriveRarityFromIntactChance(2)).toBe('Rare');
    expect(deriveRarityFromIntactChance(1.5)).toBe('Rare');
  });

  it('aggregates item availability cleanly', () => {
    expect(aggregateAvailability(['unvaulted', 'unvaulted'])).toBe('unvaulted');
    expect(aggregateAvailability(['unvaulted', 'resurgence'])).toBe('resurgence');
    expect(aggregateAvailability(['resurgence', 'resurgence'])).toBe('resurgence');
    expect(aggregateAvailability(['unvaulted', 'vaulted'])).toBe('vaulted');
    expect(aggregateAvailability(['resurgence', 'vaulted'])).toBe('vaulted');
    expect(aggregateAvailability([])).toBe('vaulted');
  });

  it('joins Blueprint->Component fallback, aggregates duplicates, and detects resurgence', () => {
    const catalog = transformCatalog({
      generatedAt: '2026-12-27T00:00:00.000Z',
      categoryItems: {
        Warframes: [
          {
            uniqueName: '/Lotus/Powersuits/Test/TestPrime',
            name: 'Test Prime',
            type: 'Warframe',
            masteryReq: 0,
            vaulted: true, // intentionally misleading
            components: [
              { uniqueName: '/Lotus/Types/Recipes/TestPrimeBlueprint', itemCount: 1 },
              { uniqueName: '/Lotus/Types/Recipes/TestPrimeSystemsComponent', itemCount: 1 },
              { uniqueName: '/Lotus/Types/Items/MiscItems/OrokinCell', itemCount: 5 },
            ],
          },
          {
            uniqueName: '/Lotus/Powersuits/Excal/ExcaliburPrime',
            name: 'Excalibur Prime',
            type: 'Warframe',
            components: [], // Founders exclusive: should be filtered out
          },
        ],
        Secondary: [
          {
            uniqueName: '/Lotus/Weapons/Test/VastoPrime',
            name: 'Vasto Prime',
            type: 'Pistol',
            components: [{ uniqueName: '/Lotus/Types/Recipes/VastoPrimeBarrel', itemCount: 1 }],
          },
          {
            uniqueName: '/Lotus/Weapons/Test/AkvastoPrime',
            name: 'Akvasto Prime',
            type: 'Pistol',
            components: [
              { uniqueName: '/Lotus/Types/Recipes/AkvastoPrimeBlueprint', itemCount: 1 },
              { uniqueName: '/Lotus/Weapons/Test/VastoPrime', itemCount: 1 },
              { uniqueName: '/Lotus/Weapons/Test/VastoPrime', itemCount: 1 },
            ],
          },
        ],
      },
      components: [
        { uniqueName: '/Lotus/Types/Recipes/TestPrimeBlueprint', name: 'Blueprint', ducats: 100 },
        { uniqueName: '/Lotus/Types/Recipes/TestPrimeSystemsComponent', name: 'Systems', ducats: 15 },
        { uniqueName: '/Lotus/Types/Recipes/VastoPrimeBarrel', name: 'Barrel', ducats: 15 },
        { uniqueName: '/Lotus/Types/Recipes/AkvastoPrimeBlueprint', name: 'Blueprint', ducats: 100 },
      ],
      relics: [
        {
          uniqueName: '/Lotus/Types/Game/Projections/T4TestA1Bronze',
          name: 'Axi A1 Intact',
          drops: [{ location: 'Lua/Apollo (Disruption)', chance: 14.29 }],
          rewards: [
            {
              chance: 2,
              rarity: 'Uncommon', // misleading upstream label
              item: {
                uniqueName: '/Lotus/Types/Recipes/TestPrimeBlueprint',
                name: 'Test Prime Blueprint',
                warframeMarket: { urlName: 'test_prime_blueprint' },
              },
            },
            {
              chance: 25.33,
              rarity: 'Uncommon', // misleading upstream label
              item: {
                uniqueName: '/Lotus/Types/Recipes/TestPrimeSystemsBlueprint', // Blueprint->Component fallback!
                name: 'Test Prime Systems Blueprint',
              },
            },
            {
              chance: 25.33,
              item: {
                uniqueName: '/Lotus/Types/Recipes/VastoPrimeBarrel',
                name: 'Vasto Prime Barrel',
              },
            },
          ],
        },
        {
          uniqueName: '/Lotus/Types/Game/Projections/T1ResurgenceB2Bronze',
          name: 'Lith B2 Intact',
          drops: [],
          rewards: [
            {
              chance: 2,
              item: {
                uniqueName: '/Lotus/Types/Recipes/AkvastoPrimeBlueprint',
                name: 'Akvasto Prime Blueprint',
              },
            },
          ],
        },
      ],
      vaultTrader: {
        expiry: '2027-01-07T00:00:00.000Z',
        inventory: [
          {
            uniqueName: '/Lotus/StoreItems/Types/Game/Projections/T1ResurgenceB2Bronze',
          },
        ],
      },
    });

    // Excalibur Prime filtered out
    expect(catalog.items.map((i: { name: string }) => i.name)).toEqual([
      'Akvasto Prime',
      'Test Prime',
      'Vasto Prime',
    ]);

    const testPrime = catalog.items.find((i: { name: string }) => i.name === 'Test Prime')!;
    expect(testPrime).toBeDefined();
    expect(testPrime.availability).toBe('unvaulted');
    expect(testPrime.parts).toHaveLength(2); // Orokin Cell excluded
    expect(testPrime.parts[0].name).toBe('Blueprint');
    expect(testPrime.parts[0].rarity).toBe('Rare');
    expect((testPrime.parts[0] as { marketSlug?: string }).marketSlug).toBe('test_prime_blueprint');
    expect(testPrime.parts[1].name).toBe('Systems');
    expect(testPrime.parts[1].rarity).toBe('Common');
    expect(testPrime.parts[1].relics[0].relicId).toBe('Axi A1');

    const akvasto = catalog.items.find((i: { name: string }) => i.name === 'Akvasto Prime')!;
    expect(akvasto).toBeDefined();
    expect(akvasto.availability).toBe('resurgence');
    const vastoPart = akvasto.parts.find((p: { name: string }) => p.name === 'Vasto Prime')!;
    expect(vastoPart).toBeDefined();
    expect(vastoPart.required).toBe(2);
    expect(vastoPart.subItemId).toBe('/Lotus/Weapons/Test/VastoPrime');
    expect(vastoPart.availability).toBe('unvaulted');

    expect(catalog.relics['Lith B2'].status).toBe('resurgence');
    expect(catalog.relics['Axi A1'].status).toBe('unvaulted');
  });
});
