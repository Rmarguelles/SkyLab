/**
 * Column classes for the three-column screens (Free Lab, cloud tracks, wind tracks).
 *
 * On a "desk" window (see index.css) the page itself does not scroll: the
 * columns fill the window's height and each scrolls on its own. A stable
 * scrollbar gutter keeps a column's width fixed when its scrollbar comes and
 * goes, so the picture and charts inside never resize back and forth. They are
 * positioned so that absolutely placed bits inside (screen-reader labels, tips)
 * scroll with the column instead of spilling past the bottom of the page.
 */

/** The middle column (picture, playback, charts). */
export const COLUMN = 'thin-scroll desk:relative desk:min-h-0 desk:overflow-y-auto desk:[scrollbar-gutter:stable]'

/** The panel inside a side column (level and controls; the explanation). */
export const PANEL = 'desk:relative desk:h-full desk:max-h-none desk:overflow-y-auto desk:[scrollbar-gutter:stable]'
