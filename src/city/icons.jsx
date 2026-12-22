/** One set of line icons, so a control looks the same in all three apps. Drawn at the text's size. */
const base = { width: '1em', height: '1em', viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true, focusable: false }
const icon = (children) => function Icon(p) { return <svg {...base} {...p}>{children}</svg> }

export const SearchIcon = icon(<><circle cx="11" cy="11" r="6.5" /><path d="m20 20-4.2-4.2" /></>)
export const CloseIcon = icon(<path d="M6 6l12 12M18 6L6 18" />)
export const FunnelIcon = icon(<path d="M4 5h16l-6 7.5V19l-4-2v-4.5z" />)
export const MoreIcon = icon(<><circle cx="5.5" cy="12" r="1.1" fill="currentColor" /><circle cx="12" cy="12" r="1.1" fill="currentColor" /><circle cx="18.5" cy="12" r="1.1" fill="currentColor" /></>)
export const BookIcon = icon(<><path d="M12 6.8C9.5 5.6 6 5.6 3.5 6v11.6c2.5-.5 6-.3 8.5 1.3 2.5-1.6 6-1.8 8.5-1.3V6c-2.5-.4-6-.4-8.5.8Z" /><path d="M12 6.8v12.1" /></>)
export const SlidersIcon = icon(<><path d="M4 7h8M17 7h3M4 17h3M12 17h8" /><circle cx="14.5" cy="7" r="2.3" /><circle cx="9.5" cy="17" r="2.3" /></>)
export const SunIcon = icon(<><circle cx="12" cy="12" r="4" /><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4" /></>)
export const MoonIcon = icon(<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z" />)
export const PlusIcon = icon(<path d="M12 5.5v13M5.5 12h13" />)
export const CheckIcon = icon(<path d="M5.5 12.5l4 4L18.5 7.5" />)
export const EyeIcon = icon(<><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" /><circle cx="12" cy="12" r="2.8" /></>)
export const HideIcon = icon(<><path d="M4 4l16 16M9.9 5.8A9.6 9.6 0 0 1 12 5.5c6 0 9.5 6.5 9.5 6.5a17 17 0 0 1-3 3.7M6.2 7.6A16.6 16.6 0 0 0 2.5 12S6 18.5 12 18.5c1.6 0 3-.4 4.2-1.1" /></>)
export const BackIcon = icon(<path d="M15 5l-7 7 7 7" />)
export const NextIcon = icon(<path d="M9 5l7 7-7 7" />)
export const OutIcon = icon(<path d="M14 4h6v6M20 4l-8.5 8.500M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" />)
/** The ways a list can be shown. */
export const CardsIcon = icon(<><path d="M4 6.500h4.500v4H4zM12 7h8M12 10h5M4 14h4.500v4H4zM12 14.500h8M12 17.500h5" /></>)
export const RowsIcon = icon(<path d="M4 6h16M4 10h16M4 14h16M4 18h16" />)
export const PostersIcon = icon(<><rect x="4" y="4" width="6.5" height="6.5" rx="1.2" /><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.2" /><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.2" /><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.2" /></>)
export const MonthIcon = icon(<><rect x="3.5" y="5" width="17" height="15" rx="2" /><path d="M3.5 9.500h17M8 3.500v3M16 3.500v3" /></>)

/** One per Findings category. */
export const KIND_ICON = {
  play: icon(<><path d="M4 5.500c5 1.8 11 1.8 16 0V12c0 4.5-3.5 7.5-8 7.500S4 16.5 4 12z" /><path d="M8 10.300c.7-.6 1.6-.6 2.3 0M13.7 10.300c.7-.6 1.6-.6 2.3 0M9 14.300c1.8 1.4 4.2 1.4 6 0" /></>),
  movie: icon(<><rect x="4" y="5" width="16" height="14" rx="1.8" /><path d="M8 5v14M16 5v14M4 9.700h4M4 14.300h4M16 9.700h4M16 14.300h4" /></>),
  concert: icon(<><circle cx="7.5" cy="17" r="2.7" /><circle cx="17" cy="15" r="2.7" /><path d="M10.2 17V6.500l9.5-2V15" /></>),
  art: icon(<><rect x="4" y="4.5" width="16" height="15" rx="1" /><path d="M7.5 16l3.5-4.5 2.5 3 1.5-1.8 2 3.300z" /><circle cx="15.5" cy="9" r="1.2" /></>),
  culture: icon(<path d="M4 9.5 12 4.500l8 5zM6 9.500V17M10 9.500V17M14 9.500V17M18 9.500V17M4 19.500h16" />),
  event: icon(<path d="M12 4l2.3 5 5.4.6-4 3.7 1.1 5.400L12 16l-4.8 2.7 1.1-5.4-4-3.7 5.4-.6z" />),
  venue: icon(<><path d="M12 20.500s6.5-5.8 6.5-10.500a6.5 6.5 0 1 0-13 0c0 4.7 6.5 10.5 6.5 10.500z" /><circle cx="12" cy="10" r="2.3" /></>),
  discovery: icon(<><circle cx="12" cy="12" r="8" /><path d="M15.5 8.500l-2 5-5 2 2-5z" /></>),
  idea: icon(<path d="M9 17.500h6M10 20h4M12 4a5.5 5.5 0 0 0-3.2 10c.7.5 1.2 1.3 1.2 2.200v1.300h4v-1.300c0-.9.5-1.7 1.2-2.200A5.5 5.5 0 0 0 12 4z" />),
}
