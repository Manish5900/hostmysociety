"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { useForm, type Path } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { ChevronDownIcon, KeyRoundIcon, Loader2Icon, RepeatIcon, UserPlusIcon } from "lucide-react"
import { toast } from "sonner"
import { FormField } from "@/components/auth/form-field"
import { ChangeMemberDialog } from "@/components/dashboard/members/member-change-dialogs"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { useInviteMember } from "@/hooks/api/useMembers"
import { ApiClientError } from "@/lib/api-client"
import { UserRole } from "@/lib/constants/roles"
import { personSchema, type PersonValues } from "@/lib/validations/request"

type HouseInfo = { block: string; houseNumber: string; label: string }

type HouseMemberActionsProps = {
  societyId: string
  house: HouseInfo
  /** Current holder (owner, or an admin / committee member living there): "Change owner" hands the house over. */
  owner: { id: string; fullName: string; role: UserRole } | null
  /** Current tenants: "Change tenant" replaces one of them. */
  tenants: { id: string; fullName: string }[]
  /** Committee members: invites and changes go for approval; super admin / admin apply straight away. */
  needsApproval: boolean
}

/** House detail: add an owner (when there's none) or a tenant, or change the owner, for this house. */
export function HouseMemberActions({ societyId, house, owner, tenants, needsApproval }: HouseMemberActionsProps) {
  const router = useRouter()
  const [adding, setAdding] = useState<UserRole.Owner | UserRole.Tenant>()
  const [changing, setChanging] = useState(false)
  const [changingTenant, setChangingTenant] = useState<{ id: string; fullName: string }>()
  const thisHouse = [{ block: house.block || null, houseNumber: house.houseNumber, occupancy: null, rentedFrom: null }]
  const fixedHouse = { block: house.block, houseNumber: house.houseNumber }
  // New key per open so forms start blank.
  const [formKey, setFormKey] = useState(0)
  const open = (fn: () => void) => {
    setFormKey((key) => key + 1)
    fn()
  }

  return (
    <div className="flex flex-wrap gap-2">
      {!owner && (
        <Button className="cursor-pointer" onClick={() => open(() => setAdding(UserRole.Owner))}>
          <UserPlusIcon />
          Add owner
        </Button>
      )}
      {owner && (
        <Button variant="outline" className="cursor-pointer" onClick={() => open(() => setChanging(true))}>
          <RepeatIcon />
          Change owner
        </Button>
      )}
      {tenants.length === 1 && (
        <Button variant="outline" className="cursor-pointer" onClick={() => open(() => setChangingTenant(tenants[0]))}>
          <RepeatIcon />
          Change tenant
        </Button>
      )}
      {tenants.length > 1 && (
        <DropdownMenu>
          <DropdownMenuTrigger render={<Button variant="outline" className="cursor-pointer" />}>
            <RepeatIcon />
            Change tenant
            <ChevronDownIcon />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            {tenants.map((tenant) => (
              <DropdownMenuItem key={tenant.id} className="cursor-pointer" onClick={() => open(() => setChangingTenant(tenant))}>
                {tenant.fullName}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
      <Button variant="outline" className="cursor-pointer" onClick={() => open(() => setAdding(UserRole.Tenant))}>
        <KeyRoundIcon />
        Add tenant
      </Button>

      {adding && (
        <AddToHouseDialog
          key={`add-${formKey}`}
          societyId={societyId}
          house={house}
          role={adding}
          needsApproval={needsApproval}
          onDone={() => router.refresh()}
          onOpenChange={(next) => !next && setAdding(undefined)}
        />
      )}
      {owner && (
        <ChangeMemberDialog
          key={`change-${formKey}`}
          // Always a change of owner, also when an admin / committee member holds the house.
          member={
            changing ? { id: owner.id, fullName: owner.fullName, role: UserRole.Owner, houses: thisHouse, house: fixedHouse } : undefined
          }
          needsApproval={needsApproval}
          onOpenChange={(next) => {
            if (next) return
            setChanging(false)
            router.refresh()
          }}
        />
      )}
      <ChangeMemberDialog
        key={`tenant-${formKey}`}
        member={
          changingTenant
            ? { id: changingTenant.id, fullName: changingTenant.fullName, role: UserRole.Tenant, houses: thisHouse, house: fixedHouse }
            : undefined
        }
        needsApproval={needsApproval}
        onOpenChange={(next) => {
          if (next) return
          setChangingTenant(undefined)
          router.refresh()
        }}
      />
    </div>
  )
}

const blank: PersonValues = { firstName: "", lastName: "", email: "" }

/** Invite an owner or tenant to this house: just name and email (the house is this one). */
function AddToHouseDialog({
  societyId,
  house,
  role,
  needsApproval,
  onDone,
  onOpenChange,
}: {
  societyId: string
  house: HouseInfo
  role: UserRole.Owner | UserRole.Tenant
  needsApproval: boolean
  onDone: () => void
  onOpenChange: (open: boolean) => void
}) {
  const { inviteMember } = useInviteMember()
  const word = role === UserRole.Owner ? "owner" : "tenant"
  const {
    register,
    setError,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<PersonValues>({ resolver: zodResolver(personSchema), defaultValues: blank })

  async function onSubmit(person: PersonValues) {
    try {
      const { message, emailSent } = await inviteMember({
        societyId,
        values: { ...person, role, block: house.block, houseNumber: house.houseNumber, moreHouses: [] },
      })
      if (emailSent === false) toast.warning(message)
      else toast.success(message)
      onDone()
      onOpenChange(false)
    } catch (error) {
      if (!(error instanceof ApiClientError)) {
        toast.error("Something went wrong")
        return
      }
      // The house is fixed here, so a house error (e.g. it already has an owner) shows as a toast only.
      for (const [path, messages] of Object.entries(error.fieldErrors ?? {})) {
        if (messages?.[0] && ["firstName", "lastName", "email"].includes(path)) {
          setError(path as Path<PersonValues>, { message: messages[0] }, { shouldFocus: true })
        }
      }
      toast.error(error.message)
    }
  }

  return (
    <Dialog open onOpenChange={(next) => !isSubmitting && onOpenChange(next)}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-4">
          <DialogHeader>
            <DialogTitle>
              Add {word} to {house.label}
            </DialogTitle>
            <DialogDescription>
              {needsApproval
                ? `Sent to the admin and committee for approval. Once approved, the ${word} gets an email with their own password.`
                : `They get an email with their own password.`}{" "}
              If they already have an {word} account in this society, the house is added to it.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField id="house-add-firstName" label="First name" autoComplete="off" error={errors.firstName?.message} {...register("firstName")} />
            <FormField id="house-add-lastName" label="Last name" autoComplete="off" error={errors.lastName?.message} {...register("lastName")} />
          </div>
          <FormField id="house-add-email" label="Email" type="email" autoComplete="off" error={errors.email?.message} {...register("email")} />
          <DialogFooter>
            <DialogClose render={<Button type="button" variant="outline" className="cursor-pointer" disabled={isSubmitting} />}>
              Cancel
            </DialogClose>
            <Button type="submit" className="cursor-pointer" disabled={isSubmitting}>
              {isSubmitting && <Loader2Icon className="animate-spin" />}
              {needsApproval ? "Send for approval" : `Invite ${word}`}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
