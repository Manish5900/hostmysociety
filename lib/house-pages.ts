import { UserRole } from "@/lib/constants/roles"
import { connectDB } from "@/lib/db"
import { Society } from "@/models/society"
import type { UserDocument } from "@/models/user"

/**
 * The society the Houses pages show: the super admin picks one with `?society=` (none = all societies);
 * admins and committee members always see their own.
 */
export async function resolveHousesSociety(user: UserDocument, requested?: string | string[]) {
  await connectDB()
  if (user.role !== UserRole.SuperAdmin) {
    const society = user.society ? await Society.findById(user.society) : null
    return { society, societies: undefined }
  }
  const all = await Society.find().select("name").sort({ name: 1 })
  const societies = all.map((item) => ({ id: item._id.toString(), name: item.name }))
  const wanted = typeof requested === "string" ? requested : undefined
  const id = societies.find((item) => item.id === wanted)?.id
  return { society: id ? await Society.findById(id) : null, societies }
}
