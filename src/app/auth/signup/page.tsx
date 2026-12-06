import type { Metadata } from "next"
import { AuthForm } from "@/components/auth-form"

export const metadata: Metadata = { title: "Create an account" }

export default async function SignUp({ searchParams }: PageProps<"/auth/signup">) {
  const { callbackUrl } = await searchParams
  return <AuthForm mode="signup" callbackUrl={typeof callbackUrl === "string" ? callbackUrl : undefined} />
}
