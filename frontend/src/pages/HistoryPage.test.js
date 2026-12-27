import { mount, flushPromises } from '@vue/test-utils';
import { beforeEach, expect, it, vi } from 'vitest';
import HistoryPage from './HistoryPage.vue';
import { apiRequest } from '@/lib/api';

vi.mock('@/lib/api', () => ({ apiRequest: vi.fn() }));

beforeEach(() => {
  vi.mocked(apiRequest).mockReset().mockResolvedValue({ logs: [], total: 0 });
});

it('requests the selected log type and resets pagination', async () => {
  const wrapper = mount(HistoryPage, { global: { stubs: { RouterLink: true } } });
  await flushPromises();
  const select = wrapper.findAll('select')[1];
  for (const type of ['item', 'repairment', 'all']) {
    await select.setValue(type);
    await flushPromises();
    const path = vi.mocked(apiRequest).mock.lastCall[0];
    const params = new URLSearchParams(path.split('?')[1]);
    expect(params.get('type')).toBe(type);
    expect(params.get('page')).toBe('1');
  }
});
