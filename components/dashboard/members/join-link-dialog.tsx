"use client"

import { useRef, useState, useSyncExternalStore } from "react"
import { QRCodeCanvas } from "qrcode.react"
import { CheckIcon, CopyIcon, DownloadIcon, Loader2Icon, PrinterIcon, RefreshCwIcon, Share2Icon } from "lucide-react"
import { toast } from "sonner"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Field, FieldContent, FieldDescription, FieldLabel } from "@/components/ui/field"
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from "@/components/ui/input-group"
import { Skeleton } from "@/components/ui/skeleton"
import { Switch } from "@/components/ui/switch"
import { useJoinLink, useUpdateJoinLink } from "@/hooks/api/useMembers"
import { ApiClientError } from "@/lib/api-client"

type JoinLinkDialogProps = {
  society: { id: string; name: string }
  open: boolean
  onOpenChange: (open: boolean) => void
}

const noop = () => () => {}
/** Site origin on the client, empty during server render. */
const useOrigin = () => useSyncExternalStore(noop, () => window.location.origin, () => "")

const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`)

/**
 * Share a link / QR code residents use to register themselves as owner or tenant.
 * Each registration becomes an Add owner / Add tenant request to approve.
 */
export function JoinLinkDialog({ society, open, onOpenChange }: JoinLinkDialogProps) {
  const { joinLink, isLoading, error } = useJoinLink(open ? society.id : null)
  const { setEnabled, regenerate, isUpdating } = useUpdateJoinLink(society.id)
  const [copied, setCopied] = useState(false)
  const [confirmRegenerate, setConfirmRegenerate] = useState(false)
  const qrWrapper = useRef<HTMLDivElement>(null)
  const origin = useOrigin()

  const url = joinLink?.code ? `${origin}/join/${joinLink.code}` : ""
  const active = !!joinLink?.enabled && !!url
  const shareText = `Register as a resident of ${society.name} on SocietyHub: ${url}`

  async function run(action: () => Promise<{ message: string }>) {
    try {
      toast.success((await action()).message)
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : "Something went wrong")
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      toast.error("Couldn't copy. Select the link and copy it manually.")
    }
  }

  async function share() {
    if (navigator.share) {
      try {
        await navigator.share({ title: `Join ${society.name}`, text: shareText, url })
      } catch {
        // Cancelled by the user.
      }
      return
    }
    window.open(`https://wa.me/?text=${encodeURIComponent(shareText)}`, "_blank", "noopener")
  }

  const qrDataUrl = () => qrWrapper.current?.querySelector("canvas")?.toDataURL("image/png") ?? ""

  /** Same poster as Print (name, QR, instructions, link) as a PNG. */
  function posterDataUrl() {
    const qr = qrWrapper.current?.querySelector("canvas")
    if (!qr) return ""
    const width = 1000
    const canvas = document.createElement("canvas")
    canvas.width = width
    canvas.height = 1300
    const ctx = canvas.getContext("2d")!
    const font = "system-ui, -apple-system, 'Segoe UI', sans-serif"
    ctx.fillStyle = "#fff"
    ctx.fillRect(0, 0, width, canvas.height)
    ctx.textAlign = "center"
    ctx.textBaseline = "top"

    // Centered text, wrapped to the poster width; returns the y below it.
    const text = (value: string, y: number, style: string, color: string, lineHeight: number) => {
      ctx.font = style
      ctx.fillStyle = color
      const lines: string[] = []
      let line = ""
      for (const word of value.split(" ")) {
        const next = line ? `${line} ${word}` : word
        if (line && ctx.measureText(next).width > width - 120) {
          lines.push(line)
          line = word
        } else line = next
      }
      lines.push(line)
      lines.forEach((item, index) => ctx.fillText(item, width / 2, y + index * lineHeight))
      return y + lines.length * lineHeight
    }

    let y = text(society.name, 80, `bold 56px ${font}`, "#111", 68)
    y = text("Owners and tenants: scan to register", y + 12, `28px ${font}`, "#444", 36)
    const size = 640
    ctx.imageSmoothingEnabled = false
    ctx.drawImage(qr, (width - size) / 2, y + 48, size, size)
    y += 48 + size + 56
    y = text("Fill in your name, email, block and house number.", y, `28px ${font}`, "#444", 38)
    y = text("You'll get your sign-in details by email once the society approves it.", y, `28px ${font}`, "#444", 38)
    y = text(url, y + 16, `24px ui-monospace, Menlo, monospace`, "#111", 32)

    // Trim unused space at the bottom.
    const trimmed = document.createElement("canvas")
    trimmed.width = width
    trimmed.height = y + 80
    const out = trimmed.getContext("2d")!
    out.fillStyle = "#fff"
    out.fillRect(0, 0, width, trimmed.height)
    out.drawImage(canvas, 0, 0)
    return trimmed.toDataURL("image/png")
  }

  function download() {
    const link = document.createElement("a")
    link.href = posterDataUrl()
    link.download = `${society.name.replace(/[^\w-]+/g, "-")}-join-qr.png`
    link.click()
  }

  function print() {
    const win = window.open("", "_blank", "width=600,height=800")
    if (!win) {
      toast.error("Allow pop-ups to print the QR code")
      return
    }
    const name = escapeHtml(society.name)
    win.document.write(`<!doctype html><html><head><title>Join ${name}</title>
<style>body{font-family:system-ui,sans-serif;text-align:center;padding:48px 24px;color:#111}
h1{font-size:28px;margin:0 0 8px}p{font-size:16px;color:#444;margin:4px 0}
img{width:320px;height:320px;margin:32px auto;display:block}.url{font-family:monospace;font-size:13px;word-break:break-all}</style>
</head><body><h1>${name}</h1><p>Owners and tenants: scan to register</p>
<img src="${qrDataUrl()}" alt="QR code" /><p>Fill in your name, email, block and house number.</p>
<p>You'll get your sign-in details by email once the society approves it.</p><p class="url">${escapeHtml(url)}</p>
<script>window.onafterprint=()=>window.close();window.onload=()=>{window.print()}</script></body></html>`)
    win.document.close()
  }

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Join link &amp; QR code</DialogTitle>
            <DialogDescription>
              Share in groups or put the QR code up at the society office. Owners and tenants fill in their details and
              each registration comes to Requests for approval.
            </DialogDescription>
          </DialogHeader>

          {isLoading ? (
            <div className="grid gap-4">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="mx-auto size-52" />
            </div>
          ) : error ? (
            <p className="text-sm text-destructive">Couldn&apos;t load the join link.</p>
          ) : (
            <div className="grid gap-5">
              <Field orientation="horizontal">
                <FieldContent>
                  <FieldLabel htmlFor="join-link-enabled">Accept registrations</FieldLabel>
                  <FieldDescription>Turn off to stop new sign-ups through the link and QR code.</FieldDescription>
                </FieldContent>
                <Switch
                  id="join-link-enabled"
                  checked={!!joinLink?.enabled}
                  disabled={isUpdating}
                  onCheckedChange={(checked) => run(() => setEnabled(checked))}
                />
              </Field>

              {active && (
                <>
                  <div ref={qrWrapper} className="mx-auto rounded-xl border bg-white p-4">
                    {/* Rendered at 640px so the downloaded/printed poster stays sharp; shown at 208px. */}
                    <QRCodeCanvas value={url} size={640} marginSize={0} level="M" style={{ width: 208, height: 208 }} />

                  </div>

                  <InputGroup>
                    <InputGroupInput readOnly value={url} aria-label="Join link" onFocus={(event) => event.target.select()} />
                    <InputGroupAddon align="inline-end">
                      <InputGroupButton size="icon-xs" aria-label="Copy link" onClick={copy}>
                        {copied ? <CheckIcon /> : <CopyIcon />}
                      </InputGroupButton>
                    </InputGroupAddon>
                  </InputGroup>

                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                    <Button variant="outline" className="cursor-pointer" onClick={share}>
                      <Share2Icon />
                      Share
                    </Button>
                    <Button variant="outline" className="cursor-pointer" onClick={download}>
                      <DownloadIcon />
                      Download
                    </Button>
                    <Button variant="outline" className="col-span-2 cursor-pointer sm:col-span-1" onClick={print}>
                      <PrinterIcon />
                      Print
                    </Button>
                  </div>

                  <Button
                    variant="ghost"
                    size="sm"
                    className="cursor-pointer justify-self-start text-muted-foreground"
                    disabled={isUpdating}
                    onClick={() => setConfirmRegenerate(true)}
                  >
                    <RefreshCwIcon />
                    Create new link
                  </Button>
                </>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>

      <AlertDialog open={confirmRegenerate} onOpenChange={(next) => !isUpdating && setConfirmRegenerate(next)}>
        <AlertDialogContent size="sm">
          <AlertDialogHeader>
            <AlertDialogTitle>Create a new join link?</AlertDialogTitle>
            <AlertDialogDescription>
              The current link and any printed or shared QR codes stop working. Share the new one instead.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="cursor-pointer" disabled={isUpdating}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              className="cursor-pointer"
              disabled={isUpdating}
              onClick={async () => {
                await run(regenerate)
                setConfirmRegenerate(false)
              }}
            >
              {isUpdating && <Loader2Icon className="animate-spin" />}
              Create new link
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
