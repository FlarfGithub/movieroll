import type { Metadata } from "next"
import { AuthForm } from "@/components/auth-form"

export const metadata: Metadata = { title: "Sign in" }

export default async function SignIn({ searchParams }: PageProps<"/auth/signin">) {
  const { callbackUrl } = await searchParams
  return <AuthForm mode="signin" callbackUrl={typeof callbackUrl === "string" ? callbackUrl : undefined} />
}
