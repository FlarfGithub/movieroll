import type { Metadata } from "next"
import { BanAppealForm } from "@/components/ban-appeal-form"

export const metadata: Metadata = { title: "Account appeals" }

export default function AppealPage() {
  return <BanAppealForm />
}
