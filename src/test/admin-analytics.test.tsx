import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import AdminAnalytics from '@/admin/AdminAnalytics';
import { storage } from '@/lib/storage';

vi.mock('@/context/StoreContext', () => ({
  useStore: () => ({ currency: 'NGN', format: (amount: number) => `NGN ${amount.toLocaleString()}` }),
}));

const response = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });

function renderAnalytics() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={['/admin/analytics/sales']}>
        <Routes><Route path="/admin/analytics/:report" element={<AdminAnalytics />} /></Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('admin analytics', () => {
  beforeEach(() => {
    storage.adminToken = 'staff-report-token';
  });

  it('loads the protected sales report and renders its series', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(response({
      range: { from: '2026-12-01', to: '2026-12-04', days: 4, previous: null },
      data: { currency: 'NGN', group: 'day', series: { labels: ['2026-12-01'], current: { orders: [2], gross: [1550000], net: [1500000] } }, totals: { current: { orders: 2, gross: 1550000 } } },
    }));

    renderAnalytics();

    expect(await screen.findByText('Sales trend')).toBeTruthy();
    expect(screen.getAllByText('NGN 1,550,000').length).toBeGreaterThan(0);
    expect((fetchMock.mock.calls[0][1]?.headers as Record<string, string>).Authorization).toBe('Bearer staff-report-token');
    expect(String(fetchMock.mock.calls[0][0])).toContain('/admin/analytics/sales?');
  });

  it('rejects a date range whose start is after its end', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(response({ data: {} }));
    renderAnalytics();
    await screen.findByRole('heading', { name: 'Analytics' });

    fireEvent.change(screen.getByLabelText('From'), { target: { value: '2026-12-04' } });
    fireEvent.change(screen.getByLabelText('To'), { target: { value: '2026-12-01' } });
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));

    expect(screen.getByRole('alert').textContent).toContain('start date must be on or before');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
