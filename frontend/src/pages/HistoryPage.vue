<script setup>
import { computed, ref, watch } from 'vue';
import { apiRequest } from '@/lib/api';
import { formatDate } from '@/lib/dates';

const range = ref('all');
const start = ref('');
const end = ref('');
const applied = ref({});
const logs = ref([]);
const total = ref(0);
const page = ref(1);
const pageSize = ref(10);
const logType = ref('all');
const requestedPage = ref(1);
const loading = ref(false);
const error = ref('');
const rangeError = ref('');
let requestId = 0;
const pageCount = computed(() => Math.max(1, Math.ceil(total.value / pageSize.value)));

async function loadLogs(nextPage = 1) {
  const id = ++requestId;
  loading.value = true;
  error.value = '';
  requestedPage.value = nextPage;
  const params = new URLSearchParams({ page: String(nextPage), limit: String(pageSize.value), type: logType.value, ...applied.value });
  try {
    const data = await apiRequest('/api/history?' + params);
    if (id !== requestId) return;
    logs.value = data.logs;
    total.value = data.total;
    page.value = nextPage;
  } catch (failure) {
    if (id === requestId) error.value = failure.message;
  } finally {
    if (id === requestId) loading.value = false;
  }
}

function applyRange() {
  rangeError.value = '';
  const now = new Date();
  let from;
  let to = now;
  if (range.value === 'today') {
    from = new Date(now);
    from.setHours(0, 0, 0, 0);
  } else if (range.value === '24h') {
    from = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  } else if (range.value === 'week') {
    from = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  } else if (range.value === 'custom') {
    from = new Date(start.value);
    to = new Date(end.value);
    if (!start.value || !end.value || Number.isNaN(from.getTime()) || Number.isNaN(to.getTime()) || from > to) {
      rangeError.value = 'Choose a valid start and end, with the end after the start.';
      return;
    }
  }
  applied.value = from ? { from: from.toISOString(), to: to.toISOString() } : {};
  logs.value = [];
  total.value = 0;
  page.value = 1;
  loadLogs();
}

watch([pageSize, logType], () => {
  logs.value = [];
  total.value = 0;
  page.value = 1;
  loadLogs();
});

watch(range, () => {
  rangeError.value = '';
  if (range.value !== 'custom') applyRange();
});
applyRange();

function targetLink(log) {
  if (log.repairment_id) return '/repairments/' + (log.repairment_id._id || log.repairment_id);
  if (log.item_id) return '/items/' + (log.item_id._id || log.item_id);
  return null;
}

function targetName(log) {
  if (log.repairment_id) return 'Repairment · ' + (log.repairment_id.serial_num || log.repairment_id._id || log.repairment_id);
  return log.item_id?.name || 'Item · ' + (log.item_id?._id || log.item_id || 'Unavailable');
}

function valueLabel(value) {
  if (value === null || value === undefined || value === '') return 'None';
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}
</script>

<template>
  <main class="page history-page">
    <header class="page-hero page-hero--inventory">
      <div><h1>History</h1><p>Changes to items and repairments, newest first.</p></div>
    </header>
    <div class="history-workspace">
      <section class="history-filters" aria-label="Filter history">
        <label>Time range
          <select v-model="range">
            <option value="all">All time</option>
            <option value="today">Today</option>
            <option value="24h">Last 24 hours</option>
            <option value="week">Last week</option>
            <option value="custom">Specific interval</option>
          </select>
        </label>
        <label>Log type
          <select v-model="logType">
            <option value="all">All logs</option>
            <option value="item">Item logs</option>
            <option value="repairment">Repairment logs</option>
          </select>
        </label>
        <label>Logs per page
          <select v-model.number="pageSize">
            <option v-for="size in [10, 25, 50, 100]" :key="size" :value="size">{{ size }}</option>
          </select>
        </label>
        <form v-if="range === 'custom'" class="history-range" @submit.prevent="applyRange">
          <label>From <input v-model="start" type="datetime-local" required /></label>
          <label>To <input v-model="end" type="datetime-local" required /></label>
          <button class="button button--primary" type="submit">Apply interval</button>
        </form>
        <p v-if="rangeError" role="alert">{{ rangeError }}</p>
      </section>
      <p v-if="loading" role="status">Loading history…</p>
      <div v-if="error" role="alert"><p>{{ error }}</p><button class="button button--secondary" @click="loadLogs(requestedPage)">Retry</button></div>
      <p v-if="!loading && !error && !logs.length" class="muted">No logs found for this interval.</p>
      <ol v-if="logs.length" class="history-list history-page__list">
        <li v-for="log in logs" :key="log._id">
          <span class="history-dot" aria-hidden="true"></span>
          <div>
            <time :datetime="log.date">{{ formatDate(log.date) }}</time>
            <h2>{{ log.log_type === 'repairment' ? 'Repairment change' : 'Item change' }}</h2>
            <RouterLink v-if="targetLink(log)" :to="targetLink(log)">{{ targetName(log) }}</RouterLink>
            <template v-if="log.fields?.length">
              <p v-for="field in log.fields" :key="field.field_name">
                <strong>{{ field.field_name.replaceAll('_', ' ') }}</strong> · {{ valueLabel(field.from) }} → {{ valueLabel(field.to) }}
              </p>
            </template>
            <p v-else>{{ valueLabel(log.from) }} → {{ valueLabel(log.to) }}</p>
          </div>
        </li>
      </ol>
      <nav class="history-pagination" aria-label="History pagination">
        <div class="history-pagination__pages">
          <button class="button button--secondary" :disabled="loading || page <= 1" @click="loadLogs(page - 1)">Previous</button>
          <span aria-live="polite">Page {{ page }} of {{ pageCount }}</span>
          <button class="button button--secondary" :disabled="loading || page >= pageCount" @click="loadLogs(page + 1)">Next</button>
        </div>
      </nav>
    </div>
  </main>
</template>
