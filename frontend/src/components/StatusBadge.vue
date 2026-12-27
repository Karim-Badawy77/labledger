<script setup>
defineProps({ stored: Boolean, underRepairment: Boolean });
</script>
<template><span v-if="underRepairment || stored" class="status-badge" :class="underRepairment ? 'status-badge--repairing' : 'status-badge--stored'"><span aria-hidden="true"></span>{{ underRepairment ? 'Repairing' : 'Stored' }}</span></template>
