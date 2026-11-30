/** Foto de perfil de outra pessoa (ou a inicial, se não tiver foto) */
export function UserAvatar({ user, size = 40, className = '' }: { user: { name: string; avatar_url: string | null }; size?: number; className?: string }) {
  return user.avatar_url ? (
    <img src={user.avatar_url} alt="" style={{ width: size, height: size }} className={`shrink-0 rounded-full object-cover ${className}`} />
  ) : (
    <span style={{ width: size, height: size, fontSize: size * 0.42 }} className={`flex shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-orchid to-primary font-bold text-white ${className}`} aria-hidden>
      {user.name.trim()[0]?.toUpperCase() ?? '?'}
    </span>
  )
}
