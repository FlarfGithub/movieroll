import type { Metadata } from "next"
import { AccountEmailForm } from "@/components/account-email-form"

export const metadata: Metadata = { title: "Forgot password", robots: { index: false, follow: false } }
export default function ForgotPassword() { return <AccountEmailForm mode="forgot" /> }
