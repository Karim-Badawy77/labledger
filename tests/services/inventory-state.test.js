const { normalizeItemLocation } = require('../../src/services/inventory-state');

test('normalizes an item location with an optional section and pack', () => {
  expect(normalizeItemLocation({ location: { warehouse: ' W ' } }))
    .toEqual({ warehouse: 'W', section: undefined, pack: undefined });
});

test('uses the lab for items under repair', () => {
  expect(normalizeItemLocation({ under_repairment: true, location: { warehouse: 'W' } }))
    .toEqual({ warehouse: 'lab', section: null, pack: null });
});

test('allows existing items without a location to stay unassigned', () => {
  expect(normalizeItemLocation({}, { required: false })).toBeUndefined();
  expect(() => normalizeItemLocation({})).toThrow('Warehouse is required');
  expect(() => normalizeItemLocation({ location: { section: 'S' } }, { required: false })).toThrow('Warehouse is required');
});
