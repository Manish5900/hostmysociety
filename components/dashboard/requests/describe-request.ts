import { formatHouse, OCCUPANCY_LABELS, REQUEST_TYPE } from "@/lib/constants/requests"
import { USER_ROLE_LABELS } from "@/lib/constants/roles"
import type { RequestRow } from "@/lib/services/request.service"

/** One-line summary of what a request asks for, and what approving it does. */
export function describeRequest(request: RequestRow): { summary: string; effect: string } {
  const house = formatHouse(request.block, request.houseNumber) || "no house"
  const who = request.user?.fullName ?? "Unknown member"
  const person = request.person ? `${request.person.firstName} ${request.person.lastName}`.trim() : ""
  const role = request.role ? USER_ROLE_LABELS[request.role] : "member"

  switch (request.type) {
    case REQUEST_TYPE.HOUSE_ADD:
      return { summary: `${who} · ${house}`, effect: `${house} becomes ${who}'s verified house.` }
    case REQUEST_TYPE.HOUSE_CHANGE: {
      const current = formatHouse(request.user?.block, request.user?.houseNumber) || "no house"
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
        summary: `${person} (${role})${request.houseNumber ? ` · ${house}` : ""}`,
        effect: `${person}'s account is created as ${role} and the invitation is emailed to ${request.person?.email}.`,
      }
    case REQUEST_TYPE.REMOVE_OWNER:
    case REQUEST_TYPE.REMOVE_TENANT:
      return {
        summary: `${who} · ${house}`,
        effect: `${who}'s account is deactivated and removed from ${house}.`,
      }
    case REQUEST_TYPE.CHANGE_OWNER:
    case REQUEST_TYPE.CHANGE_TENANT:
      return {
        summary: `${who} → ${person} · ${house}`,
        effect: `${person} is invited as the new ${role} of ${house} (${request.person?.email}) and ${who}'s account is deactivated.`,
      }
    case REQUEST_TYPE.OCCUPANCY_CHANGE: {
      const from = request.previousOccupancy ? OCCUPANCY_LABELS[request.previousOccupancy] : "Not set"
      const to = request.occupancy ? OCCUPANCY_LABELS[request.occupancy] : "—"
      return { summary: `${house} · ${from} → ${to}`, effect: `Occupancy of ${house} becomes ${to}.` }
    }
  }
}
