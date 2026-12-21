// @vitest-environment happy-dom
// The feedback pass (2026-12-21): each action answers in one status line, with
// Undo where it can be taken back; venue-row buttons name their venue; a first
// visit gets one card.
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, cleanup, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from './App.jsx';

afterEach(() => { cleanup(); localStorage.clear(); vi.unstubAllGlobals(); });

const show = {
  key: 'excelsior:2099-01-01T20:00:demo-show',
  venue: 'Teatrul Excelsior',
  title: 'Demo Show',
  date: '2099-01-01',
  time: '20:00',
  ticketState: 'open',
};

function stubScan() {
  vi.stubGlobal('fetch', vi.fn(async () => ({
    ok: true,
    json: async () => ({
      scannedAt: new Date().toISOString(),
      venues: [{ venue: 'Teatrul Excelsior', status: 'ok', events: [show] }],
      events: [show],
    }),
  })));
}

describe('status line', () => {
  it('a check reports what it read', async () => {
    const user = userEvent.setup();
    stubScan();
    render(<App />);
    await user.click(screen.getByRole('button', { name: 'Check venues' }));
    expect(await screen.findByText(/^Checked 1 venue — 1 showing\./)).toBeTruthy();
  });

  it('ignoring says so, and Undo brings the production back', async () => {
    const user = userEvent.setup();
    stubScan();
    render(<App />);
    await user.click(screen.getByRole('button', { name: 'Check venues' }));
    const card = (await screen.findByText('Demo Show')).closest('article');
    await user.click(within(card).getByRole('button', { name: 'Ignore' }));
    expect(await screen.findByText(/Ignored “Demo Show” — hidden from the programme\./)).toBeTruthy();
    await waitFor(() => expect(screen.queryByText('Demo Show', { selector: 'article *' })).toBeNull());
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    expect(await screen.findByText('Demo Show', { selector: 'article *' })).toBeTruthy();
  });

  it('pausing a venue says so, and Undo resumes it', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(await screen.findByRole('button', { name: /^Venues/ }));
    await user.click(await screen.findByRole('button', { name: 'Pause Teatrul Excelsior' }));
    expect(await screen.findByText(/Paused Teatrul Excelsior — skipped on each check\./)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Resume Teatrul Excelsior' })).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    expect(await screen.findByRole('button', { name: 'Pause Teatrul Excelsior' })).toBeTruthy();
  });

  it('removing a venue can be undone, bringing back the same venue', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(await screen.findByRole('button', { name: /^Venues/ }));
    await user.click(await screen.findByRole('button', { name: 'Remove Teatrul Excelsior' }));
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Remove' }));
    expect(await screen.findByText('Removed Teatrul Excelsior.')).toBeTruthy();
    expect(screen.queryByText('Teatrul Excelsior')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    expect(await screen.findByText('Teatrul Excelsior is back.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Remove Teatrul Excelsior' })).toBeTruthy();
  });

  it('a new message replaces the last rather than stacking', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(await screen.findByRole('button', { name: /^Venues/ }));
    await user.click(await screen.findByRole('button', { name: 'Pause Teatrul Excelsior' }));
    await screen.findByText(/Paused Teatrul Excelsior/);
    await user.click(await screen.findByRole('button', { name: 'Pause Teatrul Unteatru' }));
    await screen.findByText(/Paused Teatrul Unteatru/);
    expect(screen.queryByText(/Paused Teatrul Excelsior/)).toBeNull();
  });
});

describe('first visit', () => {
  it('a card explains the app, once', async () => {
    const user = userEvent.setup();
    render(<App />);
    const card = await screen.findByRole('region', { name: 'How it works' });
    await user.click(within(card).getByRole('button', { name: 'Got it' }));
    expect(screen.queryByRole('region', { name: 'How it works' })).toBeNull();
    cleanup();
    render(<App />);
    expect(screen.queryByRole('region', { name: 'How it works' })).toBeNull();
  });
});
