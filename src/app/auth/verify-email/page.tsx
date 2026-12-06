import type { Metadata } from "next"
import { AccountEmailForm } from "@/components/account-email-form"

export const metadata: Metadata = { title: "Verify email", robots: { index: false, follow: false } }
export default function VerifyEmail() { return <AccountEmailForm mode="verify" /> }
