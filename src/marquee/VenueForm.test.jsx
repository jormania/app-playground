// @vitest-environment happy-dom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react';
import VenueForm from './VenueForm.jsx';

afterEach(cleanup);

/**
 * "Test source" (§9.98): one bounded read before a venue is saved, so a site
 * that cannot be read is found out at the door rather than at 3 a.m.
 */

const report = (level, over = {}) => ({
  status: level === 'no' ? 'unreachable' : 'ok', kind: level === 'no' ? 'bot-check' : null,
  http: level === 'no' ? 403 : 200, ms: 900, requests: 1,
  events: level === 'no' ? 0 : 12, parsed: level === 'no' ? 0 : 12,
  reader: { id: 'excelsior', generic: false, minItems: 3 },
  quality: { coverage: { time: 100, image: 100, price: 100, link: 100 } },
  samples: [], trust: { level, reasons: level === 'no' ? ['The site answered with a bot check.'] : [] },
  detail: level === 'no' ? 'The site answered with a bot check.' : null,
  ...over,
});

function setup({ onTest = vi.fn(), onSave = vi.fn().mockResolvedValue({}), venue = null } = {}) {
  render(<VenueForm open venue={venue} existing={[]} onTest={onTest} onSave={onSave} onClose={vi.fn()} />);
  return { onTest, onSave };
}

const typeUrl = (url) => fireEvent.change(screen.getByLabelText(/Programme page URL/), { target: { value: url } });

describe('VenueForm — Test source', () => {
  it('offers the test only once a reader matches the URL', () => {
    setup();
    expect(screen.queryByRole('button', { name: 'Test source' })).toBeNull();
    typeUrl('https://teatrul-excelsior.ro/program/');
    expect(screen.getByRole('button', { name: 'Test source' })).toBeTruthy();
  });

  it('shows the report, and a readable venue is added as usual', async () => {
    const { onTest, onSave } = setup({ onTest: vi.fn().mockResolvedValue(report('ready')) });
    typeUrl('https://teatrul-excelsior.ro/program/');
    fireEvent.click(screen.getByRole('button', { name: 'Test source' }));
    expect(await screen.findByText(/Readable — fine to monitor/)).toBeTruthy();
    expect(onTest).toHaveBeenCalledWith(expect.objectContaining({ adapter: 'excelsior' }));
    fireEvent.click(screen.getByRole('button', { name: 'Add venue' }));
    await waitFor(() => expect(onSave).toHaveBeenCalled());
    expect(onSave.mock.calls[0][0].status).not.toBe('paused');
  });

  it('adds an unreadable new venue paused, and says so first', async () => {
    const { onSave } = setup({ onTest: vi.fn().mockResolvedValue(report('no')) });
    typeUrl('https://teatrul-excelsior.ro/program/');
    fireEvent.click(screen.getByRole('button', { name: 'Test source' }));
    expect(await screen.findByText(/Not readable from here/)).toBeTruthy();
    expect(screen.getByText(/It will be added paused/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Add paused' }));
    await waitFor(() => expect(onSave).toHaveBeenCalled());
    expect(onSave.mock.calls[0][0].status).toBe('paused');
  });

  it('forgets the result when the URL changes', async () => {
    setup({ onTest: vi.fn().mockResolvedValue(report('no')) });
    typeUrl('https://teatrul-excelsior.ro/program/');
    fireEvent.click(screen.getByRole('button', { name: 'Test source' }));
    expect(await screen.findByText(/Not readable from here/)).toBeTruthy();
    typeUrl('https://teatrul-excelsior.ro/program/?x=1');
    expect(screen.queryByText(/Not readable from here/)).toBeNull();
    expect(screen.getByRole('button', { name: 'Add venue' })).toBeTruthy();
  });

  it('never pauses a venue being edited because of a test', async () => {
    const venue = { id: 'v1', name: 'Excelsior', url: 'https://teatrul-excelsior.ro/program/', adapter: 'excelsior', status: 'active' };
    const { onSave } = setup({ venue, onTest: vi.fn().mockResolvedValue(report('no')) });
    fireEvent.click(screen.getByRole('button', { name: 'Test source' }));
    expect(await screen.findByText(/Not readable from here/)).toBeTruthy();
    expect(screen.queryByText(/It will be added paused/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(onSave).toHaveBeenCalled());
    expect(onSave.mock.calls[0][0].status).toBe('active');
  });

  it('reports a test that could not run', async () => {
    setup({ onTest: vi.fn().mockRejectedValue(new Error('The test could not run (502).')) });
    typeUrl('https://teatrul-excelsior.ro/program/');
    fireEvent.click(screen.getByRole('button', { name: 'Test source' }));
    expect((await screen.findByRole('alert')).textContent).toMatch(/502/);
  });

  it('has no test button without a test handler (demo)', () => {
    render(<VenueForm open venue={null} existing={[]} onSave={vi.fn()} onClose={vi.fn()} />);
    typeUrl('https://teatrul-excelsior.ro/program/');
    expect(screen.queryByRole('button', { name: 'Test source' })).toBeNull();
  });
});
