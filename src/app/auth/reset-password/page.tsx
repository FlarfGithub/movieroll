import type { Metadata } from "next"
import { AccountEmailForm } from "@/components/account-email-form"

export const metadata: Metadata = { title: "Reset password", robots: { index: false, follow: false } }
export default function ResetPassword() { return <AccountEmailForm mode="reset" /> }
