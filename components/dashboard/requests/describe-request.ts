import { formatHouse, OCCUPANCY_LABELS, REQUEST_TYPE } from "@/lib/constants/requests"
import { USER_ROLE_LABELS } from "@/lib/constants/roles"
import { formatDate } from "@/lib/format"
import type { RequestRow } from "@/lib/services/request.service"

/** One-line summary of what a request asks for, and what approving it does. */
export function describeRequest(request: RequestRow): { summary: string; effect: string } {
  const house = formatHouse(request.block, request.houseNumber) || "no house"
  // Adds can carry several houses of one person (approved together).
  const houseList = request.houses.length > 1 ? request.houses.map((item) => formatHouse(item.block, item.houseNumber)).join(", ") : house
  const who = request.user?.fullName ?? "Unknown member"
  const person = request.person ? `${request.person.firstName} ${request.person.lastName}`.trim() : ""
  const role = request.role ? USER_ROLE_LABELS[request.role] : "member"

  switch (request.type) {
    case REQUEST_TYPE.HOUSE_ADD:
      return { summary: `${who} · ${houseList}`, effect: `${houseList} ${request.houses.length > 1 ? "are" : "is"} added to ${who}'s verified houses.` }
    case REQUEST_TYPE.HOUSE_CHANGE: {
      // Older requests don't record which house was replaced.
      const current = formatHouse(request.fromBlock, request.fromHouseNumber) || "their house"
      return {
        summary: `${who} · ${current} → ${house}`,
        effect: `${who}'s house changes from ${current} to ${house}.`,
      }
    }
    case REQUEST_TYPE.ADD_OWNER:
    case REQUEST_TYPE.ADD_TENANT:
    case REQUEST_TYPE.ADD_SECURITY:
    case REQUEST_TYPE.ADD_OTHER:
    case REQUEST_TYPE.ADD_COMMITTEE_MEMBER:
    case REQUEST_TYPE.ADD_ADMIN:
      return {
        summary: `${person} (${role})${request.houseNumber ? ` · ${houseList}` : ""}`,
        effect: request.houseNumber
          ? `${houseList} ${request.houses.length > 1 ? "are" : "is"} given to ${person} as ${role}: added to their account if they already have one here, otherwise one new account is created and a single invitation is emailed to ${request.person?.email}.`
          : `${person}'s account is created as ${role} and the invitation is emailed to ${request.person?.email}.`,
      }
    case REQUEST_TYPE.REMOVE_OWNER:
    case REQUEST_TYPE.REMOVE_TENANT:
      return {
        summary: `${who} · ${house}`,
        effect: request.houseNumber
          ? `${who} is removed from ${house}. Their account is deactivated if they have no other house.`
          : `${who}'s account is deactivated.`,
      }
    case REQUEST_TYPE.CHANGE_OWNER:
    case REQUEST_TYPE.CHANGE_TENANT:
      return {
        summary: `${who} → ${person} · ${house}`,
        effect: `${person} (${request.person?.email}) becomes the new ${role} of ${house}${request.transferDate ? ` (ownership transferred on ${formatDate(request.transferDate)})` : ""} and ${who} is removed from it. ${who}'s account is deactivated if they have no other house.`,
      }
    case REQUEST_TYPE.OCCUPANCY_CHANGE: {
      const from = request.previousOccupancy ? OCCUPANCY_LABELS[request.previousOccupancy] : "Not set"
      const to = request.occupancy ? OCCUPANCY_LABELS[request.occupancy] : "—"
      const tenant = request.person ? `${request.person.firstName} ${request.person.lastName}`.trim() : ""
      return {
        summary: `${house} · ${from} → ${to}${tenant ? ` · tenant ${tenant}` : ""}`,
        effect: tenant
          ? `Occupancy of ${house} becomes ${to} and ${tenant} (${request.person?.email}) is invited as its tenant${request.rentedFrom ? ` from ${formatDate(request.rentedFrom)}` : ""} (or the house is added to their tenant account).`
          : `Occupancy of ${house} becomes ${to}.`,
      }
    }
  }
}
