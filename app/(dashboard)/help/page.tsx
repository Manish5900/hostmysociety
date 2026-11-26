import { MailIcon } from "lucide-react"
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion"
import { buttonVariants } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { requireUser } from "@/lib/auth/guards"
import { UserRole } from "@/lib/constants/roles"

type Faq = { question: string; answer: string }

const CHANGE_PASSWORD_FAQ: Faq = {
  question: "How do I change my password?",
  answer: "Open Settings from the sidebar or the user menu and use the Change password form.",
}

const SUPER_ADMIN_FAQS: Faq[] = [
  {
    question: "How do I onboard a new society?",
    answer:
      "Go to Societies and click Onboard society. Fill in the society details, its blocks and floors, and up to two admins. Each admin receives an email with a password. Without admins, the sign-in details go to the society's contact email.",
  },
  {
    question: "How do I add an admin to an existing society?",
    answer:
      "Open the society and use Add admin in the Admins section (or pick Manage admins from the ⋮ menu). The admin receives an email with a password and should change it after signing in.",
  },
  {
    question: "An admin didn't get their invitation. What do I do?",
    answer:
      "Open the society's Admins section. Admins who haven't signed in show Pending, or Email failed if sending didn't work. Fix the email with Edit if needed, then use Resend invitation on that admin's row.",
  },
  {
    question: "What happens if the admin's email is already registered?",
    answer:
      "If the person already belongs to the same society, they are promoted to admin. Otherwise the request is rejected so accounts never move between societies silently.",
  },
  CHANGE_PASSWORD_FAQ,
]

const SOCIETY_FAQS: Faq[] = [
  {
    question: "I signed in with a password. What now?",
    answer: "Change it right away from Settings. The password was only meant for your first sign-in.",
  },
  CHANGE_PASSWORD_FAQ,
]

export default async function HelpPage() {
  const user = await requireUser()
  const faqs = user.role === UserRole.SuperAdmin ? SUPER_ADMIN_FAQS : SOCIETY_FAQS

  return (
    <>
      <div>
        <h2 className="text-2xl font-semibold tracking-tight">Help</h2>
        <p className="text-sm text-muted-foreground">Answers to common questions.</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Frequently asked questions</CardTitle>
        </CardHeader>
        <CardContent>
          <Accordion>
            {faqs.map((faq) => (
              <AccordionItem key={faq.question} value={faq.question}>
                <AccordionTrigger>{faq.question}</AccordionTrigger>
                <AccordionContent className="text-muted-foreground">{faq.answer}</AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Still need help?</CardTitle>
          <CardDescription>Reach out to the SocietyHub team and we&apos;ll get back to you.</CardDescription>
        </CardHeader>
        <CardContent>
          <a href="mailto:support@societyhub.app" className={buttonVariants({ variant: "outline" })}>
            <MailIcon />
            Contact support
          </a>
        </CardContent>
      </Card>
    </>
  )
}
