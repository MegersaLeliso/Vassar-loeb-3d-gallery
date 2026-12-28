import { useSyncExternalStore } from 'react'
import { getHallAddress, readHallAddress } from '../data/address.ts'
import { getAssetUrl, type RoomId } from '../data/manifest.ts'

/** Slides over the room, which stays usable. */
export type Panel = 'index' | 'provenance'
/** Covers the room, and any open panel, until it is closed. */
export type Overlay = 'catalogue' | 'loupe' | 'booklet'

/**
 * Where the visitor is, as kept in the browser's history. The address names the room and the work. The rest is
 * restored by Back, Forward and Reload, but is not part of a link.
 */
export interface Place {
  /** One stay in one view. Entering the same room again is another visit. */
  visit: number
  /** Undefined in the Rotunda. */
  room?: RoomId
  /** Id of the work the visitor stands at. */
  work?: string
  panel?: Panel
  overlay?: Overlay
}

/** Browsers refuse too many address changes in a row, so the address waits for the visitor to stop at a work. */
const SETTLE_MS = 250

const read = (state: unknown): Place =>
  typeof (state as Place | null)?.visit === 'number' ? (state as Place) : { visit: Date.now(), ...readHallAddress(location.search) }
const addressOf = ({ room, work }: Place) => getAssetUrl('') + getHallAddress(room, work)

let now = read(history.state)
const views = new Set<() => void>()
const travellers = new Set<(place: Place) => void>()

function show(place: Place) {
  now = place
  for (const update of views) update()
}

/** Going back takes the browser a moment. Whatever comes after waits here, so it lands on the right entry. */
const queue: (() => void)[] = []
/** The visit being gone back within. */
let returning: number | undefined
function run(job: () => void) {
  queue.push(job)
  while (returning === undefined && queue.length) queue.shift()!()
}

let settling: ReturnType<typeof setTimeout> | undefined
/** Writes the current place into the current entry. */
function save() {
  clearTimeout(settling)
  settling = undefined
  const place = now
  run(() => history.replaceState(place, '', addressOf(place)))
}

function push(place: Place) {
  if (settling !== undefined) save()
  show(place)
  run(() => history.pushState(place, '', addressOf(place)))
}

/** Goes to another view, which Back returns from. */
export function visitRoom(room?: RoomId): Place {
  push({ visit: Date.now(), room })
  return now
}

/** The visitor came to another work. It changes the address, but adds nothing for Back to step through. */
export function standAt(visit: number, work: string) {
  if (visit !== now.visit || work === now.work) return
  show({ ...now, work })
  clearTimeout(settling)
  settling = setTimeout(save, SETTLE_MS)
}

/** Opens a layer over the room, which Back closes. One panel takes the place of another. */
export function openLayer(visit: number, layer: { panel: Panel } | { overlay: Overlay }) {
  if (visit !== now.visit) return
  if ('panel' in layer && now.panel) {
    show({ ...now, ...layer })
    save()
  } else push({ ...now, ...layer })
}

/** Closes a layer as Back would. Closing it twice does nothing, since a dialog can report that more than once. */
export function closeLayer(visit: number, layer: 'panel' | 'overlay') {
  if (visit !== now.visit || !now[layer]) return
  show({ ...now, [layer]: undefined })
  run(() => {
    returning = visit
    history.back()
  })
  // The visitor may have moved to another work since the layer opened.
  save()
}

addEventListener('popstate', (event) => {
  const place = read(event.state)
  if (returning !== undefined) {
    const expected = place.visit === returning
    returning = undefined
    if (expected) return run(() => {})
    // The visitor pressed Back as well and is further away, where nothing that waited belongs.
    queue.length = 0
  }
  if (place.visit === now.visit) {
    // Only the layers differ. The visitor stays at the work they moved to.
    show({ ...place, work: now.work })
    save()
    return
  }
  clearTimeout(settling)
  settling = undefined
  show(place)
  for (const travel of travellers) travel(place)
})

// So the first entry has a visit to come back to, and an address that means something.
save()

export const getPlace = () => now

export function usePlace(): Place {
  return useSyncExternalStore(watch, getPlace)
}
function watch(update: () => void) {
  views.add(update)
  return () => void views.delete(update)
}

/** Calls back when Back or Forward leads to another view. */
export function onTravel(listener: (place: Place) => void) {
  travellers.add(listener)
  return () => void travellers.delete(listener)
}
