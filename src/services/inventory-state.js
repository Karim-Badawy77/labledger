const ApiError = require('../utils/api-error');

function normalizeItemLocation({ under_repairment, location }, { required = true } = {}) {
  if (under_repairment) return { warehouse: 'lab', section: null, pack: null };
  const normalized = Object.fromEntries(['warehouse', 'section', 'pack'].map((key) => [key, location?.[key]?.trim() || undefined]));
  if (normalized.warehouse) return normalized;
  if (required || normalized.section || normalized.pack) throw new ApiError(400, 'Warehouse is required');
  return undefined;
}

module.exports = { normalizeItemLocation };
