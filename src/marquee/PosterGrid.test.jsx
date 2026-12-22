// @vitest-environment happy-dom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import PosterGrid from './PosterGrid.jsx';
import { toProductions, changedKeyMap } from './programme.js';

afterEach(cleanup);

const event = (over = {}) => ({
  key: 'k',
  venue: 'Teatrul Excelsior',
  title: 'Tomcat',
  date: '2026-09-23',
  time: '20:00',
  ticketState: 'none',
  hall: null,
  link: null,
  image: null,
  price: null,
  ...over,
});

describe('PosterGrid', () => {
  it('renders one tile per production', () => {
    const days = toProductions([event(), event({ key: 'k2', title: 'Solaris', date: '2026-09-24' })]);
    render(<PosterGrid productions={days} triage={{}} changedKeys={new Map()} onOpen={() => {}} onIgnore={() => {}} />);
    expect(screen.getByText('Tomcat')).toBeTruthy();
    expect(screen.getByText('Solaris')).toBeTruthy();
  });

  it('shows the sold-out band only once EVERY showing is sold out', () => {
    const soldOut = toProductions([event({ ticketState: 'sold-out' })]);
    const { rerender, container } = render(
      <PosterGrid productions={soldOut} triage={{}} changedKeys={new Map()} onOpen={() => {}} onIgnore={() => {}} />,
    );
    expect(container.querySelector('.poster-tile__soldout')).toBeTruthy();

    const mixed = toProductions([
      event({ key: 'a', ticketState: 'sold-out' }),
      event({ key: 'b', ticketState: 'open', date: '2026-09-24' }),
    ]);
    rerender(<PosterGrid productions={mixed} triage={{}} changedKeys={new Map()} onOpen={() => {}} onIgnore={() => {}} />);
    expect(container.querySelector('.poster-tile__soldout')).toBeNull();
  });

  it('clicking the cover opens its page; clicking × hides it, without opening it', () => {
    const onOpen = vi.fn();
    const onIgnore = vi.fn();
    const days = toProductions([event()]);
    render(<PosterGrid productions={days} triage={{}} changedKeys={new Map()} onOpen={onOpen} onIgnore={onIgnore} />);

    fireEvent.click(screen.getByRole('button', { name: 'Tomcat' }));
    expect(onOpen).toHaveBeenCalledTimes(1);
    expect(onIgnore).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Hide Tomcat' }));
    expect(onIgnore).toHaveBeenCalledTimes(1);
    expect(onOpen).toHaveBeenCalledTimes(1);
  });

  it('carries the same change badge the list view uses', () => {
    const days = toProductions([event()]);
    const changedKeys = changedKeyMap([{ kind: 'tickets-opened', key: 'k' }]);
    const { container } = render(
      <PosterGrid productions={days} triage={{}} changedKeys={changedKeys} onOpen={() => {}} onIgnore={() => {}} />,
    );
    expect(container.querySelector('.poster-tile--changed-tickets-opened')).toBeTruthy();
    expect(screen.getByText('tickets on sale')).toBeTruthy();
  });
});
