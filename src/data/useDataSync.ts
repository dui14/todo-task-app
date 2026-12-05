import { useEffect, useRef } from "react"
import type { AppData } from "../App"
import * as repo from "./repository"

/** Live web asks the app for its data revision this often (a few bytes per call). */
export const POLL_MS = 3000
/** Incoming data waits until the user has not edited anything for this long. */
export const EDIT_GRACE_MS = 1500
/** Event the desktop app emits when the Live web page changed data (src-tauri/src/web.rs). */
export const DATA_CHANGED_EVENT = "data-changed"

/** True while local writes are queued/in flight or the user edited moments ago. */
export function userIsBusy(now = Date.now()): boolean {
  const { pending, lastEditAt } = repo.writeState()
  return pending > 0 || now - lastEditAt < EDIT_GRACE_MS
}

/**
 * Keeps the desktop window and the Live web page showing the same data without a reload.
 * - Desktop: the app pushes `data-changed` (already coalesced in Rust) when the web page writes.
 * - Live web: polls the revision every 3 s while the tab is visible, downloads the data only
 *   when the revision moved, and checks at once when the tab comes back.
 * Incoming data never overwrites what the user is typing: it waits until their edits are saved.
 * Plain web (localStorage) has no second writer and does nothing here.
 */
export function useDataSync(apply: (data: AppData) => void) {
  const applyRef = useRef(apply)
  applyRef.current = apply

  useEffect(() => {
    const desktop = repo.isDesktop()
    const live = repo.isLiveWeb()
    if (!desktop && !live) return

    let stopped = false
    let retry: ReturnType<typeof setTimeout> | null = null
    let loading = false

    // Saved before hiding so the other side sees the edit, then send nothing while hidden.
    const flushOnHide = () => {
      if (document.visibilityState === "hidden") void repo.flushWrites()
    }

    async function reload() {
      if (stopped || loading) return
      if (userIsBusy()) {
        if (retry === null) retry = setTimeout(() => { retry = null; void reload() }, 500)
        return
      }
      loading = true
      try {
        const rev = await repo.getRevision()
        const data = await repo.getAllData()
        if (stopped) return
        if (userIsBusy()) {
          // The user started editing while we were downloading: try again once they pause.
          if (retry === null) retry = setTimeout(() => { retry = null; void reload() }, 500)
          return
        }
        repo.setKnownRevision(rev)
        applyRef.current(data)
      } catch (err) {
        console.error("sync failed:", err)
      } finally {
        loading = false
      }
    }

    async function check() {
      if (stopped || document.visibilityState === "hidden") return
      try {
        const rev = await repo.getRevision()
        if (rev !== repo.getKnownRevision()) await reload()
      } catch {
        // App closed or Live server stopped: keep the page as it is and try again next tick.
      }
    }

    const cleanups: (() => void)[] = []
    document.addEventListener("visibilitychange", flushOnHide)
    window.addEventListener("pagehide", flushOnHide)
    cleanups.push(() => {
      document.removeEventListener("visibilitychange", flushOnHide)
      window.removeEventListener("pagehide", flushOnHide)
    })

    if (desktop) {
      let unlisten: (() => void) | null = null
      import("@tauri-apps/api/event")
        .then(({ listen }) => listen(DATA_CHANGED_EVENT, () => void reload()))
        .then(fn => {
          if (stopped) fn()
          else unlisten = fn
        })
        .catch(err => console.error("sync listen failed:", err))
      cleanups.push(() => unlisten?.())
    } else {
      // Start from the current revision so the first tick does not re-download what we just loaded.
      repo.getRevision().then(rev => { if (repo.getKnownRevision() === null) repo.setKnownRevision(rev) }, () => {})
      const timer = setInterval(() => void check(), POLL_MS)
      const onVisible = () => { if (document.visibilityState === "visible") void check() }
      document.addEventListener("visibilitychange", onVisible)
      cleanups.push(() => {
        clearInterval(timer)
        document.removeEventListener("visibilitychange", onVisible)
      })
    }

    return () => {
      stopped = true
      if (retry !== null) clearTimeout(retry)
      cleanups.forEach(fn => fn())
    }
  }, [])
}
