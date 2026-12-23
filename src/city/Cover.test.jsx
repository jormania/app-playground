// @vitest-environment happy-dom
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { Cover, EventHead, isStock, pictureUrl } from './Cover.jsx';

afterEach(cleanup);

const img = () => document.querySelector('img');
const placeholder = () => document.querySelector('.ct-tile');

describe('pictureUrl', () => {
  it('leaves the first attempt completely alone', () => {
    // Every other venue's posters load first time; none of them get rewritten,
    // so none of them lose their cacheability to this.
    expect(pictureUrl('https://cndb.ro/a.jpg', 0)).toBe('https://cndb.ro/a.jpg');
    expect(pictureUrl('https://cndb.ro/a.jpg', -1)).toBe('https://cndb.ro/a.jpg');
  });

  it('busts the cache on a retry, or the retry is not a retry', () => {
    // The browser is holding the FAILED response for this exact URL — a 12KB
    // bot-check page served as text/html. Asking for the same URL again would
    // be answered from cache without a request, and fail instantly.
    expect(pictureUrl('https://cndb.ro/a.jpg', 1)).toBe('https://cndb.ro/a.jpg?ct-retry=1');
    expect(pictureUrl('https://cndb.ro/a.jpg', 2)).toBe('https://cndb.ro/a.jpg?ct-retry=2');
  });

  it('appends to an existing query rather than assuming there is none', () => {
    // iabilet's posters come through imgcdn with sizing parameters already on.
    expect(pictureUrl('https://imgcdn3.iabilet.ro/x.jpg?w=260', 1))
      .toBe('https://imgcdn3.iabilet.ro/x.jpg?w=260&ct-retry=1');
  });

  it('passes a missing src straight through', () => {
    expect(pictureUrl(null, 2)).toBe(null);
    expect(pictureUrl('', 1)).toBe('');
  });
});

describe('Cover', () => {
  it('shows the tile of its kind when there is no poster at all', () => {
    render(<Cover src={null} />);
    expect(img()).toBeNull();
    expect(placeholder()).not.toBeNull();
  });

  it('retries twice before giving up', () => {
    render(<Cover src="https://cndb.ro/a.jpg" />);
    expect(img().getAttribute('src')).toBe('https://cndb.ro/a.jpg');

    fireEvent.error(img());
    expect(img().getAttribute('src')).toBe('https://cndb.ro/a.jpg?ct-retry=1');

    fireEvent.error(img());
    expect(img().getAttribute('src')).toBe('https://cndb.ro/a.jpg?ct-retry=2');

    // Three requests in total, then the slot stops asking.
    fireEvent.error(img());
    expect(img()).toBeNull();
    expect(placeholder()).not.toBeNull();
  });

  it('keeps the poster once any attempt succeeds', () => {
    // No success event is needed: an attempt that does not error simply stays
    // on screen. This pins that a retry does not itself blank anything.
    render(<Cover src="https://cndb.ro/a.jpg" />);
    fireEvent.error(img());
    expect(img()).not.toBeNull();
    expect(placeholder()).toBeNull();
  });

  it('does not hand one production’s exhaustion to the next', () => {
    // React keeps the instance alive across a re-ordered list. Without the
    // reset, a slot that had used up its retries would show the tile for
    // whatever production took its place — a blank poster no reload could fix.
    const { rerender } = render(<Cover src="https://cndb.ro/a.jpg" />);
    fireEvent.error(img());
    fireEvent.error(img());
    fireEvent.error(img());
    expect(img()).toBeNull();

    rerender(<Cover src="https://cndb.ro/b.jpg" />);
    expect(img()).not.toBeNull();
    expect(img().getAttribute('src')).toBe('https://cndb.ro/b.jpg');
  });

  it('carries the frame class it was given, placeholder or not', () => {
    // PosterGrid's tiles and Programme's rows size the same component
    // differently in CSS.
    const { rerender } = render(<Cover src="https://cndb.ro/a.jpg" className="poster-tile__art" />);
    expect(document.querySelector('.poster-tile__art')).not.toBeNull();
    rerender(<Cover src={null} className="poster-tile__art" />);
    expect(document.querySelector('.poster-tile__art.ct-tile')).not.toBeNull();
  });

  it('stays out of the accessibility tree either way', () => {
    render(<Cover src="https://cndb.ro/a.jpg" />);
    expect(img().getAttribute('aria-hidden')).toBe('true');
    expect(img().getAttribute('alt')).toBe('');
    expect(screen.queryAllByRole('img')).toHaveLength(0);
  });
});

describe('a ticket seller’s logo', () => {
  const LOGO = 'https://storage.googleapis.com/eventbook-files/files/2025/08/postergeneral.jpg';
  it('is not a poster', () => {
    expect(isStock(LOGO)).toBe(true);
    expect(isStock('https://x.ro/bilete-fjord-tb6.webp')).toBe(false);
    render(<Cover src={LOGO} kind="movie" />);
    expect(img()).toBeNull();
    expect(placeholder()).not.toBeNull();
  });
});

describe('the top of an event’s page', () => {
  const load = (w, h) => {
    Object.defineProperties(img(), { naturalWidth: { value: w }, naturalHeight: { value: h } });
    fireEvent.load(img());
  };
  it('has no gap where there is no picture, or once it has given up', () => {
    render(<EventHead src="https://cndb.ro/none.jpg"><h1>Hamlet</h1></EventHead>);
    for (let i = 0; i < 3; i++) fireEvent.error(img());
    expect(document.querySelector('.ct-picture')).toBeNull();
    expect(screen.getByText('Hamlet')).toBeTruthy();
  });
  it('puts a poster beside the words and a wide picture above them, and remembers which', () => {
    const src = 'https://x.ro/press.jpg';
    const page = <EventHead src={src}><h1>Hamlet</h1></EventHead>;
    render(page);
    expect(document.querySelector('.ct-over__head--tall')).not.toBeNull();
    load(1600, 900);
    expect(document.querySelector('.ct-over__head--wide')).not.toBeNull();
    cleanup();
    render(page);
    expect(document.querySelector('.ct-over__head--wide')).not.toBeNull();
  });
});
