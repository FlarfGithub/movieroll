import { cn } from "@/lib/utils"
export function MemberAvatar({ avatar, name, className }: { avatar?: string | null; name: string; className?: string }) {
  // Only serve the normalized WebP format written by the avatar endpoint.
  const source = avatar && /^data:image\/webp;base64,[A-Za-z0-9+/]+={0,2}$/.test(avatar) ? avatar : null
  return <span className={cn("grid size-10 shrink-0 place-items-center overflow-hidden rounded-full bg-primary/15 text-primary font-bold", className)}>{source ? <img src={source} alt="" className="size-full object-cover" /> : name.slice(0,1).toUpperCase()}</span>
}
