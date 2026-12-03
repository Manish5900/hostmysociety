"use client"

import { useEffect } from "react"

/** Input types where Enter would submit the surrounding form (text-like fields). */
const TEXT_LIKE = new Set([
  "text",
  "email",
  "password",
  "number",
  "search",
  "tel",
  "url",
  "date",
  "datetime-local",
  "month",
  "time",
  "week",
])

/**
 * Forms submit only when their submit button is clicked (or focused and activated), never because Enter
 * was pressed inside a field. Textareas keep Enter for new lines. A field can opt back in with
 * `data-enter-submit`.
 */
export function PreventEnterSubmit() {
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== "Enter" || event.isComposing) return
      const target = event.target
      if (!(target instanceof HTMLInputElement) || !target.form) return
      if (!TEXT_LIKE.has(target.type) || "enterSubmit" in target.dataset) return
      event.preventDefault()
    }
    // Capture phase: runs before any field's own handlers and the browser's implicit submission.
    document.addEventListener("keydown", onKeyDown, true)
    return () => document.removeEventListener("keydown", onKeyDown, true)
  }, [])

  return null
}
