import { z } from "zod"
import { MAX_ONBOARDING_ADMINS } from "@/lib/constants/society"
import { email, firstName, lastName, newPassword } from "@/lib/validations/auth"
import { societyFields, societyRules } from "@/lib/validations/society"

export const createSuperAdminSchema = z.object({ firstName, lastName, email, password: newPassword })

export const societyAdminSchema = z.object({ firstName, lastName, email })

/** Society payload plus the admins to onboard alongside it. */
export const onboardSocietySchema = z
  .object({
    ...societyFields,
    // Optional: with no admins, the society's contact email becomes the admin login.
    admins: z
      .array(societyAdminSchema)
      .max(MAX_ONBOARDING_ADMINS, `Up to ${MAX_ONBOARDING_ADMINS} admins allowed`)
      .default([])
      .superRefine((admins, ctx) => {
        const seen = new Set<string>()
        admins.forEach((admin, index) => {
          const key = admin.email.toLowerCase()
          if (seen.has(key)) ctx.addIssue({ code: "custom", message: "Duplicate email", path: [index, "email"] })
          seen.add(key)
        })
      }),
  })
  .superRefine(societyRules)
  .superRefine((data, ctx) => {
    if (data.admins.length === 0 && !data.contact?.email) {
      ctx.addIssue({
        code: "custom",
        message: "Required when no admin is added. Sign-in details are sent here.",
        path: ["contact", "email"],
      })
    }
  })

export type CreateSuperAdminValues = z.infer<typeof createSuperAdminSchema>
export type SocietyAdminValues = z.infer<typeof societyAdminSchema>
export type OnboardSocietyInput = z.input<typeof onboardSocietySchema>
export type OnboardSocietyValues = z.output<typeof onboardSocietySchema>

/** Shape of the shared create/edit society form: admins are only used when creating. */
export type SocietyFormInput = OnboardSocietyInput
export type SocietyFormValues = OnboardSocietyValues
