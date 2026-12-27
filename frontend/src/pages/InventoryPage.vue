<script setup>
import { computed, reactive, ref } from 'vue';
import FeedbackMessage from '@/components/FeedbackMessage.vue';
import InventoryCard from '@/features/inventory/InventoryCard.vue';
import { fetchItems } from '@/lib/api';
import { filterItems, uniqueFilterOptions } from '@/lib/inventory';

const items = ref([]);
const loading = ref(false);
const error = ref('');
const filtersOpen = ref(false);
const inventoryView = ref(localStorage.getItem('inventory-view') === 'list' ? 'list' : 'grid');
const criteria = reactive({ query: '', status: 'all', organization: '', warehouse: '', tag: '', externalFieldTest: false });
const pageSize = ref(15);
const page = ref(1);
const total = ref(0);
const submitted = ref(false);
const submittedQuery = ref('');

const options = computed(() => uniqueFilterOptions(items.value));
const visibleItems = computed(() => filterItems(items.value, { ...criteria, query: '' }));
const pageCount = computed(() => Math.max(1, Math.ceil(total.value / pageSize.value)));
const filtersActive = computed(() => criteria.organization || criteria.warehouse || criteria.tag || criteria.externalFieldTest);

async function loadItems(nextPage = page.value) {
  if (loading.value) return;
  page.value = nextPage;
  loading.value = true;
  error.value = '';
  try {
    const data = await fetchItems({ page: page.value, limit: pageSize.value, query: submittedQuery.value });
    items.value = data?.items || [];
    total.value = data?.total || 0;
    submitted.value = true;
  } catch (loadError) {
    error.value = loadError.message;
  } finally {
    loading.value = false;
  }
}

function searchItems() {
  if (loading.value) return;
  submittedQuery.value = criteria.query.trim();
  loadItems(1);
}

function changePageSize() {
  if (submitted.value) loadItems(1);
}

function clearFilters() {
  Object.assign(criteria, { query: '', status: 'all', organization: '', warehouse: '', tag: '', externalFieldTest: false });
  if (submitted.value) searchItems();
}

function setInventoryView(view) {
  inventoryView.value = view;
  localStorage.setItem('inventory-view', view);
}

</script>

<template>
  <main class="page inventory-page">
    <header class="page-hero page-hero--inventory">
      <div><h1>Inventory</h1><p v-if="submitted">{{ total }} active inventory item{{ total === 1 ? '' : 's' }}</p><p v-else>Search and browse inventory</p></div>
      <RouterLink class="button button--lime hero-add" to="/items/new">Add item</RouterLink>
    </header>

    <section class="browse-tools" aria-label="Inventory search and filters">
      <form class="inventory-search" @submit.prevent="searchItems">
        <label class="search-box"><svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="6"/><path d="m16 16 4 4"/></svg><input v-model="criteria.query" aria-label="Search inventory" placeholder="Search name, part number, unit owner, tag…"></label>
        <button class="button button--primary" type="submit" :disabled="loading">{{ loading ? 'Searching…' : 'Search' }}</button>
      </form>
      <div class="quick-filters" aria-label="Status filter">
        <button v-for="status in ['all', 'stored', 'repairing']" :key="status" type="button" :data-status="status" :aria-pressed="criteria.status === status" :class="{ active: criteria.status === status }" @click="criteria.status = status">{{ status }}</button>
        <button type="button" :class="{ active: filtersActive }" :aria-expanded="filtersOpen" @click="filtersOpen = !filtersOpen">Filters <span aria-hidden="true">{{ filtersOpen ? '−' : '+' }}</span></button>
      </div>
      <div v-if="filtersOpen" class="advanced-filters">
        <label><span>Organization</span><select v-model="criteria.organization"><option value="">All organizations</option><option v-for="value in options.organizations" :key="value">{{ value }}</option></select></label>
        <label><span>Warehouse</span><select v-model="criteria.warehouse"><option value="">All warehouses</option><option v-for="value in options.warehouses" :key="value">{{ value }}</option></select></label>
        <label><span>Tag</span><select v-model="criteria.tag"><option value="">All tags</option><option v-for="value in options.tags" :key="value">{{ value }}</option></select></label>
        <label class="checkbox-field"><input v-model="criteria.externalFieldTest" type="checkbox">External field test</label>
        <button type="button" class="text-button" @click="clearFilters">Clear all</button>
      </div>
    </section>

    <FeedbackMessage v-if="error" :message="error" />
    <div v-if="error" class="state-panel"><button class="button button--primary" data-testid="retry-inventory" @click="loadItems()">Try again</button></div>
    <div v-else-if="loading" class="inventory-grid" aria-label="Loading inventory">
      <div v-for="index in 4" :key="index" class="card-skeleton"><span></span><span></span></div>
    </div>
    <section v-else-if="!submitted" class="state-panel state-panel--empty">
      <h2>Search the inventory</h2>
      <p>Enter a search term or select Search to browse all items.</p>
    </section>
    <section v-else aria-live="polite">
      <div class="results-row">
        <strong>{{ total }} result{{ total === 1 ? '' : 's' }}</strong>
        <label class="page-size-control">Items per page
          <select v-model.number="pageSize" aria-label="Items per page" @change="changePageSize">
            <option v-for="size in [15, 30, 50, 100]" :key="size" :value="size">{{ size }}</option>
          </select>
        </label>
        <div class="view-toggle" role="group" aria-label="Item view">
          <button type="button" data-view="grid" :aria-pressed="inventoryView === 'grid'" :class="{ active: inventoryView === 'grid' }" @click="setInventoryView('grid')">Grid</button>
          <button type="button" data-view="list" :aria-pressed="inventoryView === 'list'" :class="{ active: inventoryView === 'list' }" @click="setInventoryView('list')">List</button>
        </div>
      </div>
      <div v-if="visibleItems.length" data-testid="inventory-items" :class="inventoryView === 'grid' ? 'inventory-grid' : 'inventory-list'">
        <InventoryCard v-for="item in visibleItems" :key="item._id" :item="item" :view="inventoryView" />
      </div>
      <div v-else class="state-panel">
        <h2>No items match</h2>
        <p>Try another search or clear your filters.</p>
        <button class="button button--ghost" @click="clearFilters">Clear filters</button>
      </div>
      <nav v-if="pageCount > 1" class="inventory-pagination" aria-label="Inventory pagination">
        <button class="button button--secondary" :disabled="page <= 1 || loading" @click="loadItems(page - 1)">Previous</button>
        <span aria-live="polite">Page {{ page }} of {{ pageCount }}</span>
        <button class="button button--secondary" :disabled="page >= pageCount || loading" @click="loadItems(page + 1)">Next</button>
      </nav>
    </section>
  </main>
</template>
