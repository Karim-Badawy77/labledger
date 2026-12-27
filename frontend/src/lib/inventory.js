import { assetUrl } from './config';

export function normalizeSearch(value) {
  return String(value ?? '').trim().toLocaleLowerCase();
}

export function filterItems(items, criteria = {}) {
  const query = normalizeSearch(criteria.query);
  const status = criteria.status || 'all';
  const organization = normalizeSearch(criteria.organization);
  const warehouse = normalizeSearch(criteria.warehouse);
  const tag = normalizeSearch(criteria.tag);

  return items.filter((item) => {
    const searchable = [item.name, item.part_num, item.description, ...(item.owners || []), ...(item.tags || [])]
      .map(normalizeSearch)
      .join(' ');
    if (query && !searchable.includes(query)) return false;
    if (criteria.externalFieldTest && !item.has_external_field_test) return false;
    if (status === 'stored' && (!item.location?.warehouse || item.under_repairment)) return false;
    if (status === 'repairing' && !item.under_repairment) return false;
    if (organization && normalizeSearch(item.organization) !== organization) return false;
    if (warehouse && normalizeSearch(item.location?.warehouse) !== warehouse) return false;
    if (tag && !(item.tags || []).some((value) => normalizeSearch(value) === tag)) return false;
    return true;
  });
}

function sortedUnique(values) {
  return [...new Set(values.filter(Boolean))].sort((left, right) => left.localeCompare(right));
}

export function uniqueFilterOptions(items) {
  return {
    organizations: sortedUnique(items.map((item) => item.organization)),
    warehouses: sortedUnique(items.map((item) => item.location?.warehouse)),
    tags: sortedUnique(items.flatMap((item) => item.tags || []))
  };
}

export function formatLocation(item) {
  return [item?.location?.warehouse, item?.location?.section, item?.location?.pack].filter(Boolean).join(' / ') || '—';
}

export function primaryImage(item) {
  return assetUrl(item?.images?.[0]?.path || '');
}
